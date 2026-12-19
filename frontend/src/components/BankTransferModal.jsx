import { useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  Copy,
  FileText,
  Landmark,
  Phone,
  UploadCloud,
  X,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';

const MAX_SLIP_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|pdf)$/i;
const SRI_LANKAN_PHONE_REGEX = /^0\d{9}$/;

export default function BankTransferModal({
  isOpen,
  onClose,
  bankSettings,
  invoice,
  publicTicketId = null,
  defaultMobileNumber = '',
  onSuccess,
}) {
  const fileInputRef = useRef(null);
  const [transferReference, setTransferReference] = useState(
    invoice?.transferReference || ''
  );
  const [mobileNumber, setMobileNumber] = useState(defaultMobileNumber || '');
  const [slipFile, setSlipFile] = useState(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !invoice) return null;

  const isPublicMode = Boolean(publicTicketId);
  const hasBankDetails = Boolean(
    bankSettings?.bankName && bankSettings?.accountNumber
  );

  const handleCopyAccount = async () => {
    if (!bankSettings?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(bankSettings.accountNumber);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      setErrorMessage('Clipboard access denied. Please copy the account number manually.');
    }
  };

  const handleFileChange = (file) => {
    if (!file) return;
    const validType =
      ALLOWED_MIME_TYPES.has((file.type || '').toLowerCase()) &&
      ALLOWED_EXTENSIONS.test(file.name || '');

    if (!validType) {
      setSlipFile(null);
      setErrorMessage('Invalid format. Upload a .pdf, .jpg, .jpeg, .png, or .webp slip.');
      return;
    }
    if (file.size > MAX_SLIP_BYTES) {
      setSlipFile(null);
      setErrorMessage('Payment slip file exceeds the 5MB limit.');
      return;
    }

    setSlipFile(file);
    setErrorMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');

    if (isPublicMode && !SRI_LANKAN_PHONE_REGEX.test(mobileNumber.trim())) {
      setErrorMessage(
        'Enter the 10-digit Sri Lankan mobile number registered on this triage ticket.'
      );
      return;
    }

    if (!slipFile) {
      setErrorMessage('Please attach your bank transfer slip (.pdf, .jpg, or .png).');
      return;
    }

    const formData = new FormData();
    formData.append('paymentSlip', slipFile);
    formData.append('transferReference', transferReference.trim());

    setSubmitting(true);
    try {
      let response;
      if (isPublicMode) {
        formData.append('ticketId', publicTicketId);
        formData.append('mobileNumber', mobileNumber.trim());
        formData.append('invoiceId', invoice._id);
        response = await axiosClient.post('/triage/public-payment-slip', formData);
      } else {
        response = await axiosClient.post(
          `/invoices/${invoice._id}/upload-slip`,
          formData
        );
      }

      if (onSuccess) {
        await onSuccess(response.data);
      }
      onClose();
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          'Unable to upload payment slip. Please verify your details and retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bank-transfer-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-primary-700 text-white">
          <div className="flex items-center gap-2.5">
            <Landmark className="h-5 w-5 text-primary-100" />
            <div>
              <h2 id="bank-transfer-modal-title" className="text-base font-bold">
                Pay via Bank Transfer
              </h2>
              <p className="text-xs text-primary-100">
                Invoice {invoice.invoiceNumber} &bull; Total Due: LKR{' '}
                {Number(invoice.totalAmount || 0).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-primary-100 hover:bg-primary-800 hover:text-white"
            aria-label="Close payment modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-emergency-200 bg-emergency-50 p-3.5 text-xs text-emergency-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Clinic Bank Account Details Card */}
          <div className="rounded-xl border border-primary-200 bg-primary-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary-800">
                <Building2 className="h-4 w-4 text-primary-700" />
                Clinic Bank Account Details
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-primary-700 border border-primary-200">
                LKR {Number(invoice.totalAmount || 0).toLocaleString()}
              </span>
            </div>

            {hasBankDetails ? (
              <div className="grid gap-2 text-xs text-slate-700">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Bank Name</span>
                  <span className="font-semibold text-slate-900">
                    {bankSettings.bankName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Account Name</span>
                  <span className="font-semibold text-slate-900">
                    {bankSettings.accountName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-primary-200 px-3 py-2">
                  <div>
                    <p className="text-[11px] text-slate-500">Account Number</p>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {bankSettings.accountNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
                  >
                    {copiedAccount ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Account
                      </>
                    )}
                  </button>
                </div>
                {bankSettings.branchName && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Branch</span>
                    <span className="font-semibold text-slate-900">
                      {bankSettings.branchName}
                    </span>
                  </div>
                )}
                {bankSettings.paymentInstructions && (
                  <p className="mt-1 rounded-lg bg-white/80 p-2.5 text-[11px] text-slate-600 border border-primary-100 leading-relaxed">
                    {bankSettings.paymentInstructions}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                Clinic bank transfer details have not been configured by the administrator
                yet. Please contact the clinic desk or upload your slip once confirmed.
              </p>
            )}
          </div>

          {/* Public Triage Mobile Verification */}
          {isPublicMode && (
            <div>
              <label
                htmlFor="publicPaymentMobile"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Registered Mobile Number <span className="text-emergency-600">*</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="publicPaymentMobile"
                  type="tel"
                  maxLength={10}
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="0771234567"
                  className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Required to verify ownership of Ticket ID {publicTicketId}.
              </p>
            </div>
          )}

          {/* Transfer Reference */}
          <div>
            <label
              htmlFor="transferReferenceInput"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Bank Transfer Reference / Receipt No.
            </label>
            <input
              id="transferReferenceInput"
              type="text"
              maxLength={120}
              value={transferReference}
              onChange={(e) => setTransferReference(e.target.value)}
              placeholder={`e.g., ${invoice.invoiceNumber} or Bank Txn Ref`}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>

          {/* Bank Slip Upload */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Upload Bank Transfer Slip <span className="text-emergency-600">*</span>
            </label>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-primary-500 hover:bg-primary-50/40"
            >
              {slipFile ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-primary-800">
                  <FileText className="h-4 w-4 text-primary-600" />
                  <span className="truncate max-w-[260px]">{slipFile.name}</span>
                </div>
              ) : (
                <>
                  <UploadCloud className="h-7 w-7 text-primary-600" />
                  <span className="mt-1.5 text-xs font-semibold text-slate-800">
                    Click to select transfer receipt (.PDF, .JPG, .PNG)
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500">
                    Maximum file size: 5MB
                  </span>
                </>
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
              className="hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-primary-700 disabled:opacity-60"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              {submitting ? 'Uploading Slip...' : 'Submit Payment Slip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
