import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BriefcaseMedical,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  HeartPulse,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UploadCloud,
  User,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import axiosClient, { getApiErrorMessage } from '../api/axiosClient';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';

const MAX_RECRUIT_CERTIFICATES = 5;
const formatFileSize = (bytes) => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_PATTERN = /^0\d{9}$/;

const PORTAL_CONFIG = {
  patient: {
    role: 'Patient',
    badge: 'Patient Care Portal',
    icon: UserCheck,
    loginTitle: 'Patient Sign In',
    loginSubtitle: 'Sign in to view your appointments, wound healing progress, and care invoices.',
    registerTitle: 'Create Patient Account',
    registerSubtitle: 'Register as a patient to manage your care visits and healing tracker.',
    loginTabLabel: 'Patient Sign In',
    registerTabLabel: 'Create Patient Account',
  },
  nurse: {
    role: 'Nurse',
    badge: 'Nursing Officer Portal',
    icon: Stethoscope,
    loginTitle: 'Registered Nurse Sign In',
    loginSubtitle: 'Sign in to access assigned home visits, wound capture, and field sync.',
    registerTitle: 'Create Nurse Account',
    registerSubtitle: 'Register an SLNC-accredited nursing officer account using your clinic code.',
    loginTabLabel: 'Nurse Sign In',
    registerTabLabel: 'Create Nurse Account',
  },
  admin: {
    role: 'Admin',
    badge: 'Clinic Admin Portal',
    icon: ShieldCheck,
    loginTitle: 'Administrator Sign In',
    loginSubtitle: 'Sign in to manage clinical triage, nurse scheduling, inventory, and billing.',
    registerTitle: 'Create Admin Account',
    registerSubtitle: 'Provision an administrator account with your center authorization code.',
    loginTabLabel: 'Admin Sign In',
    registerTabLabel: 'Create Admin Account',
  },
};

