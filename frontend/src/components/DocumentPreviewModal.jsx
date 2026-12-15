import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, FileText, X } from 'lucide-react';
import { API_ORIGIN } from '../api/axiosClient';

export const resolveUploadUrl = (relativePath) => {
  if (!relativePath) return '';
  if (/^(https?:|blob:|data:)/i.test(relativePath)) return relativePath;
  return `${API_ORIGIN}${relativePath}`;
};

export default function DocumentPreviewModal({
  isOpen,
  onClose,
  title,
  subtitle,
  fileUrl,
  files = null,
  initialIndex = 0,
  isPdf: isPdfProp = undefined,
  footerAction = null,
}) {
  const normalizedFiles = useMemo(() => {
    if (Array.isArray(files) && files.length > 0) {
      return files
        .map((item, index) => {
          if (typeof item === 'string') {
            return { url: item, label: `Document ${index + 1}` };
          }
          if (item && item.url) {
            return {
              url: item.url,
              label: item.label || `Document ${index + 1}`,
              isPdf: item.isPdf,
            };
          }
          return null;
        })
        .filter(Boolean);
    }

    if (fileUrl) {
      return [{ url: fileUrl, label: title || 'Document Preview', isPdf: isPdfProp }];
    }

    return [];
  }, [files, fileUrl, title, isPdfProp]);

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const bounded = Math.min(
      Math.max(0, Number(initialIndex) || 0),
      Math.max(0, normalizedFiles.length - 1)
    );
    setActiveIndex(bounded);
  }, [isOpen, initialIndex, normalizedFiles.length]);

  if (!isOpen || normalizedFiles.length === 0) return null;

  const currentItem = normalizedFiles[activeIndex] || normalizedFiles[0];
  const resolvedUrl = resolveUploadUrl(currentItem?.url);
  const isPdf =
    typeof currentItem?.isPdf === 'boolean'
      ? currentItem.isPdf
      : typeof isPdfProp === 'boolean'
        ? isPdfProp
        : /\.pdf(\?|$)/i.test(resolvedUrl);
  const hasMultiple = normalizedFiles.length > 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-preview-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0 pr-4">
            <h3
              id="document-preview-modal-title"
              className="text-base font-bold text-slate-900 truncate"
            >
              {title || 'Document Preview'}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Full Tab
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close document preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {hasMultiple && (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 bg-slate-50 px-6 py-2.5">
            {normalizedFiles.map((item, index) => {
              const isActive = index === activeIndex;
              return (
                <button
                  key={`${item.url}-${index}`}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'border-primary-600 bg-primary-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-primary-400 hover:text-primary-700'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="max-w-[180px] truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-auto bg-slate-950 p-4 flex items-center justify-center min-h-[340px]">
          {isPdf ? (
            <div className="w-full h-[65vh] flex flex-col items-center justify-center">
              <iframe
                src={resolvedUrl}
                title={title || 'PDF Preview'}
                className="w-full h-full rounded-lg bg-white"
              />
            </div>
          ) : (
            <img
              src={resolvedUrl}
              alt={title || 'Uploaded document preview'}
              className="max-h-[65vh] w-auto rounded-lg object-contain"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <FileText className="h-3.5 w-3.5 text-primary-600" />
              {isPdf ? 'PDF Document' : 'Image Attachment'}
              {hasMultiple && ` (${activeIndex + 1} of ${normalizedFiles.length})`}
            </span>

            {hasMultiple && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                  disabled={activeIndex === 0}
                  className="inline-flex items-center rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:border-primary-500 hover:text-primary-700 disabled:opacity-40"
                  aria-label="Previous document"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) =>
                      Math.min(normalizedFiles.length - 1, prev + 1)
                    )
                  }
                  disabled={activeIndex === normalizedFiles.length - 1}
                  className="inline-flex items-center rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:border-primary-500 hover:text-primary-700 disabled:opacity-40"
                  aria-label="Next document"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {footerAction}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
