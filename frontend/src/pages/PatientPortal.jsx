import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileCheck2,
  FileImage,
  HeartPulse,
  Landmark,
  LineChart as LineChartIcon,
  Lock,
  LogOut,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Stethoscope,
  Trash2,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import WoundHealingChart from '../components/WoundHealingChart';
import BankTransferModal from '../components/BankTransferModal';
import DocumentPreviewModal from '../components/DocumentPreviewModal';

const SRI_LANKAN_PHONE_REGEX = /^0\d{9}$/;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png)$/i;

const STATUS_BADGE_STYLES = {
  Unassigned: 'bg-amber-100 text-amber-800',
  Scheduled: 'bg-primary-100 text-primary-800',
  Active: 'bg-sky-100 text-sky-800',
  Completed: 'bg-emerald-100 text-emerald-800',
  Cancelled: 'bg-slate-200 text-slate-700',
};

const TRIAGE_BADGE_STYLES = {
  Pending: 'bg-amber-100 text-amber-800',
  Approved: 'bg-primary-100 text-primary-800',
  Rejected: 'bg-emergency-100 text-emergency-700',
};

const derivePatientMobile = (user) => {
  if (user?.mobileNumber && SRI_LANKAN_PHONE_REGEX.test(user.mobileNumber)) {
    return user.mobileNumber;
  }
  const emailMatch = (user?.email || '').match(/^(0\d{9})@patient\.realitycare\.lk$/);
  return emailMatch ? emailMatch[1] : '';
};

const getTicketRootId = (ticket) => {
  if (!ticket) return '';
  if (ticket.parentCaseId) {
    return typeof ticket.parentCaseId === 'object'
      ? ticket.parentCaseId._id
      : ticket.parentCaseId;
  }
  return ticket._id;
};