const INITIAL_FORM_STATE = {
  name: '',
  email: '',
  mobileNumber: '',
  homeAddress: '',
  registrationNumber: '',
  currentRegion: '',
  nurseAccessCode: '',
  adminAccessCode: '',
  password: '',
  confirmPassword: '',
};

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    login,
    verifyLoginOtp,
    register,
    verifyRegisterOtp,
    sendForgotPasswordOtp,
    resetPasswordWithOtp,
    isAuthenticated,
    user,
    logoutReason,
    clearLogoutReason,
  } = useAuth();

  const initialModeParam = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const initialMobileParam = searchParams.get('mobile') || '';

  const [portal, setPortal] = useState('patient'); // 'patient' | 'nurse' | 'admin'
  const [mode, setMode] = useState(initialModeParam); // 'login' | 'register'
  const [authStep, setAuthStep] = useState('credentials'); // 'credentials' | 'otp' | 'forgot-email' | 'forgot-reset'
  const [formState, setFormState] = useState({
    ...INITIAL_FORM_STATE,
    mobileNumber: initialModeParam === 'register' ? initialMobileParam : '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // OTP Verification state
  const [otpCode, setOtpCode] = useState('');
  const [pendingOtpContext, setPendingOtpContext] = useState(null);
  const [resendingOtp, setResendingOtp] = useState(false);

  // Forgot Password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);

  // Public Nurse Recruitment Application Modal state
  const certInputRef = useRef(null);
  const [recruitModalOpen, setRecruitModalOpen] = useState(false);
  const [recruitForm, setRecruitForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    slmcNumber: '',
    qualifications: '',
  });
  const [recruitCertFiles, setRecruitCertFiles] = useState([]);
  const [localCertPreview, setLocalCertPreview] = useState(null);
  const [recruitStep, setRecruitStep] = useState('details'); // 'details' | 'otp'
  const [recruitOtp, setRecruitOtp] = useState('');
  const [recruitOtpInfo, setRecruitOtpInfo] = useState('');
  const [resendingRecruitOtp, setResendingRecruitOtp] = useState(false);
  const [recruitError, setRecruitError] = useState('');
  const [recruitSuccess, setRecruitSuccess] = useState('');
  const [submittingRecruit, setSubmittingRecruit] = useState(false);

  const activeConfig = PORTAL_CONFIG[portal];
  const ActivePortalIcon = activeConfig.icon;

  useEffect(() => {
    const modeParam = searchParams.get('mode');
    const mobileParam = searchParams.get('mobile') || '';
    if (modeParam === 'register') {
      setPortal('patient');
      setMode('register');
      setFormState((prev) => ({
        ...prev,
        mobileNumber: mobileParam,
      }));
    }
  }, [searchParams]);

  useEffect(() => {
    if (isAuthenticated && user?.role) {
      navigate(getRoleDashboardPath(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const resetTransientAuthFlows = () => {
    setAuthStep('credentials');
    setOtpCode('');
    setPendingOtpContext(null);
    setForgotEmail('');
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotNewPassword(false);
    setFieldErrors({});
    setApiError('');
    setInfoMessage('');
  };

  const switchPortal = (nextPortal) => {
    setPortal(nextPortal);
    setMode('login');
    setFormState(INITIAL_FORM_STATE);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setShowAccessCode(false);
    resetTransientAuthFlows();
    if (logoutReason) clearLogoutReason();
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setShowAccessCode(false);
    resetTransientAuthFlows();
    if (logoutReason) clearLogoutReason();
  };

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const validateForm = () => {
    const errors = {};
    const trimmedEmail = formState.email.trim();

    if (mode === 'register') {
      if (!formState.name.trim() || formState.name.trim().length < 2) {
        errors.name = 'Full name must be at least 2 characters.';
      }

      if (portal === 'patient') {
        const trimmedPhone = formState.mobileNumber.trim();
        if (!trimmedPhone) {
          errors.mobileNumber = 'Mobile number is required.';
        } else if (!PHONE_PATTERN.test(trimmedPhone)) {
          errors.mobileNumber =
            'Enter a valid 10-digit Sri Lankan phone number starting with 0.';
        }

        if (!formState.homeAddress.trim() || formState.homeAddress.trim().length < 5) {
          errors.homeAddress = 'Please enter your complete home address.';
        }
      }

      if (portal === 'nurse') {
        if (!formState.registrationNumber.trim()) {
          errors.registrationNumber = 'SLNC registration number is required.';
        }
        if (!formState.currentRegion.trim()) {
          errors.currentRegion = 'Assigned care region is required.';
        }
        if (
          formState.mobileNumber.trim() &&
          !PHONE_PATTERN.test(formState.mobileNumber.trim())
        ) {
          errors.mobileNumber =
            'Enter a valid 10-digit Sri Lankan phone number starting with 0.';
        }
        if (!formState.nurseAccessCode.trim()) {
          errors.nurseAccessCode = 'Nursing Officer Authorization Code is required.';
        }
      }

      if (portal === 'admin') {
        if (!formState.adminAccessCode.trim()) {
          errors.adminAccessCode = 'Administrator Authorization Code is required.';
        }
      }
    }

    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!formState.password) {
      errors.password = 'Password is required.';
    } else if (formState.password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }

    if (mode === 'register') {
      if (!formState.confirmPassword) {
        errors.confirmPassword = 'Please confirm your password.';
      } else if (formState.confirmPassword !== formState.password) {
        errors.confirmPassword = 'Passwords do not match.';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setApiError('');
    setInfoMessage('');
    if (logoutReason) clearLogoutReason();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        const result = await login(
          formState.email.trim(),
          formState.password,
          portal
        );
        if (result?.requiresOtp) {
          setPendingOtpContext({
            flow: 'login',
            email: result.email,
            role: result.role,
            payload: null,
          });
          setOtpCode('');
          setAuthStep('otp');
          setInfoMessage(
            result.message ||
              `Enter the 6-digit 2FA verification code sent to ${result.email}.`
          );
        } else if (result?.role) {
          navigate(getRoleDashboardPath(result.role), { replace: true });
        }
      } else {
        const payload = {
          name: formState.name.trim(),
          email: formState.email.trim(),
          password: formState.password,
          role: activeConfig.role,
        };

        if (portal === 'patient') {
          payload.mobileNumber = formState.mobileNumber.trim();
          payload.homeAddress = formState.homeAddress.trim();
        } else if (portal === 'nurse') {
          payload.registrationNumber = formState.registrationNumber.trim();
          payload.currentRegion = formState.currentRegion.trim();
          if (formState.mobileNumber.trim()) {
            payload.mobileNumber = formState.mobileNumber.trim();
          }
          payload.staffAccessCode = formState.nurseAccessCode.trim();
        } else if (portal === 'admin') {
          payload.adminAccessCode = formState.adminAccessCode.trim();
        }

        const result = await register(payload);
        if (result?.requiresOtp) {
          setPendingOtpContext({
            flow: 'register',
            email: result.email,
            role: result.role,
            payload,
          });
          setOtpCode('');
          setAuthStep('otp');
          setInfoMessage(
            result.message ||
              `Enter the 6-digit verification code sent to ${result.email} to complete registration.`
          );
        } else if (result?.role) {
          navigate(getRoleDashboardPath(result.role), { replace: true });
        }
      }
    } catch (error) {
      const fallbackMessage =
        mode === 'login'
          ? 'Unable to sign in. Please verify your credentials and try again.'
          : 'Unable to complete registration. Please check your details and try again.';
      setApiError(getApiErrorMessage(error, fallbackMessage));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtpSubmit = async (event) => {
    event.preventDefault();
    setApiError('');
    setInfoMessage('');

    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setApiError('Please enter the 6-digit numeric verification code.');
      return;
    }

    if (!pendingOtpContext) {
      setAuthStep('credentials');
      return;
    }

    setIsSubmitting(true);
    try {
      let authenticatedUser;
      if (pendingOtpContext.flow === 'login') {
        authenticatedUser = await verifyLoginOtp(
          pendingOtpContext.email,
          cleanOtp,
          portal
        );
      } else {
        authenticatedUser = await verifyRegisterOtp(
          pendingOtpContext.email,
          cleanOtp,
          pendingOtpContext.role
        );
      }
      navigate(getRoleDashboardPath(authenticatedUser.role), { replace: true });
    } catch (error) {
      setApiError(
        getApiErrorMessage(
          error,
          'Invalid or expired verification code. Please check and try again.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setApiError('');
    setInfoMessage('');
    setResendingOtp(true);

    try {
      if (authStep === 'forgot-reset') {
        const res = await sendForgotPasswordOtp(forgotEmail.trim(), portal);
        setInfoMessage(
          res?.message || `A new password reset OTP has been sent to ${forgotEmail.trim()}.`
        );
      } else if (pendingOtpContext?.flow === 'login') {
        const res = await login(formState.email.trim(), formState.password, portal);
        setInfoMessage(
          res?.message || `A new 2FA code has been sent to ${pendingOtpContext.email}.`
        );
      } else if (pendingOtpContext?.flow === 'register' && pendingOtpContext.payload) {
        const res = await register(pendingOtpContext.payload);
        setInfoMessage(
          res?.message ||
            `A new verification code has been sent to ${pendingOtpContext.email}.`
        );
      }
    } catch (error) {
      setApiError(
        getApiErrorMessage(error, 'Unable to resend verification code right now.')
      );
    } finally {
      setResendingOtp(false);
    }
  };

  const openForgotPasswordFlow = () => {
    setApiError('');
    setInfoMessage('');
    setFieldErrors({});
    setForgotEmail(formState.email.trim());
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setAuthStep('forgot-email');
  };

  const handleSendForgotOtp = async (event) => {
    event.preventDefault();
    setApiError('');
    setInfoMessage('');

    const cleanEmail = forgotEmail.trim();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setApiError('Please enter a valid account email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await sendForgotPasswordOtp(cleanEmail, portal);
      setAuthStep('forgot-reset');
      setInfoMessage(
        res?.message || `A 6-digit password reset code has been sent to ${cleanEmail}.`
      );
    } catch (error) {
      setApiError(
        getApiErrorMessage(
          error,
          'Unable to send password reset code for this portal.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmPasswordReset = async (event) => {
    event.preventDefault();
    setApiError('');
    setInfoMessage('');

    if (!/^\d{6}$/.test(forgotOtp.trim())) {
      setApiError('Please enter the 6-digit verification code sent to your email.');
      return;
    }
    if (!forgotNewPassword || forgotNewPassword.length < 8) {
      setApiError('New password must be at least 8 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setApiError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await resetPasswordWithOtp(
        forgotEmail.trim(),
        forgotOtp.trim(),
        forgotNewPassword,
        portal
      );
      setAuthStep('credentials');
      setMode('login');
      setFormState((prev) => ({
        ...prev,
        email: forgotEmail.trim(),
        password: '',
      }));
      setInfoMessage(
        res?.message || 'Password reset successful. Please sign in with your new password.'
      );
    } catch (error) {
      setApiError(
        getApiErrorMessage(
          error,
          'Unable to reset password. Check your OTP and try again.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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

  const closeRecruitmentModal = () => {
    closeLocalCertPreview();
    setRecruitModalOpen(false);
  };

  const openRecruitmentModal = () => {
    closeLocalCertPreview();
    setRecruitForm({
      fullName: '',
      email: '',
      mobileNumber: '',
      slmcNumber: '',
      qualifications: '',
    });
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
    setRecruitModalOpen(true);
  };

  const handleRecruitCertSelect = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const allowedExt = /\.(pdf|jpe?g|png)$/i;
    const nextFiles = [...recruitCertFiles];
    let validationIssue = '';

    for (const file of incoming) {
      if (!allowedExt.test(file.name || '')) {
        validationIssue = 'Please upload .pdf, .jpg, .jpeg, or .png certificates only.';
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
    if (!recruitForm.qualifications.trim() || recruitForm.qualifications.trim().length < 5) {
      setRecruitError('Please summarize your nursing qualifications and experience.');
      return false;
    }
    if (recruitCertFiles.length === 0) {
      setRecruitError(
        'Please upload at least one qualification certificate (.pdf, .jpg, or .png).'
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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Clinical Brand & Security Panel */}
      <aside className="lg:w-5/12 bg-gradient-to-br from-primary-800 via-primary-700 to-primary-600 text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide uppercase backdrop-blur-sm">
            <HeartPulse className="h-4 w-4 text-primary-100" />
            Reality Nursing Care Center
          </div>

          <h1 className="mt-6 text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
            Integrated Digital Platform for Clinical Home &amp; Center Care
          </h1>
          <p className="mt-4 text-sm sm:text-base text-primary-50/90 leading-relaxed max-w-md">
            Dedicated role portals for patients, Sri Lanka Nursing Council registered
            nursing officers, and clinic administrators across regional care networks.
          </p>

          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3 rounded-xl bg-white/10 p-4 backdrop-blur-sm">
              <ShieldCheck className="h-5 w-5 text-primary-100 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Verified Staff Access Control</p>
                <p className="text-xs text-primary-100/90 mt-0.5">
                  Nursing officer and administrator onboarding is protected by issued
                  credential authorization codes and role-scoped JWTs.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-white/10 p-4 backdrop-blur-sm">
              <Clock className="h-5 w-5 text-primary-100 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">10-Minute Clinical Session Guard</p>
                <p className="text-xs text-primary-100/90 mt-0.5">
                  Automatic inactivity sign-out safeguards sensitive patient records on
                  shared clinical terminals.
                </p>
              </div>
            </div>
          </div>

          {/* Public Nurse Recruitment Card */}
          <div className="mt-6 rounded-xl border border-white/25 bg-white/15 p-5 backdrop-blur-sm shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-100">
              <BriefcaseMedical className="h-4 w-4" />
              Clinical Careers &amp; Onboarding
            </div>
            <h2 className="mt-1.5 text-base font-bold text-white">
              Apply as a Registered Nursing Officer
            </h2>
            <p className="mt-1 text-xs text-primary-50/90 leading-relaxed">
              Are you an SLMC-qualified nursing officer? Submit your credentials and
              certificate to join our home-care network.
            </p>
            <button
              type="button"
              onClick={openRecruitmentModal}
              className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-primary-800 shadow-sm transition hover:bg-primary-50"
            >
              <Stethoscope className="h-3.5 w-3.5 text-primary-700" />
              Apply as a Registered Nursing Officer
            </button>
          </div>
        </div>

        {/* Public Emergency Triage Gateway Callout */}
        <div className="mt-8 rounded-xl border border-emergency-200/40 bg-emergency-600/95 p-5 shadow-lg">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emergency-50">
            <Activity className="h-4 w-4" />
            Urgent Wound Intake
          </div>
          <p className="mt-1.5 text-sm text-white/95">
            Need immediate clinical wound assessment without signing in first?
          </p>
          <Link
            to="/triage"
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emergency-600 transition hover:bg-emergency-50"
          >
            Open Public Triage Gateway
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </aside>

      {/* Right Portal Authentication Panel */}
      <main className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-5">
          {/* Back to Patient Portal button when on Staff Portal */}
          {portal !== 'patient' && (
            <div>
              <button
                type="button"
                onClick={() => switchPortal('patient')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-primary-500 hover:text-primary-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Patient Portal
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            {/* Portal Identifier Badge */}
            <div className="mb-4 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
                <ActivePortalIcon className="h-3.5 w-3.5" />
                {activeConfig.badge}
              </span>
            </div>

            {/* Sign In / Create Account Mode Tabs */}
            <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'login'
                    ? 'bg-white text-primary-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {activeConfig.loginTabLabel}
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'register'
                    ? 'bg-white text-primary-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {activeConfig.registerTabLabel}
              </button>
            </div>

            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900">
                {authStep === 'otp'
                  ? 'Email Verification (OTP)'
                  : authStep === 'forgot-email' || authStep === 'forgot-reset'
                    ? `Reset ${activeConfig.role} Password`
                    : mode === 'login'
                      ? activeConfig.loginTitle
                      : activeConfig.registerTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {authStep === 'otp'
                  ? `Enter the 6-digit verification code emailed to ${pendingOtpContext?.email || ''}.`
                  : authStep === 'forgot-email'
                    ? 'Enter your registered email address to receive a 6-digit password reset code.'
                    : authStep === 'forgot-reset'
                      ? `Enter the 6-digit code sent to ${forgotEmail} and choose a new password.`
                      : mode === 'login'
                        ? activeConfig.loginSubtitle
                        : activeConfig.registerSubtitle}
              </p>
            </div>

            {/* Session Timeout / Unauthorized Notice */}
            {authStep === 'credentials' && mode === 'login' && logoutReason === 'inactivity' && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900"
              >
                <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  You were automatically signed out after 10 minutes of inactivity to
                  protect clinical data.
                </span>
              </div>
            )}

            {authStep === 'credentials' && mode === 'login' && logoutReason === 'unauthorized' && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-emergency-200 bg-emergency-50 p-3.5 text-sm text-emergency-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Your session expired or became invalid. Please sign in again.</span>
              </div>
            )}

            {/* Info / OTP Feedback Banner */}
            {infoMessage && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-primary-200 bg-primary-50 p-3.5 text-sm text-primary-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-primary-700" />
                <span>{infoMessage}</span>
              </div>
            )}

            {/* API Error Banner */}
            {apiError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-emergency-200 bg-emergency-50 p-3.5 text-sm text-emergency-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{apiError}</span>
              </div>
            )}

            {authStep === 'otp' ? (
              <form onSubmit={handleVerifyOtpSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="otpCodeInput"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    6-Digit Verification Code
                  </label>
                  <input
                    id="otpCodeInput"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full rounded-lg border border-slate-300 bg-white py-3 px-4 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 placeholder:text-slate-300 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {isSubmitting
                    ? 'Verifying Code...'
                    : pendingOtpContext?.flow === 'register'
                      ? 'Verify & Complete Registration'
                      : 'Verify & Sign In'}
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthStep('credentials');
                      setApiError('');
                      setInfoMessage('');
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to form
                  </button>

                  <button
                    type="button"
                    disabled={resendingOtp}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:text-primary-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                    {resendingOtp ? 'Resending...' : 'Resend OTP'}
                  </button>
                </div>
              </form>
            ) : authStep === 'forgot-email' ? (
              <form onSubmit={handleSendForgotOtp} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="forgotEmailInput"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Account Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="forgotEmailInput"
                      type="email"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Sending Reset Code...' : 'Send 6-Digit Reset Code'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthStep('credentials');
                    setApiError('');
                    setInfoMessage('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Return to Sign In
                </button>
              </form>
            ) : authStep === 'forgot-reset' ? (
              <form onSubmit={handleConfirmPasswordReset} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="forgotOtpInput"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    6-Digit Reset OTP
                  </label>
                  <input
                    id="forgotOtpInput"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={forgotOtp}
                    onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 px-4 text-center font-mono text-xl font-bold tracking-[0.4em] text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="forgotNewPasswordInput"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="forgotNewPasswordInput"
                      type={showForgotNewPassword ? 'text' : 'password'}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotNewPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showForgotNewPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="forgotConfirmPasswordInput"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="forgotConfirmPasswordInput"
                      type={showForgotNewPassword ? 'text' : 'password'}
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Resetting Password...' : 'Reset Password'}
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setAuthStep('credentials')}
                    className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={resendingOtp}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:text-primary-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                    {resendingOtp ? 'Resending...' : 'Resend OTP'}
                  </button>
                </div>
              </form>
            ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Full Name (All Registration Modes) */}
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="name"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      value={formState.name}
                      onChange={handleFieldChange}
                      aria-invalid={Boolean(fieldErrors.name)}
                      placeholder={
                        portal === 'patient'
                          ? 'e.g., Samanthi Silva'
                          : portal === 'nurse'
                            ? 'e.g., Nimali Fernando'
                            : 'e.g., Dr. Aravinda Perera'
                      }
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        fieldErrors.name
                          ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                          : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                      }`}
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="mt-1.5 text-xs font-medium text-emergency-600">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>
              )}

              {/* Email Address */}
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={formState.email}
                    onChange={handleFieldChange}
                    aria-invalid={Boolean(fieldErrors.email)}
                    placeholder={
                      portal === 'patient'
                        ? 'name@example.com'
                        : 'staff@realitycare.lk'
                    }
                    className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                      fieldErrors.email
                        ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                        : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                    }`}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1.5 text-xs font-medium text-emergency-600">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              {/* Patient Registration Fields */}
              {mode === 'register' && portal === 'patient' && (
                <>
                  <div>
                    <label
                      htmlFor="mobileNumber"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Mobile Number
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="mobileNumber"
                        name="mobileNumber"
                        type="tel"
                        maxLength={10}
                        autoComplete="tel"
                        value={formState.mobileNumber}
                        onChange={handleFieldChange}
                        aria-invalid={Boolean(fieldErrors.mobileNumber)}
                        placeholder="0771234567"
                        className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                          fieldErrors.mobileNumber
                            ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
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

                  <div>
                    <label
                      htmlFor="homeAddress"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Home Address
                    </label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="homeAddress"
                        name="homeAddress"
                        type="text"
                        autoComplete="street-address"
                        value={formState.homeAddress}
                        onChange={handleFieldChange}
                        aria-invalid={Boolean(fieldErrors.homeAddress)}
                        placeholder="No. 42, Galle Road, Dehiwala"
                        className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                          fieldErrors.homeAddress
                            ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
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
                </>
              )}

              {/* Nurse Registration Fields */}
              {mode === 'register' && portal === 'nurse' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="registrationNumber"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        SLNC Registration No.
                      </label>
                      <div className="relative">
                        <BadgeCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="registrationNumber"
                          name="registrationNumber"
                          type="text"
                          value={formState.registrationNumber}
                          onChange={handleFieldChange}
                          aria-invalid={Boolean(fieldErrors.registrationNumber)}
                          placeholder="SLNC-RN-2041"
                          className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                            fieldErrors.registrationNumber
                              ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                              : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                          }`}
                        />
                      </div>
                      {fieldErrors.registrationNumber && (
                        <p className="mt-1.5 text-xs font-medium text-emergency-600">
                          {fieldErrors.registrationNumber}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="currentRegion"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Assigned Region
                      </label>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="currentRegion"
                          name="currentRegion"
                          type="text"
                          value={formState.currentRegion}
                          onChange={handleFieldChange}
                          aria-invalid={Boolean(fieldErrors.currentRegion)}
                          placeholder="e.g., Colombo"
                          className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                            fieldErrors.currentRegion
                              ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                              : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                          }`}
                        />
                      </div>
                      {fieldErrors.currentRegion && (
                        <p className="mt-1.5 text-xs font-medium text-emergency-600">
                          {fieldErrors.currentRegion}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Contact Mobile Number */}
                  <div>
                    <label
                      htmlFor="nurseMobileNumber"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Mobile Number (Optional)
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="nurseMobileNumber"
                        name="mobileNumber"
                        type="tel"
                        value={formState.mobileNumber}
                        onChange={handleFieldChange}
                        aria-invalid={Boolean(fieldErrors.mobileNumber)}
                        placeholder="0771234567"
                        className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                          fieldErrors.mobileNumber
                            ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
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

                  {/* Masked Nursing Officer Authorization Code */}
                  <div>
                    <label
                      htmlFor="nurseAccessCode"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Nursing Officer Authorization Code
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="nurseAccessCode"
                        name="nurseAccessCode"
                        type={showAccessCode ? 'text' : 'password'}
                        autoComplete="off"
                        value={formState.nurseAccessCode}
                        onChange={handleFieldChange}
                        aria-invalid={Boolean(fieldErrors.nurseAccessCode)}
                        placeholder="Enter one-time code (NRS-XXXX-XX)"
                        className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                          fieldErrors.nurseAccessCode
                            ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                            : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAccessCode((prev) => !prev)}
                        aria-label={
                          showAccessCode
                            ? 'Hide authorization code'
                            : 'Show authorization code'
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showAccessCode ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.nurseAccessCode && (
                      <p className="mt-1.5 text-xs font-medium text-emergency-600">
                        {fieldErrors.nurseAccessCode}
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* Masked Administrator Authorization Code */}
              {mode === 'register' && portal === 'admin' && (
                <div>
                  <label
                    htmlFor="adminAccessCode"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Administrator Authorization Code
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="adminAccessCode"
                      name="adminAccessCode"
                      type={showAccessCode ? 'text' : 'password'}
                      autoComplete="off"
                      value={formState.adminAccessCode}
                      onChange={handleFieldChange}
                      aria-invalid={Boolean(fieldErrors.adminAccessCode)}
                      placeholder="Enter issued authorization code"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        fieldErrors.adminAccessCode
                          ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                          : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessCode((prev) => !prev)}
                      aria-label={
                        showAccessCode
                          ? 'Hide authorization code'
                          : 'Show authorization code'
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showAccessCode ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.adminAccessCode && (
                    <p className="mt-1.5 text-xs font-medium text-emergency-600">
                      {fieldErrors.adminAccessCode}
                    </p>
                  )}
                </div>
              )}

              {/* Password Input */}
              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={formState.password}
                    onChange={handleFieldChange}
                    aria-invalid={Boolean(fieldErrors.password)}
                    placeholder={
                      mode === 'login' ? 'Enter your password' : 'Minimum 8 characters'
                    }
                    className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                      fieldErrors.password
                        ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                        : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1.5 text-xs font-medium text-emergency-600">
                    {fieldErrors.password}
                  </p>
                )}

                {mode === 'login' && (
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="button"
                      onClick={openForgotPasswordFlow}
                      className="text-xs font-semibold text-primary-700 hover:text-primary-800 hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                )}
              </div>

              {/* Confirm Password (Registration only) */}
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="confirmPassword"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="confirmPassword"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={formState.confirmPassword}
                      onChange={handleFieldChange}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      placeholder="Re-enter your password"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        fieldErrors.confirmPassword
                          ? 'border-emergency-500 focus:border-emergency-500 focus:ring-emergency-200'
                          : 'border-slate-300 focus:border-primary-600 focus:ring-primary-100'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? 'Hide confirm password'
                          : 'Show confirm password'
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1.5 text-xs font-medium text-emergency-600">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {mode === 'login' ? (
                  <>
                    <span>{isSubmitting ? 'Signing In...' : 'Sign In to Portal'}</span>
                    {!isSubmitting && <ArrowRight className="h-4 w-4" />}
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>
                      {isSubmitting
                        ? 'Creating Account...'
                        : activeConfig.registerTabLabel}
                    </span>
                  </>
                )}
              </button>

              {/* Staff Account Verification Disclaimer Notice (Nurse & Admin Registration) */}
              {mode === 'register' && (portal === 'nurse' || portal === 'admin') && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
                  <span className="font-semibold text-slate-800">
                    Staff Account Verification Notice:
                  </span>{' '}
                  Access codes are issued exclusively by Reality Nursing Care Center
                  management following verification of clinical qualifications and
                  professional credentials. If you have been appointed to our clinical or
                  administrative team and have not received your authorization code, please
                  contact the center director.
                </div>
              )}
            </form>
            )}

            {/* Public Triage Link */}
            <div className="mt-6 border-t border-slate-100 pt-4 text-center">
              <Link
                to="/triage"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emergency-600 hover:text-emergency-700"
              >
                <Activity className="h-3.5 w-3.5" />
                Need urgent wound triage? Open Public Triage Gateway
              </Link>
            </div>
          </div>

          {/* Bottom Staff Portal Switcher */}
          {portal === 'patient' ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
                Clinical &amp; Administrative Staff Access
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => switchPortal('nurse')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 transition hover:border-primary-500 hover:bg-primary-50 hover:text-primary-700"
                >
                  <Stethoscope className="h-4 w-4 text-primary-600 shrink-0" />
                  <span>Nursing Officer Portal</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchPortal('admin')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 transition hover:border-primary-500 hover:bg-primary-50 hover:text-primary-700"
                >
                  <ShieldCheck className="h-4 w-4 text-primary-600 shrink-0" />
                  <span>Clinic Admin Portal</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <button
                type="button"
                onClick={() =>
                  switchPortal(portal === 'nurse' ? 'admin' : 'nurse')
                }
                className="text-xs font-semibold text-slate-600 hover:text-primary-700"
              >
                {portal === 'nurse'
                  ? 'Switch to Clinic Admin Portal'
                  : 'Switch to Nursing Officer Portal'}
              </button>
            </div>
          )}
        </div>
      </main>
      {/* Public Nurse Recruitment Application Modal */}
      {recruitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nurse-recruit-modal-title"
          onClick={closeRecruitmentModal}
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
                onClick={closeRecruitmentModal}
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
                    onClick={closeRecruitmentModal}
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
                      Qualification Certificates (.PDF, .JPG, .PNG — max 5 files){' '}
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
                          ? 'Click to add more certificates (PDF / JPG / PNG, max 5MB each)'
                          : 'Click to upload certificates (up to 5 files, PDF / JPG / PNG, max 5MB each)'}
                    </span>
                  </button>
                  <input
                    ref={certInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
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
                    onClick={closeRecruitmentModal}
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
                    6-Digit Email Verification Code <span className="text-emergency-600">*</span>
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
                    onClick={closeRecruitmentModal}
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
      )}

      {/* Local Certificate File Preview Modal */}
      <DocumentPreviewModal
        isOpen={Boolean(localCertPreview)}
        onClose={closeLocalCertPreview}
        title={localCertPreview?.name || 'Certificate Preview'}
        subtitle={localCertPreview?.subtitle || ''}
        fileUrl={localCertPreview?.url}
        isPdf={localCertPreview?.isPdf}
      />
    </div>
  );
}
