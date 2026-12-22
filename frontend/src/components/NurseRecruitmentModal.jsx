import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileText,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import axiosClient, { getApiErrorMessage } from '../api/axiosClient';
import DocumentPreviewModal from './DocumentPreviewModal';

const MAX_RECRUIT_CERTIFICATES = 5;
const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_PATTERN = /^0\d{9}$/;

const formatFileSize = (bytes) => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const INITIAL_RECRUIT_FORM = {
  fullName: '',
  email: '',
  mobileNumber: '',
  slmcNumber: '',
  qualifications: '',
};

export default function NurseRecruitmentModal({ isOpen, onClose }) {
  const certInputRef = useRef(null);
  const [recruitForm, setRecruitForm] = useState(INITIAL_RECRUIT_FORM);
  const [recruitCertFiles, setRecruitCertFiles] = useState([]);
  const [localCertPreview, setLocalCertPreview] = useState(null);
  const [recruitStep, setRecruitStep] = useState('details'); // 'details' | 'otp'
  const [recruitOtp, setRecruitOtp] = useState('');
  const [recruitOtpInfo, setRecruitOtpInfo] = useState('');
  const [resendingRecruitOtp, setResendingRecruitOtp] = useState(false);
  const [recruitError, setRecruitError] = useState('');
  const [recruitSuccess, setRecruitSuccess] = useState('');
  const [submittingRecruit, setSubmittingRecruit] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRecruitForm(INITIAL_RECRUIT_FORM);
    setRecruitCertFiles([]);
    if (certInputRef.current) {
      certInputRef.current.value = '';
    }
    setRecruitStep('details');
    setRecruitOtp('');
    setRecruitOtpInfo('');
    setResendingRecruitOtp(false);
    setRecruitError('');
    setRecruitSuccess('');
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (localCertPreview?.url) {
        URL.revokeObjectURL(localCertPreview.url);
      }
    };
  }, [localCertPreview]);

  const closeLocalCertPreview = () => {
    setLocalCertPreview((prev) => {
      if (prev?.url) {
        URL.revokeObjectURL(prev.url);
      }
      return null;
    });
  };

  const handleClose = () => {
    closeLocalCertPreview();
    onClose();
  };

  const handlePreviewLocalCert = (file) => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const isPdf =
      file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    setLocalCertPreview((prev) => {
      if (prev?.url) {
        URL.revokeObjectURL(prev.url);
      }
      return {
        url: objectUrl,
        name: file.name,
        subtitle: `${formatFileSize(file.size)} • ${isPdf ? 'PDF Document' : 'Image'}`,
        isPdf,
      };
    });
  };

  const handleRecruitCertSelect = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const allowedExt = /\.(pdf|jpe?g|png|webp)$/i;
    const nextFiles = [...recruitCertFiles];
    let validationIssue = '';

    for (const file of incoming) {
      if (!allowedExt.test(file.name || '')) {
        validationIssue =
          'Please upload .pdf, .jpg, .jpeg, .png, or .webp certificates only.';
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        validationIssue = `"${file.name}" exceeds the 5MB maximum file size.`;
        continue;
      }
      const alreadyAdded = nextFiles.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified
      );
      if (alreadyAdded) {
        continue;
      }
      if (nextFiles.length >= MAX_RECRUIT_CERTIFICATES) {
        validationIssue = `You can attach up to ${MAX_RECRUIT_CERTIFICATES} qualification certificates.`;
        break;
      }
      nextFiles.push(file);
    }

    setRecruitCertFiles(nextFiles);
    setRecruitError(validationIssue);
  };

  const handleRemoveRecruitCert = (indexToRemove) => {
    setRecruitCertFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    setRecruitError('');
  };

  const validateRecruitDetails = () => {
    if (!recruitForm.fullName.trim() || recruitForm.fullName.trim().length < 2) {
      setRecruitError('Please enter your full name.');
      return false;
    }
    if (!EMAIL_PATTERN.test(recruitForm.email.trim())) {
      setRecruitError('Please enter a valid email address.');
      return false;
    }
    if (!PHONE_PATTERN.test(recruitForm.mobileNumber.trim())) {
      setRecruitError(
        'Please enter a valid 10-digit Sri Lankan mobile number starting with 0.'
      );
      return false;
    }
    if (
      !recruitForm.qualifications.trim() ||
      recruitForm.qualifications.trim().length < 5
    ) {
      setRecruitError('Please summarize your nursing qualifications and experience.');
      return false;
    }
    if (recruitCertFiles.length === 0) {
      setRecruitError(
        'Please upload at least one qualification certificate (.pdf, .jpg, .png, or .webp).'
      );
      return false;
    }
    return true;
  };

  const requestRecruitOtp = async () => {
    const response = await axiosClient.post('/nurse-applications/send-otp', {
      fullName: recruitForm.fullName.trim(),
      email: recruitForm.email.trim(),
      mobileNumber: recruitForm.mobileNumber.trim(),
    });
    return response.data;
  };

  const handleSendRecruitOtp = async (event) => {
    event.preventDefault();
    setRecruitError('');
    setRecruitOtpInfo('');

    if (!validateRecruitDetails()) {
      return;
    }

    setSubmittingRecruit(true);
    try {
      const result = await requestRecruitOtp();
      const targetEmail = result?.data?.email || recruitForm.email.trim();
      setRecruitOtp('');
      setRecruitOtpInfo(
        result?.message ||
          `A 6-digit verification code has been sent to ${targetEmail}.`
      );
      setRecruitStep('otp');
    } catch (error) {
      setRecruitError(
        getApiErrorMessage(
          error,
          'Unable to send verification OTP. Please check your details and try again.'
        )
      );
    } finally {
      setSubmittingRecruit(false);
    }
  };

  const handleResendRecruitOtp = async () => {
    setRecruitError('');
    setRecruitOtpInfo('');
    setResendingRecruitOtp(true);
    try {
      const result = await requestRecruitOtp();
      const targetEmail = result?.data?.email || recruitForm.email.trim();
      setRecruitOtpInfo(
        result?.message ||
          `A new 6-digit verification code has been sent to ${targetEmail}.`
      );
    } catch (error) {
      setRecruitError(
        getApiErrorMessage(error, 'Unable to resend verification code right now.')
      );
    } finally {
      setResendingRecruitOtp(false);
    }
  };

  const handleSubmitRecruitment = async (event) => {
    event.preventDefault();
    setRecruitError('');
    setRecruitSuccess('');

    if (!validateRecruitDetails()) {
      setRecruitStep('details');
      return;
    }

    const cleanOtp = recruitOtp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setRecruitError('Please enter the 6-digit numeric verification code.');
      return;
    }

    const payload = new FormData();
    payload.append('fullName', recruitForm.fullName.trim());
    payload.append('email', recruitForm.email.trim());
    payload.append('mobileNumber', recruitForm.mobileNumber.trim());
    payload.append('slmcNumber', recruitForm.slmcNumber.trim());
    payload.append('qualifications', recruitForm.qualifications.trim());
    payload.append('otp', cleanOtp);
    recruitCertFiles.forEach((file) => {
      payload.append('certificates', file);
    });

    setSubmittingRecruit(true);
    try {
      const response = await axiosClient.post('/nurse-applications', payload);
      setRecruitSuccess(
        response.data?.message ||
          'Application submitted successfully! Once reviewed and approved by our Clinic Administrator, your invite code will be emailed to you.'
      );
    } catch (error) {
      setRecruitError(
        getApiErrorMessage(
          error,
          'Unable to submit nursing application. Please check your verification code and try again.'
        )
      );
    } finally {
      setSubmittingRecruit(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nurse-recruit-modal-title"
        onClick={handleClose}
      >
        <div
          className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-primary-700 px-6 py-4 text-white">
            <div className="flex items-center gap-2.5">
              <Stethoscope className="h-5 w-5 text-primary-100" />
              <div>
                <h2 id="nurse-recruit-modal-title" className="text-base font-bold">
                  Apply as a Registered Nursing Officer
                </h2>
                <p className="text-xs text-primary-100">
                  {recruitSuccess
                    ? 'Application verified and submitted for review'
                    : recruitStep === 'otp'
                      ? 'Step 2 of 2: Verify your email address via 6-digit OTP'
                      : 'Step 1 of 2: Submit your clinical profile and qualification certificates'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg p-1 text-primary-100 hover:bg-primary-800 hover:text-white"
              aria-label="Close application modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {recruitSuccess ? (
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm text-primary-900">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-primary-700 mt-0.5" />
                <div>
                  <p className="font-bold">Application Received</p>
                  <p className="mt-1 text-xs leading-relaxed text-primary-800">
                    {recruitSuccess}
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg bg-primary-600 px-5 py-2 text-xs font-semibold text-white hover:bg-primary-700"
                >
                  Done
                </button>
              </div>
            </div>
          ) : recruitStep === 'details' ? (
            <form
              onSubmit={handleSendRecruitOtp}
              className="flex-1 overflow-y-auto p-6 space-y-4"
            >
              {recruitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-emergency-200 bg-emergency-50 p-3 text-xs text-emergency-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{recruitError}</span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={recruitForm.fullName}
                    onChange={(e) =>
                      setRecruitForm((prev) => ({ ...prev, fullName: e.target.value }))
                    }
                    placeholder="e.g., Dilani Gunasekara"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={recruitForm.email}
                    onChange={(e) =>
                      setRecruitForm((prev) => ({ ...prev, email: e.target.value }))
                    }
                    placeholder="nurse@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    required
                    value={recruitForm.mobileNumber}
                    onChange={(e) =>
                      setRecruitForm((prev) => ({
                        ...prev,
                        mobileNumber: e.target.value,
                      }))
                    }
                    placeholder="0771234567"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SLMC Registration No.{' '}
                    <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={recruitForm.slmcNumber}
                    onChange={(e) =>
                      setRecruitForm((prev) => ({ ...prev, slmcNumber: e.target.value }))
                    }
                    placeholder="e.g., SLNC-RN-3120"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Qualifications Summary <span className="text-emergency-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={recruitForm.qualifications}
                  onChange={(e) =>
                    setRecruitForm((prev) => ({
                      ...prev,
                      qualifications: e.target.value,
                    }))
                  }
                  placeholder="BSc Nursing / Diploma in General Nursing, wound care specialization, years of clinical experience..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Qualification Certificates (.PDF, .JPG, .PNG, .WEBP — max 5 files){' '}
                    <span className="text-emergency-600">*</span>
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {recruitCertFiles.length}/{MAX_RECRUIT_CERTIFICATES} attached
                  </span>
                </div>
                <button
                  type="button"
                  disabled={recruitCertFiles.length >= MAX_RECRUIT_CERTIFICATES}
                  onClick={() => certInputRef.current?.click()}
                  className="w-full flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center transition hover:border-primary-500 hover:bg-primary-50/40 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <UploadCloud className="h-6 w-6 text-primary-600" />
                  <span className="mt-1 text-xs font-semibold text-slate-700">
                    {recruitCertFiles.length >= MAX_RECRUIT_CERTIFICATES
                      ? 'Maximum of 5 certificates attached'
                      : recruitCertFiles.length > 0
                        ? 'Click to add more certificates (PDF / JPG / PNG / WEBP, max 5MB each)'
                        : 'Click to upload certificates (up to 5 files, PDF / JPG / PNG / WEBP, max 5MB each)'}
                  </span>
                </button>
                <input
                  ref={certInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    handleRecruitCertSelect(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {recruitCertFiles.length > 0 && (
                  <ul className="mt-2.5 space-y-2">
                    {recruitCertFiles.map((file, idx) => (
                      <li
                        key={`${file.name}-${file.size}-${file.lastModified}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-primary-600" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800">
                              {file.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatFileSize(file.size)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePreviewLocalCert(file)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700"
                          >
                            <Eye className="h-3 w-3 text-primary-600" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveRecruitCert(idx)}
                            className="inline-flex items-center gap-1 rounded-md border border-emergency-200 bg-white px-2 py-1 text-[11px] font-semibold text-emergency-600 hover:bg-emergency-50"
                            aria-label={`Remove ${file.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRecruit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  {submittingRecruit
                    ? 'Sending OTP...'
                    : 'Send Verification OTP & Continue'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleSubmitRecruitment}
              noValidate
              className="flex-1 overflow-y-auto p-6 space-y-4"
            >
              {recruitOtpInfo && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 p-3 text-xs text-primary-900"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-primary-700" />
                  <span>{recruitOtpInfo}</span>
                </div>
              )}

              {recruitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-emergency-200 bg-emergency-50 p-3 text-xs text-emergency-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{recruitError}</span>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">Applicant:</span>
                  <span className="font-medium text-slate-900 truncate">
                    {recruitForm.fullName.trim()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">Email to verify:</span>
                  <span className="font-medium text-primary-800 truncate">
                    {recruitForm.email.trim()}
                  </span>
                </div>
                {recruitCertFiles.length > 0 && (
                  <div className="pt-1 border-t border-slate-200/80 space-y-1">
                    <span className="block font-semibold text-slate-700">
                      Certificates ({recruitCertFiles.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {recruitCertFiles.map((file) => (
                        <button
                          key={`${file.name}-${file.size}-${file.lastModified}`}
                          type="button"
                          onClick={() => handlePreviewLocalCert(file)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-primary-500 hover:text-primary-700"
                        >
                          <Eye className="h-3 w-3 text-primary-600" />
                          <span className="max-w-[160px] truncate">{file.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="recruitOtpInput"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  6-Digit Email Verification Code{' '}
                  <span className="text-emergency-600">*</span>
                </label>
                <input
                  id="recruitOtpInput"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={recruitOtp}
                  onChange={(e) =>
                    setRecruitOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="000000"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 px-4 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 placeholder:text-slate-300 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  disabled={submittingRecruit}
                  onClick={() => {
                    setRecruitStep('details');
                    setRecruitError('');
                    setRecruitOtpInfo('');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Edit Details
                </button>

                <button
                  type="button"
                  disabled={resendingRecruitOtp || submittingRecruit}
                  onClick={handleResendRecruitOtp}
                  className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:text-primary-800 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${resendingRecruitOtp ? 'animate-spin' : ''}`}
                  />
                  {resendingRecruitOtp ? 'Resending...' : 'Resend OTP'}
                </button>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRecruit || resendingRecruitOtp}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {submittingRecruit
                    ? 'Verifying & Submitting...'
                    : 'Verify Email & Submit Application'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <DocumentPreviewModal
        isOpen={Boolean(localCertPreview)}
        onClose={closeLocalCertPreview}
        title={localCertPreview?.name || 'Certificate Preview'}
        subtitle={localCertPreview?.subtitle || ''}
        fileUrl={localCertPreview?.url}
        isPdf={localCertPreview?.isPdf}
      />
    </>
  );
}
