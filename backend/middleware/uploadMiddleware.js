const fs = require('fs');
const path = require('path');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const CLOUDINARY_FOLDER = 'reality-nursing-care';
const MAX_WOUND_PHOTO_BYTES = 5 * 1024 * 1024; // 5MB strict limit
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5MB strict limit
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const DOCUMENT_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);
const DOCUMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const BLOCKED_EXTENSIONS = new Set(['.svg', '.html', '.htm', '.xhtml', '.xml']);
const BLOCKED_MIME_TYPES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'application/xml',
  'text/xml',
]);
const EXTENSION_MIME_MAP = {
  '.jpg': new Set(['image/jpeg', 'image/jpg']),
  '.jpeg': new Set(['image/jpeg', 'image/jpg']),
  '.png': new Set(['image/png']),
  '.webp': new Set(['image/webp']),
  '.pdf': new Set(['application/pdf']),
};

const isHttpUrl = (value) => /^https?:\/\//i.test(String(value || '').trim());

const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

const ensureCloudinaryConfigured = () => {
  cloudinary.config({
    cloud_name: String(process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    api_key: String(process.env.CLOUDINARY_API_KEY || '').trim(),
    api_secret: String(process.env.CLOUDINARY_API_SECRET || '').trim(),
  });
};

/**
 * Resolves the persisted URL for an uploaded Multer file, returning the full
 * Cloudinary `https://...` URL when present or the local `/uploads/<filename>` path.
 *
 * @param {Express.Multer.File|undefined} file - Uploaded multer file object.
 * @returns {string|null} Public URL or relative `/uploads/...` path.
 */
const resolveUploadedFileUrl = (file) => {
  if (!file) return null;
  if (file.path && isHttpUrl(file.path)) {
    return file.path;
  }
  if (file.filename) {
    return `/uploads/${file.filename}`;
  }
  return null;
};

/**
 * Safely deletes local temporary files on validation or persistence failure,
 * skipping remote `http://` / `https://` cloud URLs without throwing `ENOENT`.
 *
 * @async
 * @param {Array<Express.Multer.File>|Express.Multer.File|undefined} files - Uploaded file(s).
 * @returns {Promise<void>}
 */
const removeUploadedFilesQuietly = async (files) => {
  const fileList = Array.isArray(files) ? files : files ? [files] : [];
  await Promise.all(
    fileList
      .filter((file) => file && file.path && !isHttpUrl(file.path))
      .map((file) => fs.promises.unlink(file.path).catch(() => {}))
  );
};

const removeUploadedFileQuietly = async (file) => removeUploadedFilesQuietly(file);

/**
 * Creates an Error instance with an explicit HTTP status code.
 *
 * @param {string} message - Human-readable error message.
 * @param {number} statusCode - HTTP status code.
 * @returns {Error & { statusCode: number }} Configured error object.
 */
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Builds a single- or multi-file Multer Express middleware using Cloudinary storage
 * when `CLOUDINARY_*` env vars are configured (falling back to local `/uploads/`),
 * with standardized extension, MIME type, file count, and file size error normalization.
 *
 * @param {object} config - Uploader configuration.
 * @param {string} config.fieldName - Form field name.
 * @param {string} config.prefix - Saved filename / public_id prefix.
 * @param {Set<string>} config.allowedExtensions - Permitted lowercase extensions.
 * @param {Set<string>} config.allowedMimeTypes - Permitted lowercase MIME types.
 * @param {number} config.maxBytes - Max file size in bytes.
 * @param {number} [config.maxFiles=1] - Max number of files per request.
 * @param {string} config.formatErrorMessage - Error message for disallowed types.
 * @param {string} config.sizeErrorMessage - Error message when exceeding maxBytes.
 * @param {string} [config.countErrorMessage] - Error message when exceeding maxFiles.
 * @returns {import('express').RequestHandler} Express upload middleware.
 */
const createFileUploader = ({
  fieldName,
  prefix,
  allowedExtensions,
  allowedMimeTypes,
  maxBytes,
  maxFiles = 1,
  formatErrorMessage,
  sizeErrorMessage,
  countErrorMessage,
}) => {
  const fileFilter = (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimetype = (file.mimetype || '').toLowerCase().split(';')[0].trim();

    if (BLOCKED_EXTENSIONS.has(ext) || BLOCKED_MIME_TYPES.has(mimetype)) {
      return cb(
        createHttpError(
          'Blocked file type. SVG and HTML files are strictly prohibited.',
          400
        )
      );
    }

    const expectedMimes = EXTENSION_MIME_MAP[ext];
    if (
      !allowedExtensions.has(ext) ||
      !allowedMimeTypes.has(mimetype) ||
      !expectedMimes ||
      !expectedMimes.has(mimetype)
    ) {
      return cb(createHttpError(formatErrorMessage, 400));
    }
    return cb(null, true);
  };

  let cloudinaryUploader = null;
  let localUploader = null;

  const getUploader = () => {
    if (isCloudinaryConfigured()) {
      ensureCloudinaryConfigured();
      if (!cloudinaryUploader) {
        const allowedFormats = Array.from(allowedExtensions).map((ext) =>
          ext.replace(/^\./, '')
        );
        const cloudStorage = new CloudinaryStorage({
          cloudinary,
          params: async () => {
            const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
            return {
              folder: CLOUDINARY_FOLDER,
              resource_type: allowedExtensions.has('.pdf') ? 'auto' : 'image',
              allowed_formats: allowedFormats,
              public_id: `${prefix}-${uniqueSuffix}`,
            };
          },
        });

        cloudinaryUploader = multer({
          storage: cloudStorage,
          fileFilter,
          limits: {
            fileSize: maxBytes,
            files: maxFiles,
          },
        });
      }
      return cloudinaryUploader;
    }

    if (!localUploader) {
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }

      const diskStorage = multer.diskStorage({
        destination: (_req, _file, cb) => {
          cb(null, UPLOADS_DIR);
        },
        filename: (_req, file, cb) => {
          const ext = path.extname(file.originalname || '').toLowerCase();
          const safeExt = allowedExtensions.has(ext) ? ext : '.jpg';
          const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          cb(null, `${prefix}-${uniqueSuffix}${safeExt}`);
        },
      });

      localUploader = multer({
        storage: diskStorage,
        fileFilter,
        limits: {
          fileSize: maxBytes,
          files: maxFiles,
        },
      });
    }

    return localUploader;
  };

  return (req, res, next) => {
    const uploader = getUploader();
    const uploadHandler =
      maxFiles > 1 ? uploader.array(fieldName, maxFiles) : uploader.single(fieldName);

    uploadHandler(req, res, (err) => {
      if (!err) {
        return next();
      }

      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(createHttpError(sizeErrorMessage, 400));
        }
        if (
          err.code === 'LIMIT_FILE_COUNT' ||
          err.code === 'LIMIT_UNEXPECTED_FILE'
        ) {
          return next(
            createHttpError(
              countErrorMessage ||
                `A maximum of ${maxFiles} file(s) may be uploaded at once.`,
              400
            )
          );
        }
        return next(createHttpError(`Upload error: ${err.message}`, 400));
      }

      if (!err.statusCode) {
        err.statusCode = 400;
      }
      return next(err);
    });
  };
};