export default function PatientPortal() {
  const { user, logout } = useAuth();
  const patientId = user?._id || user?.id;

  const [appointments, setAppointments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [triageRequests, setTriageRequests] = useState([]);
  const [loadingAppointments, setLoadingAppointments] = useState(true);
  const [error, setError] = useState('');
  const [portalFeedback, setPortalFeedback] = useState('');

  // Nested Wound Cases UI state
  const [expandedCaseIds, setExpandedCaseIds] = useState({});
  const [selectedChartCaseId, setSelectedChartCaseId] = useState(null);

  // Triage Modal state ('new' | 'followup')
  const triageFileRef = useRef(null);
  const healingSectionRef = useRef(null);
  const [triageModalOpen, setTriageModalOpen] = useState(false);
  const [triageModalMode, setTriageModalMode] = useState('new');
  const [followUpParentCase, setFollowUpParentCase] = useState(null);
  const [triageForm, setTriageForm] = useState({
    woundLabel: '',
    patientName: user?.name || '',
    mobileNumber: derivePatientMobile(user),
    homeAddress: user?.homeAddress || '',
    description: '',
  });
  const [triagePhoto, setTriagePhoto] = useState(null);
  const [triagePreviewUrl, setTriagePreviewUrl] = useState('');
  const [triagePhotoPreviewModal, setTriagePhotoPreviewModal] = useState(false);
  const [triageFormError, setTriageFormError] = useState('');
  const [submittingTriage, setSubmittingTriage] = useState(false);

  // Bank Transfer Payment & Slip Modal state
  const [bankSettings, setBankSettings] = useState(null);
  const [payInvoiceTarget, setPayInvoiceTarget] = useState(null);
  const [previewSlipInvoice, setPreviewSlipInvoice] = useState(null);

  useEffect(() => {
    return () => {
      if (triagePreviewUrl) {
        URL.revokeObjectURL(triagePreviewUrl);
      }
    };
  }, [triagePreviewUrl]);

  const fetchPatientPortalData = useCallback(async () => {
    setLoadingAppointments(true);
    setError('');
    try {
      const [apptRes, invRes, triageRes, bankRes] = await Promise.all([
        axiosClient.get('/appointments'),
        axiosClient.get('/invoices/my'),
        axiosClient.get('/triage/my'),
        axiosClient.get('/settings/bank').catch(() => null),
      ]);
      setAppointments(apptRes.data?.data?.appointments || []);
      setInvoices(invRes.data?.data?.invoices || []);
      setTriageRequests(triageRes.data?.data?.tickets || []);
      if (bankRes?.data?.data?.settings) {
        setBankSettings(bankRes.data.data.settings);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to load your portal records.'
      );
    } finally {
      setLoadingAppointments(false);
    }
  }, []);

  useEffect(() => {
    fetchPatientPortalData();
  }, [fetchPatientPortalData]);

  // Group triage requests into parent-child wound case threads sorted by latest activity
  const woundCaseGroups = useMemo(() => {
    const groupMap = new Map();

    // Sort oldest -> newest first so root and chronological follow-ups order cleanly
    const chronological = [...triageRequests].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    for (const ticket of chronological) {
      const rootId = getTicketRootId(ticket);
      if (!rootId) continue;

      if (!groupMap.has(rootId)) {
        const parentObj =
          typeof ticket.parentCaseId === 'object' ? ticket.parentCaseId : null;
        groupMap.set(rootId, {
          rootId,
          woundLabel:
            ticket.woundLabel || parentObj?.woundLabel || 'Primary Wound Case',
          rootTicket: ticket.isFollowUp ? null : ticket,
          followUps: ticket.isFollowUp ? [ticket] : [],
          latestActivityAt: ticket.createdAt,
          latestStatus: ticket.status,
        });
      } else {
        const existing = groupMap.get(rootId);
        if (!ticket.isFollowUp && !existing.rootTicket) {
          existing.rootTicket = ticket;
          existing.woundLabel = ticket.woundLabel || existing.woundLabel;
        } else {
          existing.followUps.push(ticket);
        }
        if (
          new Date(ticket.createdAt).getTime() >
          new Date(existing.latestActivityAt).getTime()
        ) {
          existing.latestActivityAt = ticket.createdAt;
          existing.latestStatus = ticket.status;
        }
      }
    }

    return Array.from(groupMap.values()).sort(
      (a, b) =>
        new Date(b.latestActivityAt).getTime() -
        new Date(a.latestActivityAt).getTime()
    );
  }, [triageRequests]);

  // Default healing chart & expanded case to the most recently active wound case
  useEffect(() => {
    if (woundCaseGroups.length > 0) {
      const latestRootId = woundCaseGroups[0].rootId;
      setSelectedChartCaseId((prev) =>
        prev && woundCaseGroups.some((g) => g.rootId === prev)
          ? prev
          : latestRootId
      );
      setExpandedCaseIds((prev) =>
        Object.keys(prev).length === 0 ? { [latestRootId]: true } : prev
      );
    }
  }, [woundCaseGroups]);

  const toggleCaseExpanded = (rootId) => {
    setExpandedCaseIds((prev) => ({
      ...prev,
      [rootId]: !prev[rootId],
    }));
  };

  const handleViewCaseChart = (rootId) => {
    setSelectedChartCaseId(rootId);
    healingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const clearTriagePhoto = () => {
    if (triagePreviewUrl) {
      URL.revokeObjectURL(triagePreviewUrl);
    }
    setTriagePhoto(null);
    setTriagePreviewUrl('');
    if (triageFileRef.current) {
      triageFileRef.current.value = '';
    }
  };

  const openNewWoundModal = () => {
    clearTriagePhoto();
    setTriageModalMode('new');
    setFollowUpParentCase(null);
    setTriageForm({
      woundLabel: '',
      patientName: user?.name || '',
      mobileNumber: derivePatientMobile(user),
      homeAddress: user?.homeAddress || '',
      description: '',
    });
    setTriageFormError('');
    setTriageModalOpen(true);
  };

  const openFollowUpModal = (caseGroup) => {
    clearTriagePhoto();
    setTriageModalMode('followup');
    setFollowUpParentCase(caseGroup);
    const rootTicket = caseGroup.rootTicket || caseGroup.followUps[0];
    setTriageForm({
      woundLabel: caseGroup.woundLabel,
      patientName: rootTicket?.patientName || user?.name || '',
      mobileNumber: rootTicket?.mobileNumber || derivePatientMobile(user),
      homeAddress: rootTicket?.homeAddress || user?.homeAddress || '',
      description: '',
    });
    setTriageFormError('');
    setTriageModalOpen(true);
  };

  const handleTriagePhotoSelect = (file) => {
    if (!file) return;
    const isValidType =
      ALLOWED_MIME_TYPES.has((file.type || '').toLowerCase()) &&
      ALLOWED_EXTENSIONS.test(file.name || '');

    if (!isValidType) {
      clearTriagePhoto();
      setTriageFormError('Invalid photo format. Select a .jpg, .jpeg, or .png file.');
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      clearTriagePhoto();
      setTriageFormError('Photo size exceeds 5MB limit.');
      return;
    }

    if (triagePreviewUrl) {
      URL.revokeObjectURL(triagePreviewUrl);
    }
    setTriagePhoto(file);
    setTriagePreviewUrl(URL.createObjectURL(file));
    setTriageFormError('');
  };

  const handleSubmitPatientTriage = async (event) => {
    event.preventDefault();
    setTriageFormError('');

    if (triageModalMode === 'new') {
      if (!triageForm.woundLabel.trim() || triageForm.woundLabel.trim().length < 2) {
        setTriageFormError('Please enter a Wound Location / Title (e.g., Right Leg Ulcer).');
        return;
      }
      if (!triageForm.patientName.trim() || triageForm.patientName.trim().length < 2) {
        setTriageFormError('Full name is required.');
        return;
      }
      if (!SRI_LANKAN_PHONE_REGEX.test(triageForm.mobileNumber.trim())) {
        setTriageFormError(
          'Enter a valid 10-digit Sri Lankan mobile number starting with 0.'
        );
        return;
      }
      if (!triageForm.homeAddress.trim() || triageForm.homeAddress.trim().length < 5) {
        setTriageFormError('Please enter your complete home visit address.');
        return;
      }
    }

    if (!triageForm.description.trim() || triageForm.description.trim().length < 5) {
      setTriageFormError(
        triageModalMode === 'followup'
          ? 'Please enter your current wound update notes.'
          : 'Please describe your wound condition or visit request.'
      );
      return;
    }

    const payload = new FormData();
    if (triageModalMode === 'followup' && followUpParentCase) {
      payload.append('parentCaseId', followUpParentCase.rootId);
      payload.append('woundLabel', followUpParentCase.woundLabel);
      if (triageForm.patientName.trim()) {
        payload.append('patientName', triageForm.patientName.trim());
      }
      if (triageForm.mobileNumber.trim()) {
        payload.append('mobileNumber', triageForm.mobileNumber.trim());
      }
      if (triageForm.homeAddress.trim()) {
        payload.append('homeAddress', triageForm.homeAddress.trim());
      }
    } else {
      payload.append('woundLabel', triageForm.woundLabel.trim());
      payload.append('patientName', triageForm.patientName.trim());
      payload.append('mobileNumber', triageForm.mobileNumber.trim());
      payload.append('homeAddress', triageForm.homeAddress.trim());
    }
    payload.append('description', triageForm.description.trim());
    if (triagePhoto) {
      payload.append('woundPhoto', triagePhoto);
    }

    setSubmittingTriage(true);
    try {
      const response = await axiosClient.post('/triage', payload);
      const createdTicket = response.data?.data?.ticket;
      const rootId = getTicketRootId(createdTicket);
      clearTriagePhoto();
      setTriageModalOpen(false);
      setPortalFeedback(
        triageModalMode === 'followup'
          ? `Follow-up submitted for "${followUpParentCase?.woundLabel}".`
          : `New wound case "${createdTicket?.woundLabel || triageForm.woundLabel}" submitted.`
      );
      if (rootId) {
        setExpandedCaseIds((prev) => ({ ...prev, [rootId]: true }));
        setSelectedChartCaseId(rootId);
      }
      await fetchPatientPortalData();
    } catch (err) {
      setTriageFormError(
        err.response?.data?.message || 'Unable to submit triage request.'
      );
    } finally {
      setSubmittingTriage(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                Reality Nursing Care Center
              </h1>
              <p className="text-xs font-medium text-primary-700">
                Patient Care &amp; Healing Progress Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
              <Clock className="h-3.5 w-3.5" />
              10-Min Session Guard
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition hover:border-emergency-300 hover:bg-emergency-50 hover:text-emergency-700"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 space-y-6">
        {/* Welcome Banner */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-100 text-primary-700">
              <UserCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Welcome, {user?.name || 'Patient'}
              </h2>
              <p className="text-xs text-slate-500">
                {user?.email}
                {user?.currentRegion ? ` • ${user.currentRegion}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewWoundModal}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700"
          >
            <Plus className="h-4 w-4" />
            Report New Separate Wound
          </button>
        </section>

        {portalFeedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm font-medium text-primary-900"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-primary-700" />
              {portalFeedback}
            </span>
            <button type="button" onClick={() => setPortalFeedback('')}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Appointments */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Your Care Appointments
                </h3>
                <p className="text-xs text-slate-500">
                  Upcoming home visits and completed assessments
                </p>
              </div>
              <button
                type="button"
                onClick={fetchPatientPortalData}
                disabled={loadingAppointments}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-primary-700"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingAppointments ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-emergency-200 bg-emergency-50 p-3 text-xs text-emergency-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {loadingAppointments ? (
              <div className="py-10 text-center">
                <div className="mx-auto h-7 w-7 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
                <p className="mt-2 text-xs text-slate-500">Loading appointments...</p>
              </div>
            ) : appointments.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                <Calendar className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  No appointments scheduled
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Your scheduled nursing visits will appear here once dispatched.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {appointments.map((appt) => (
                  <article
                    key={appt._id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Calendar className="h-3.5 w-3.5 text-primary-600" />
                        {new Date(appt.appointmentDateTime).toLocaleString()}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE_STYLES[appt.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {appt.status}
                      </span>
                    </div>

                    {(appt.woundLabel || appt.rootCaseId?.woundLabel) && (
                      <p className="text-xs font-semibold text-primary-800">
                        Wound Case: {appt.woundLabel || appt.rootCaseId?.woundLabel}
                      </p>
                    )}

                    <div className="text-xs text-slate-600 space-y-1">
                      <p className="flex items-center gap-1.5">
                        <Stethoscope className="h-3.5 w-3.5 text-primary-600" />
                        {appt.assignedNurseId
                          ? `Nurse ${appt.assignedNurseId.name} (${
                              appt.assignedNurseId.registrationNumber || 'RN'
                            })`
                          : 'Nurse assignment pending'}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {appt.visitType}
                        {appt.routeRegion ? ` • ${appt.routeRegion}` : ''}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Right Column: Per-Wound Healing Progress Line Charts */}
          <section
            id="wound-healing-section"
            ref={healingSectionRef}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="border-b border-slate-100 pb-4 mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Wound Healing Progress Tracker
              </h3>
              <p className="text-xs text-slate-500">
                Select a wound case to inspect its chronological surface area progression
              </p>

              {woundCaseGroups.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {woundCaseGroups.map((group) => {
                    const isActive = selectedChartCaseId === group.rootId;
                    return (
                      <button
                        key={group.rootId}
                        type="button"
                        onClick={() => setSelectedChartCaseId(group.rootId)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          isActive
                            ? 'bg-primary-600 text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <LineChartIcon className="h-3.5 w-3.5" />
                        {group.woundLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <WoundHealingChart
              patientId={patientId}
              rootCaseId={selectedChartCaseId}
            />
          </section>
        </div>

        {/* Grouped Wound Cases & Nested Follow-Up Requests */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Your Triage Requests
                </h3>
                <p className="text-xs text-slate-500">
                  Wound cases grouped with nested follow-up updates and review statuses
                </p>
              </div>
            </div>
          </div>

          {woundCaseGroups.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
              <Activity className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                No wound cases or triage requests on record
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Use &ldquo;Report New Separate Wound&rdquo; above whenever you need clinical
                wound evaluation.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {woundCaseGroups.map((group) => {
                const isExpanded = Boolean(expandedCaseIds[group.rootId]);
                const primaryTicket = group.rootTicket || group.followUps[0];

                return (
                  <article
                    key={group.rootId}
                    className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden"
                  >
                    {/* Case Header */}
                    <button
                      type="button"
                      onClick={() => toggleCaseExpanded(group.rootId)}
                      className="w-full flex flex-wrap items-center justify-between gap-3 bg-white px-5 py-4 text-left hover:bg-slate-50/80 transition"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900">
                            {group.woundLabel}
                          </h4>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              TRIAGE_BADGE_STYLES[group.latestStatus] ||
                              'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {group.latestStatus}
                          </span>
                          {group.followUps.length > 0 && (
                            <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-700">
                              {group.followUps.length} Follow-Up
                              {group.followUps.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Case ID: <span className="font-mono">{group.rootId}</span> •
                          Last updated {new Date(group.latestActivityAt).toLocaleString()}
                        </p>
                      </div>

                      <span className="text-slate-400">
                        {isExpanded ? (
                          <ChevronUp className="h-5 w-5" />
                        ) : (
                          <ChevronDown className="h-5 w-5" />
                        )}
                      </span>
                    </button>

                    {/* Expanded Nested Thread & Actions */}
                    {isExpanded && (
                      <div className="border-t border-slate-200 p-5 space-y-4">
                        {/* Initial Wound Request */}
                        {primaryTicket && (
                          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-primary-700">
                                Initial Case Report
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  TRIAGE_BADGE_STYLES[primaryTicket.status] ||
                                  'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {primaryTicket.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {primaryTicket.description}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Submitted {new Date(primaryTicket.createdAt).toLocaleString()} •{' '}
                              {primaryTicket.initialWoundPhotoUrl
                                ? 'Photo attached'
                                : 'No photo attached'}
                            </p>
                          </div>
                        )}

                        {/* Nested Follow-Up Thread */}
                        {group.followUps.length > 0 && (
                          <div className="pl-4 border-l-2 border-primary-200 space-y-2.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              Nested Follow-Up Updates
                            </p>
                            {group.followUps.map((followUp) => (
                              <div
                                key={followUp._id}
                                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-slate-800">
                                    Follow-Up •{' '}
                                    {new Date(followUp.createdAt).toLocaleString()}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      TRIAGE_BADGE_STYLES[followUp.status] ||
                                      'bg-slate-200 text-slate-700'
                                    }`}
                                  >
                                    {followUp.status}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-700">
                                  {followUp.description}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {followUp.initialWoundPhotoUrl
                                    ? 'Updated wound photo attached'
                                    : 'No photo attached'}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Case Actions */}
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => openFollowUpModal(group)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700"
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            Request Follow-Up for This Wound
                          </button>

                          <button
                            type="button"
                            onClick={() => handleViewCaseChart(group.rootId)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-primary-500 hover:text-primary-700"
                          >
                            <LineChartIcon className="h-3.5 w-3.5 text-primary-600" />
                            View Healing Chart
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Personal Billing & Invoices Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Your Care Invoices
                </h3>
                <p className="text-xs text-slate-500">
                  Itemized visit charges, nursing consumables, and payment settlement status
                </p>
              </div>
            </div>
          </div>

          {invoices.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
              <Receipt className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                No invoices issued yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Invoices are generated automatically once a clinical visit is completed.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {invoices.map((invoice) => {
                const consumablesSum =
                  invoice.consumablesTotal !== undefined
                    ? Number(invoice.consumablesTotal)
                    : (invoice.consumablesUsed || []).reduce(
                        (sum, item) => sum + Number(item.subtotal || 0),
                        0
                      );
                const baseCharge =
                  invoice.baseServiceCharge !== undefined
                    ? Number(invoice.baseServiceCharge)
                    : Number(invoice.clinicServiceFee || 0);
                const totalServiceFee = Number(invoice.clinicServiceFee || 0);
                const routeCharge = Number(invoice.nurseRouteCharge || 0);

                return (
                  <article
                    key={invoice._id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-bold text-slate-900">
                          {invoice.invoiceNumber}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(invoice.createdAt).toLocaleString()}
                        </p>
                      </div>
                      {invoice.isPaidLock ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                          <Lock className="h-3 w-3" />
                          Paid
                        </span>
                      ) : invoice.paymentStatus === 'Slip Uploaded' ||
                        invoice.paymentSlipUrl ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-800">
                          <FileCheck2 className="h-3 w-3" />
                          Slip Under Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          <Clock className="h-3 w-3" />
                          Unpaid
                        </span>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600 space-y-1">
                      <div className="flex justify-between">
                        <span>Base Service Charge</span>
                        <span>LKR {baseCharge.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          Consumables Total ({invoice.consumablesUsed?.length || 0})
                        </span>
                        <span>LKR {consumablesSum.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between font-medium text-slate-800">
                        <span>Total Service Fee</span>
                        <span>LKR {totalServiceFee.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Route Charge</span>
                        <span>LKR {routeCharge.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-100 pt-1.5 font-bold text-slate-900">
                        <span>Total Amount</span>
                        <span>LKR {Number(invoice.totalAmount).toLocaleString()}</span>
                      </div>
                    </div>

                    {!invoice.isPaidLock && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {invoice.paymentSlipUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewSlipInvoice(invoice)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Uploaded Slip
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            Settle via clinic bank transfer
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setPayInvoiceTarget(invoice)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700"
                        >
                          <Landmark className="h-3.5 w-3.5" />
                          {invoice.paymentSlipUrl
                            ? 'Update Bank Transfer Slip'
                            : 'Pay via Bank Transfer'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* New Separate Wound OR Streamlined Follow-Up Modal */}
      {triageModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="patient-new-triage-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2
                  id="patient-new-triage-title"
                  className="text-base font-bold text-slate-900"
                >
                  {triageModalMode === 'followup'
                    ? `Follow-Up Request: ${followUpParentCase?.woundLabel}`
                    : 'Report New Separate Wound'}
                </h2>
                <p className="text-xs text-slate-500">
                  {triageModalMode === 'followup'
                    ? 'Linked directly to your existing wound case thread for continuity of care'
                    : 'Create an independent wound case with its own progress tracker'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTriageModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitPatientTriage}
              className="flex-1 overflow-y-auto p-6 space-y-4"
            >
              {triageFormError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-emergency-200 bg-emergency-50 p-3 text-xs text-emergency-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{triageFormError}</span>
                </div>
              )}

              {triageModalMode === 'new' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Wound Location / Title <span className="text-emergency-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={triageForm.woundLabel}
                      onChange={(e) =>
                        setTriageForm((prev) => ({
                          ...prev,
                          woundLabel: e.target.value,
                        }))
                      }
                      placeholder="e.g., Right Leg Ulcer or Left Arm Wound"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Patient Name <span className="text-emergency-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={triageForm.patientName}
                        onChange={(e) =>
                          setTriageForm((prev) => ({
                            ...prev,
                            patientName: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mobile Number <span className="text-emergency-600">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="tel"
                          maxLength={10}
                          required
                          value={triageForm.mobileNumber}
                          onChange={(e) =>
                            setTriageForm((prev) => ({
                              ...prev,
                              mobileNumber: e.target.value,
                            }))
                          }
                          placeholder="0771234567"
                          className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Home / Visit Address <span className="text-emergency-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={triageForm.homeAddress}
                      onChange={(e) =>
                        setTriageForm((prev) => ({
                          ...prev,
                          homeAddress: e.target.value,
                        }))
                      }
                      placeholder="No. 42, Galle Road, Dehiwala"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-xs text-primary-900">
                  <p className="font-bold">
                    Linked Wound Case: {followUpParentCase?.woundLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-primary-800">
                    Case ID: <span className="font-mono">{followUpParentCase?.rootId}</span>
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {triageModalMode === 'followup'
                    ? 'Current Update Notes / Symptoms'
                    : 'Wound Condition / Visit Reason'}{' '}
                  <span className="text-emergency-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={triageForm.description}
                  onChange={(e) =>
                    setTriageForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder={
                    triageModalMode === 'followup'
                      ? 'Describe healing changes, pain, dressing status, or when you need a follow-up visit...'
                      : 'Describe symptoms, dressing changes needed, or preferred visit time...'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                />
              </div>

              {/* Optional Photo Upload + View Photo Button */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Wound Photograph{' '}
                  <span className="font-normal text-slate-500">(Optional)</span>
                </label>

                {!triagePreviewUrl ? (
                  <button
                    type="button"
                    onClick={() => triageFileRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:bg-primary-50/40"
                  >
                    <UploadCloud className="h-4 w-4 text-primary-600" />
                    Attach Wound Photo (.JPG / .PNG, max 5MB)
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 truncate max-w-[200px]">
                      <FileImage className="h-4 w-4 text-primary-600 shrink-0" />
                      <span className="truncate">{triagePhoto?.name}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTriagePhotoPreviewModal(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 font-semibold text-primary-700 hover:bg-primary-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View Photo
                      </button>
                      <button
                        type="button"
                        onClick={clearTriagePhoto}
                        className="inline-flex items-center gap-1 rounded-lg border border-emergency-200 bg-white px-2.5 py-1 font-semibold text-emergency-600 hover:bg-emergency-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                )}

                <input
                  ref={triageFileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  onChange={(e) => handleTriagePhotoSelect(e.target.files?.[0])}
                  className="hidden"
                />
              </div>

              {/* Clinical Triage Disclaimer Notice */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-800">
                  Clinical Triage Disclaimer:
                </span>{' '}
                This online triage portal is intended for non-life-threatening wound care and
                home nursing requests. If you are experiencing severe bleeding, chest pain,
                difficulty breathing, or a life-threatening medical emergency, please call 1990
                Suwa Seriya or visit the nearest hospital emergency unit immediately.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTriageModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTriage}
                  className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  {submittingTriage
                    ? 'Submitting...'
                    : triageModalMode === 'followup'
                      ? 'Submit Follow-Up Request'
                      : 'Submit New Wound Case'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patient Photo Preview Modal */}
      {triagePhotoPreviewModal && triagePreviewUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setTriagePhotoPreviewModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <span className="text-sm font-bold text-slate-900">
                Attached Wound Photo Preview
              </span>
              <button
                type="button"
                onClick={() => setTriagePhotoPreviewModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-950 p-4 flex justify-center">
              <img
                src={triagePreviewUrl}
                alt="Patient attached wound preview"
                className="max-h-[60vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
      {/* Bank Transfer Payment Modal */}
      <BankTransferModal
        isOpen={Boolean(payInvoiceTarget)}
        onClose={() => setPayInvoiceTarget(null)}
        bankSettings={bankSettings}
        invoice={payInvoiceTarget}
        onSuccess={async (data) => {
          setPortalFeedback(
            data?.message || 'Bank transfer slip uploaded and awaiting verification.'
          );
          await fetchPatientPortalData();
        }}
      />

      {/* Uploaded Payment Slip Preview Modal */}
      <DocumentPreviewModal
        isOpen={Boolean(previewSlipInvoice)}
        onClose={() => setPreviewSlipInvoice(null)}
        title={
          previewSlipInvoice
            ? `Uploaded Payment Slip — ${previewSlipInvoice.invoiceNumber}`
            : 'Uploaded Payment Slip'
        }
        subtitle={
          previewSlipInvoice?.transferReference
            ? `Transfer Reference: ${previewSlipInvoice.transferReference}`
            : ''
        }
        fileUrl={previewSlipInvoice?.paymentSlipUrl}
      />
    </div>
  );
}
