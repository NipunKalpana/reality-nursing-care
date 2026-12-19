import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileImage,
  HeartPulse,
  Landmark,
  Lock,
  MapPin,
  Phone,
  PhoneCall,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import BankTransferModal from '../components/BankTransferModal';

const SRI_LANKAN_PHONE_REGEX = /^0\d{9}$/;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export default function PublicTriage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    patientName: '',
    mobileNumber: '',
    homeAddress: '',
    description: '',
  });
  const [woundPhoto, setWoundPhoto] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);

  // Public Triage Status Search state (requires both Ticket ID & Mobile Number)
  const [statusTicketId, setStatusTicketId] = useState('');
  const [statusMobileNumber, setStatusMobileNumber] = useState('');
  const [searchingStatus, setSearchingStatus] = useState(false);
  const [statusSearchError, setStatusSearchError] = useState('');
  const [statusSearchResult, setStatusSearchResult] = useState(null);

  // Public Bank Transfer Payment Modal state
  const [bankSettings, setBankSettings] = useState(null);
  const [publicPayTarget, setPublicPayTarget] = useState(null); // { ticket, invoice }
  const [paymentFeedback, setPaymentFeedback] = useState('');

  useEffect(() => {
    axiosClient
      .get('/settings/bank')
      .then((res) => {
        if (res.data?.data?.settings) {
          setBankSettings(res.data.data.settings);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const clearSelectedPhoto = () => {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setWoundPhoto(null);
    setPhotoPreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePhotoSelection = (file) => {
    if (!file) return;

    const isValidType =
      ALLOWED_MIME_TYPES.has((file.type || '').toLowerCase()) &&
      ALLOWED_EXTENSIONS.test(file.name || '');

    if (!isValidType) {
      clearSelectedPhoto();
      setFieldErrors((prev) => ({
        ...prev,
        woundPhoto: 'Invalid file format. Please upload a .jpg, .jpeg, .png, or .webp image.',
      }));
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      clearSelectedPhoto();
      setFieldErrors((prev) => ({
        ...prev,
        woundPhoto: 'File size exceeds 5MB. Please choose a smaller wound photograph.',
      }));
      return;
    }

    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }

    setWoundPhoto(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setFieldErrors((prev) => ({ ...prev, woundPhoto: undefined }));
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const validateForm = () => {
    const errors = {};

    if (!formData.patientName.trim() || formData.patientName.trim().length < 2) {
      errors.patientName = 'Please enter the patient full name (at least 2 characters).';
    }

    const normalizedPhone = formData.mobileNumber.trim();
    if (!normalizedPhone) {
      errors.mobileNumber = 'A 10-digit Sri Lankan mobile number is required.';
    } else if (!SRI_LANKAN_PHONE_REGEX.test(normalizedPhone)) {
      errors.mobileNumber =
        'Enter a valid 10-digit Sri Lankan phone number starting with 0 (e.g., 0771234567).';
    }

    if (!formData.homeAddress.trim() || formData.homeAddress.trim().length < 5) {
      errors.homeAddress = 'Please enter a complete home or care visit address.';
    }

    if (!formData.description.trim() || formData.description.trim().length < 5) {
      errors.description = 'Describe the wound condition or clinical symptoms.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setApiError('');

    if (!validateForm()) {
      return;
    }

    const payload = new FormData();
    payload.append('patientName', formData.patientName.trim());
    payload.append('mobileNumber', formData.mobileNumber.trim());
    payload.append('homeAddress', formData.homeAddress.trim());
    payload.append('description', formData.description.trim());
    if (woundPhoto) {
      payload.append('woundPhoto', woundPhoto);
    }

    setIsSubmitting(true);
    try {
      const response = await axiosClient.post('/triage', payload);
      setSubmittedTicket(response.data?.data?.ticket || null);
    } catch (error) {
      const message =
        error.response?.data?.message ||
        'Unable to submit triage request. Please check your details and try again.';
      setApiError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const refreshStatusSearch = async (ticketIdArg, mobileArg) => {
    const cleanTicketId = String(ticketIdArg || statusTicketId).trim();
    const cleanMobile = String(mobileArg || statusMobileNumber).trim();
    if (!cleanTicketId || !cleanMobile) return;
    try {
      const response = await axiosClient.get(
        `/triage/status?ticketId=${encodeURIComponent(cleanTicketId)}&mobileNumber=${encodeURIComponent(cleanMobile)}`
      );
      setStatusSearchResult(response.data?.data || null);
    } catch {
      // Keep existing view on silent refresh failure
    }
  };

  const handleStatusSearch = async (event) => {
    event.preventDefault();
    const cleanTicketId = statusTicketId.trim();
    const cleanMobile = statusMobileNumber.trim();
    setStatusSearchError('');
    setPaymentFeedback('');
    setStatusSearchResult(null);

    if (!cleanTicketId || !cleanMobile) {
      setStatusSearchError(
        'Enter both your Triage Ticket ID and registered 10-digit Mobile Number to check status.'
      );
      return;
    }

    if (!SRI_LANKAN_PHONE_REGEX.test(cleanMobile)) {
      setStatusSearchError(
        'Enter a valid 10-digit Sri Lankan mobile number starting with 0.'
      );
      return;
    }

    setSearchingStatus(true);
    try {
      const response = await axiosClient.get(
        `/triage/status?ticketId=${encodeURIComponent(cleanTicketId)}&mobileNumber=${encodeURIComponent(cleanMobile)}`
      );
      setStatusSearchResult(response.data?.data || null);
    } catch (error) {
      setStatusSearchError(
        error.response?.data?.message ||
          'No triage request found matching that Ticket ID and Mobile Number.'
      );
    } finally {
      setSearchingStatus(false);
    }
  };

  const handleApprovedRegisterRedirect = () => {
    const cleanMobile = statusMobileNumber.trim();
    if (SRI_LANKAN_PHONE_REGEX.test(cleanMobile)) {
      navigate(`/login?mode=register&mobile=${encodeURIComponent(cleanMobile)}`);
    } else {
      navigate('/login?mode=register');
    }
  };

  const handleStartNewRequest = () => {
    setSubmittedTicket(null);
    setFormData({
      patientName: '',
      mobileNumber: '',
      homeAddress: '',
      description: '',
    });
    clearSelectedPhoto();
    setFieldErrors({});
    setApiError('');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Clinical Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Reality Nursing Care Center</p>
              <p className="text-xs font-medium text-primary-700">
                Public Patient Triage & Intake Gateway
              </p>
            </div>
          </div>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition hover:border-primary-500 hover:text-primary-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Staff / Patient Sign In
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Emergency Disclaimer Strip */}
        <div className="mb-8 flex flex-col gap-3 rounded-2xl border border-emergency-200 bg-emergency-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <PhoneCall className="h-5 w-5 shrink-0 text-emergency-600 mt-0.5" />
            <p className="text-sm text-emergency-900">
              For life-threatening medical emergencies, please call 1990 Suwa Seriya
              ambulance services immediately rather than waiting for an online triage
              response.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-emergency-700 border border-emergency-200">
            <Clock className="h-3.5 w-3.5" />
            15-Min Triage SLA
          </span>
        </div>

        {submittedTicket ? (
          /* Confirmation Card */
          <section className="mx-auto max-w-2xl rounded-2xl border border-primary-200 bg-white p-8 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-100 text-primary-700">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  Status: {submittedTicket.status}
                </span>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">
                  Triage Ticket Submitted
                </h1>
              </div>
            </div>

            <p className="mt-4 text-sm text-slate-600 leading-relaxed">
              Your wound assessment request has been securely queued for clinical review by a
              Reality Nursing Care Center administrator. Once approved, you can create your
              patient portal account using your email address and mobile number to track
              visits.
            </p>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Triage Ticket ID
                </span>
                <code className="rounded-md bg-white px-2.5 py-1 font-mono text-sm font-bold text-primary-700 border border-slate-200">
                  {submittedTicket._id}
                </code>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Patient Name</p>
                  <p className="font-semibold text-slate-900">{submittedTicket.patientName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Contact Number</p>
                  <p className="font-semibold text-slate-900">{submittedTicket.mobileNumber}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500">Submitted At</p>
                  <p className="font-medium text-slate-800">
                    {new Date(submittedTicket.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleStartNewRequest}
                className="inline-flex items-center justify-center rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-700"
              >
                Submit Another Request
              </button>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Return to Sign In
              </Link>
            </div>
          </section>
        ) : (
          /* Public Triage Submission Grid */
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left Guidance Column */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
                  <Activity className="h-3.5 w-3.5" />
                  No Login Required
                </div>
                <h1 className="mt-4 text-2xl font-bold text-slate-900">
                  Request Home Nursing Triage
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Provide patient contact details, symptom notes, and a clear photograph of the
                  wound site for rapid clinical screening.
                </p>

                <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-xs text-slate-600">
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-primary-600 mt-0.5" />
                    <span>Accepted photo formats: JPG, JPEG, or PNG up to 5MB.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Clock className="h-4 w-4 shrink-0 text-primary-600 mt-0.5" />
                    <span>
                      Unattended requests older than 15 minutes automatically escalate in the
                      admin dispatch queue.
                    </span>
                  </li>
                </ul>
              </div>
            </aside>

            {/* Right Triage Form */}
            <section className="lg:col-span-8">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Patient & Wound Assessment Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  All fields marked with <span className="text-emergency-600">*</span> are
                  required for clinical intake.
                </p>

                {apiError && (
                  <div
                    role="alert"
                    className="mt-5 flex items-start gap-2.5 rounded-lg border border-emergency-200 bg-emergency-50 p-3.5 text-sm text-emergency-700"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{apiError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    {/* Full Name */}
                    <div>
                      <label
                        htmlFor="patientName"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Patient Full Name <span className="text-emergency-600">*</span>
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="patientName"
                          name="patientName"
                          type="text"
                          value={formData.patientName}
                          onChange={handleInputChange}
                          placeholder="e.g., Kamal Wickramasinghe"
                          className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                            fieldErrors.patientName
                              ? 'border-emergency-500 focus:ring-emergency-200'
                              : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                          }`}
                        />
                      </div>
                      {fieldErrors.patientName && (
                        <p className="mt-1.5 text-xs font-medium text-emergency-600">
                          {fieldErrors.patientName}
                        </p>
                      )}
                    </div>

                    {/* Mobile Number */}
                    <div>
                      <label
                        htmlFor="mobileNumber"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Mobile Number (10 digits) <span className="text-emergency-600">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="mobileNumber"
                          name="mobileNumber"
                          type="tel"
                          maxLength={10}
                          value={formData.mobileNumber}
                          onChange={handleInputChange}
                          placeholder="0771234567"
                          className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                            fieldErrors.mobileNumber
                              ? 'border-emergency-500 focus:ring-emergency-200'
                              : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                          }`}
                        />
                      </div>
                      {fieldErrors.mobileNumber && (
                        <p className="mt-1.5 text-xs font-medium text-emergency-600">
                          {fieldErrors.mobileNumber}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Home Address */}
                  <div>
                    <label
                      htmlFor="homeAddress"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Home / Visit Address <span className="text-emergency-600">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <input
                        id="homeAddress"
                        name="homeAddress"
                        type="text"
                        value={formData.homeAddress}
                        onChange={handleInputChange}
                        placeholder="No. 42, Galle Road, Dehiwala"
                        className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                          fieldErrors.homeAddress
                            ? 'border-emergency-500 focus:ring-emergency-200'
                            : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                        }`}
                      />
                    </div>
                    {fieldErrors.homeAddress && (
                      <p className="mt-1.5 text-xs font-medium text-emergency-600">
                        {fieldErrors.homeAddress}
                      </p>
                    )}
                  </div>

                  {/* Description */}
                  <div>
                    <label
                      htmlFor="description"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Wound Condition / Symptoms Description{' '}
                      <span className="text-emergency-600">*</span>
                    </label>
                    <textarea
                      id="description"
                      name="description"
                      rows={3}
                      value={formData.description}
                      onChange={handleInputChange}
                      placeholder="Describe wound location, post-surgical status, swelling, pain level, or dressing needs..."
                      className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        fieldErrors.description
                          ? 'border-emergency-500 focus:ring-emergency-200'
                          : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                      }`}
                    />
                    {fieldErrors.description && (
                      <p className="mt-1.5 text-xs font-medium text-emergency-600">
                        {fieldErrors.description}
                      </p>
                    )}
                  </div>

                  {/* Drag-and-Drop / Click-to-Upload Wound Photo (Optional) */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Initial Wound Photograph{' '}
                      <span className="text-xs font-normal text-slate-500">(Optional)</span>
                    </label>

                    {!photoPreviewUrl ? (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDragging(false);
                          const droppedFile = e.dataTransfer.files?.[0];
                          handlePhotoSelection(droppedFile);
                        }}
                        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
                          isDragging
                            ? 'border-primary-600 bg-primary-50'
                            : fieldErrors.woundPhoto
                              ? 'border-emergency-400 bg-emergency-50/40'
                              : 'border-slate-300 bg-slate-50 hover:border-primary-500 hover:bg-primary-50/40'
                        }`}
                      >
                        <UploadCloud className="h-9 w-9 text-primary-600" />
                        <p className="mt-2 text-sm font-semibold text-slate-800">
                          Drag and drop wound photo here, or click to browse
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Optional .JPG, .JPEG, or .PNG up to 5MB
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                          <img
                            src={photoPreviewUrl}
                            alt="Selected wound preview"
                            className="h-24 w-24 rounded-lg border border-slate-200 object-cover bg-white"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                              <FileImage className="h-4 w-4 text-primary-600 shrink-0" />
                              <span className="truncate max-w-[200px]">
                                {woundPhoto?.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => setPhotoModalOpen(true)}
                                className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700 hover:bg-primary-100"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View Photo
                              </button>
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              Size: {((woundPhoto?.size || 0) / (1024 * 1024)).toFixed(2)} MB
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Replace Photo
                              </button>
                              <button
                                type="button"
                                onClick={clearSelectedPhoto}
                                className="inline-flex items-center gap-1 rounded-lg border border-emergency-200 bg-white px-3 py-1.5 text-xs font-semibold text-emergency-600 hover:bg-emergency-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={(e) => handlePhotoSelection(e.target.files?.[0])}
                      className="hidden"
                    />

                    {fieldErrors.woundPhoto && (
                      <p className="mt-1.5 text-xs font-medium text-emergency-600">
                        {fieldErrors.woundPhoto}
                      </p>
                    )}
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSubmitting ? 'Submitting Triage Request...' : 'Submit Triage Request'}
                    </button>
                  </div>

                  {/* Clinical Triage Disclaimer Notice */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
                    <span className="font-semibold text-slate-800">
                      Clinical Triage Disclaimer:
                    </span>{' '}
                    This online triage portal is intended for non-life-threatening wound care
                    and home nursing requests. If you are experiencing severe bleeding, chest
                    pain, difficulty breathing, or a life-threatening medical emergency,
                    please call 1990 Suwa Seriya or visit the nearest hospital emergency unit
                    immediately.
                  </div>
                </form>
              </div>
            </section>
          </div>
        )}

        {/* Public Triage Status Search Bar Section */}
        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Check Triage Request Status
              </h2>
              <p className="text-sm text-slate-600">
                Enter both your Triage Ticket ID and registered 10-digit Mobile Number to
                track review progress.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleStatusSearch}
            className="mt-5 grid gap-3 sm:grid-cols-[1fr_220px_auto]"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={statusTicketId}
                onChange={(e) => {
                  setStatusTicketId(e.target.value);
                  if (statusSearchError) setStatusSearchError('');
                }}
                placeholder="Triage Ticket ID"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>

            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="tel"
                maxLength={10}
                value={statusMobileNumber}
                onChange={(e) => {
                  setStatusMobileNumber(e.target.value);
                  if (statusSearchError) setStatusSearchError('');
                }}
                placeholder="Mobile (e.g., 0771234567)"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>

            <button
              type="submit"
              disabled={searchingStatus}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-700 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {searchingStatus ? 'Searching...' : 'Check Status'}
            </button>
          </form>

          {statusSearchError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-emergency-200 bg-emergency-50 p-3.5 text-sm text-emergency-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{statusSearchError}</span>
            </div>
          )}

          {paymentFeedback && (
            <div
              role="status"
              className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 p-3.5 text-xs font-medium text-primary-900"
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary-700 shrink-0" />
                {paymentFeedback}
              </span>
              <button type="button" onClick={() => setPaymentFeedback('')}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {statusSearchResult?.ticket && (
            <div className="mt-6 space-y-4">
              {statusSearchResult.tickets.map((ticketItem) => (
                <div
                  key={ticketItem._id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {ticketItem.woundLabel || 'Wound Triage Request'}
                      </p>
                      <p className="text-xs font-mono text-slate-500">
                        Ticket ID: {ticketItem._id}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                        ticketItem.status === 'Approved'
                          ? 'bg-primary-100 text-primary-800'
                          : ticketItem.status === 'Rejected'
                            ? 'bg-emergency-100 text-emergency-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {ticketItem.status}
                    </span>
                  </div>

                  {ticketItem.appointment?.appointmentDateTime && (
                    <p className="text-xs text-slate-600">
                      Visit Status: <span className="font-semibold">{ticketItem.appointment.status}</span>{' '}
                      ({ticketItem.appointment.visitType}) &bull;{' '}
                      {new Date(ticketItem.appointment.appointmentDateTime).toLocaleString()}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Submitted: {new Date(ticketItem.createdAt).toLocaleString()}
                  </p>

                  {ticketItem.status === 'Approved' && ticketItem.invoice && (
                    <div className="rounded-xl border border-primary-200 bg-white p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Receipt className="h-4 w-4 text-primary-600" />
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              Clinical Invoice: {ticketItem.invoice.invoiceNumber}
                            </p>
                            <p className="text-xs font-semibold text-primary-700">
                              Total Amount: LKR{' '}
                              {Number(ticketItem.invoice.totalAmount || 0).toLocaleString()}
                            </p>
                          </div>
                        </div>

                        {ticketItem.invoice.isPaidLock ||
                        ticketItem.invoice.paymentStatus === 'Paid' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                            <Lock className="h-3.5 w-3.5" />
                            Payment Verified (Paid)
                          </span>
                        ) : ticketItem.invoice.paymentStatus === 'Slip Uploaded' ||
                          ticketItem.invoice.paymentSlipUrl ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800">
                            <FileCheck2 className="h-3.5 w-3.5" />
                            Payment Slip Under Review
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                            <Clock className="h-3.5 w-3.5" />
                            Payment Pending
                          </span>
                        )}
                      </div>

                      {!(
                        ticketItem.invoice.isPaidLock ||
                        ticketItem.invoice.paymentStatus === 'Paid'
                      ) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <p className="text-[11px] text-slate-500">
                            {ticketItem.invoice.paymentStatus === 'Slip Uploaded'
                              ? 'Your bank transfer slip has been received and is awaiting admin confirmation.'
                              : 'Pay via bank transfer and upload your receipt directly here.'}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setPublicPayTarget({
                                ticket: ticketItem,
                                invoice: ticketItem.invoice,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700"
                          >
                            <Landmark className="h-3.5 w-3.5" />
                            {ticketItem.invoice.paymentStatus === 'Slip Uploaded'
                              ? 'View Bank Details & Update Slip'
                              : 'View Bank Details & Upload Payment Slip'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {ticketItem.status === 'Approved' && (
                    <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs font-medium text-primary-800">
                        Your triage request is approved. Create your patient account to
                        track visits and healing progress.
                      </p>
                      <button
                        type="button"
                        onClick={handleApprovedRegisterRedirect}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Register
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Photo Preview Modal */}
      {photoModalOpen && photoPreviewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="triage-photo-preview-title"
          onClick={() => setPhotoModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3
                  id="triage-photo-preview-title"
                  className="text-sm font-bold text-slate-900"
                >
                  Attached Wound Photo Preview
                </h3>
                <p className="text-xs text-slate-500 truncate max-w-sm">
                  {woundPhoto?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-slate-950 p-4 flex items-center justify-center">
              <img
                src={photoPreviewUrl}
                alt="Attached wound verification"
                className="max-h-[65vh] w-auto rounded-lg object-contain"
              />
            </div>

            <div className="flex justify-end border-t border-slate-200 px-5 py-3 bg-white">
              <button
                type="button"
                onClick={() => setPhotoModalOpen(false)}
                className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700"
              >
                Looks Good
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Public Triage Bank Transfer & Slip Upload Modal */}
      <BankTransferModal
        isOpen={Boolean(publicPayTarget)}
        onClose={() => setPublicPayTarget(null)}
        bankSettings={bankSettings}
        invoice={publicPayTarget?.invoice}
        publicTicketId={publicPayTarget?.ticket?._id || null}
        defaultMobileNumber={statusMobileNumber.trim()}
        onSuccess={async (data) => {
          setPaymentFeedback(
            data?.message || 'Payment Slip Under Review. Thank you!'
          );
          await refreshStatusSearch();
        }}
      />
    </div>
  );
}