const uploadWoundPhoto = createFileUploader({
  fieldName: 'woundPhoto',
  prefix: 'wound',
  allowedExtensions: ALLOWED_EXTENSIONS,
  allowedMimeTypes: ALLOWED_MIME_TYPES,
  maxBytes: MAX_WOUND_PHOTO_BYTES,
  formatErrorMessage:
    'Invalid file format. Only .jpg, .jpeg, .png, and .webp wound photographs are permitted.',
  sizeErrorMessage: 'Wound photograph exceeds the maximum allowed size of 5MB.',
});

const uploadNurseCertificate = createFileUploader({
  fieldName: 'certificate',
  prefix: 'cert',
  allowedExtensions: DOCUMENT_EXTENSIONS,
  allowedMimeTypes: DOCUMENT_MIME_TYPES,
  maxBytes: MAX_DOCUMENT_BYTES,
  formatErrorMessage:
    'Invalid file format. Only .pdf, .jpg, .jpeg, .png, and .webp qualification certificates are permitted.',
  sizeErrorMessage: 'Qualification certificate exceeds the maximum allowed size of 5MB.',
});

const uploadNurseCertificates = createFileUploader({
  fieldName: 'certificates',
  prefix: 'cert',
  allowedExtensions: DOCUMENT_EXTENSIONS,
  allowedMimeTypes: DOCUMENT_MIME_TYPES,
  maxBytes: MAX_DOCUMENT_BYTES,
  maxFiles: 5,
  formatErrorMessage:
    'Invalid file format. Only .pdf, .jpg, .jpeg, .png, and .webp qualification certificates are permitted.',
  sizeErrorMessage: 'Each qualification certificate must be 5MB or smaller.',
  countErrorMessage: 'You can upload a maximum of 5 qualification certificates.',
});

const uploadPaymentSlip = createFileUploader({
  fieldName: 'paymentSlip',
  prefix: 'slip',
  allowedExtensions: DOCUMENT_EXTENSIONS,
  allowedMimeTypes: DOCUMENT_MIME_TYPES,
  maxBytes: MAX_DOCUMENT_BYTES,
  formatErrorMessage:
    'Invalid file format. Only .pdf, .jpg, .jpeg, .png, and .webp bank transfer slips are permitted.',
  sizeErrorMessage: 'Bank transfer slip exceeds the maximum allowed size of 5MB.',
});

module.exports = {
  uploadWoundPhoto,
  uploadNurseCertificate,
  uploadNurseCertificates,
  uploadPaymentSlip,
  resolveUploadedFileUrl,
  removeUploadedFileQuietly,
  removeUploadedFilesQuietly,
  isCloudinaryConfigured,
  isHttpUrl,
  CLOUDINARY_FOLDER,
  MAX_WOUND_PHOTO_BYTES,
  MAX_DOCUMENT_BYTES,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  DOCUMENT_EXTENSIONS,
  DOCUMENT_MIME_TYPES,
  UPLOADS_DIR,
};
