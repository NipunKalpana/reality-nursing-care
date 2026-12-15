import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  RefreshCw,
  Send,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';

const APPOINTMENT_FILTERS = [
  'All',
  'Unassigned',
  'Scheduled',
  'Active',
  'Completed',
  'Cancelled',
];

const STATUS_STYLES = {
  Unassigned: 'bg-amber-100 text-amber-800 border-amber-200',
  Scheduled: 'bg-primary-100 text-primary-800 border-primary-200',
  Active: 'bg-sky-100 text-sky-800 border-sky-200',
  Completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-slate-200 text-slate-700 border-slate-300',
};

/**
 * Formats a Date or ISO timestamp into an HTML `datetime-local` input string (`YYYY-MM-DDTHH:mm`).
 *
 * @param {string|Date} dateInput - Date value to format.
 * @returns {string} Local datetime input string.
 */
const toDateTimeLocalValue = (dateInput) => {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
};

const getDefaultTomorrowSlotValue = () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return toDateTimeLocalValue(tomorrow);
};

export default function BookingNurseGrid() {
  const [appointments, setAppointments] = useState([]);
  const [nurses, setNurses] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [statusFilter, setStatusFilter] = useState('All');
  const [draftAssignments, setDraftAssignments] = useState({});
  const [submittingId, setSubmittingId] = useState(null);

  const [conflictAlert, setConflictAlert] = useState('');
  const [errorAlert, setErrorAlert] = useState('');
  const [successAlert, setSuccessAlert] = useState('');

  // "+ New Direct Appointment" modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    patientId: '',
    appointmentDateTime: getDefaultTomorrowSlotValue(),
    visitType: 'Home Visit',
    routeRegion: '',
    assignedNurseId: '',
    notes: '',
  });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const syncDraftsFromAppointments = (list) => {
    const nextDrafts = {};
    list.forEach((appt) => {
      nextDrafts[appt._id] = {
        assignedNurseId:
          appt.assignedNurseId?._id || appt.suggestedNurseId?._id || '',
        appointmentDateTime: toDateTimeLocalValue(appt.appointmentDateTime),
      };
    });
    setDraftAssignments(nextDrafts);
  };

  const fetchBookingData = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorAlert('');

    try {
      const [apptRes, nurseRes, patientRes] = await Promise.all([
        axiosClient.get('/appointments'),
        axiosClient.get('/appointments/nurses'),
        axiosClient.get('/appointments/patients'),
      ]);

      const fetchedAppointments = apptRes.data?.data?.appointments || [];
      setAppointments(fetchedAppointments);
      syncDraftsFromAppointments(fetchedAppointments);
      setNurses(nurseRes.data?.data?.nurses || []);
      setPatients(patientRes.data?.data?.patients || []);
    } catch (error) {
      setErrorAlert(
        error.response?.data?.message ||
          'Failed to load booking and nurse workload data.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchBookingData();
  }, [fetchBookingData]);

  const kpiStats = useMemo(() => {
    const unassigned = appointments.filter((a) => a.status === 'Unassigned').length;
    const scheduledActive = appointments.filter((a) =>
      ['Scheduled', 'Active'].includes(a.status)
    ).length;
    const activeNurses = nurses.length;
    return { unassigned, scheduledActive, activeNurses };
  }, [appointments, nurses]);

  const filteredAppointments = useMemo(() => {
    if (statusFilter === 'All') return appointments;
    return appointments.filter((a) => a.status === statusFilter);
  }, [appointments, statusFilter]);

  const updateDraftField = (appointmentId, field, value) => {
    setDraftAssignments((prev) => ({
      ...prev,
      [appointmentId]: {
        ...(prev[appointmentId] || {}),
        [field]: value,
      },
    }));
  };

  const handleAssignAndDispatch = async (appointment) => {
    const draft = draftAssignments[appointment._id] || {};
    const assignedNurseId = draft.assignedNurseId;
    const appointmentDateTime = draft.appointmentDateTime;

    setConflictAlert('');
    setErrorAlert('');
    setSuccessAlert('');

    if (!assignedNurseId) {
      setErrorAlert('Please select an active nurse before dispatching.');
      return;
    }

    if (!appointmentDateTime) {
      setErrorAlert('Please select a valid date and time slot.');
      return;
    }

    setSubmittingId(appointment._id);
    try {
      const response = await axiosClient.patch(
        `/appointments/${appointment._id}/assign`,
        {
          assignedNurseId,
          appointmentDateTime: new Date(appointmentDateTime).toISOString(),
        }
      );

      const updated = response.data?.data?.appointment;
      setSuccessAlert(
        response.data?.message || 'Nurse assigned and visit scheduled successfully.'
      );
      if (updated) {
        await fetchBookingData({ silent: true });
      }
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.message || 'Failed to assign nurse to appointment.';
      if (status === 409) {
        setConflictAlert(message);
      } else {
        setErrorAlert(message);
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const handleStatusChange = async (appointmentId, nextStatus) => {
    setConflictAlert('');
    setErrorAlert('');
    setSuccessAlert('');
    setSubmittingId(appointmentId);

    try {
      const response = await axiosClient.patch(`/appointments/${appointmentId}/status`, {
        status: nextStatus,
      });
      setSuccessAlert(
        response.data?.message || `Appointment marked as ${nextStatus}.`
      );
      await fetchBookingData({ silent: true });
    } catch (error) {
      setErrorAlert(
        error.response?.data?.message || 'Unable to update appointment status.'
      );
    } finally {
      setSubmittingId(null);
    }
  };

  const handleCreateAppointment = async (event) => {
    event.preventDefault();
    setCreateError('');
    setConflictAlert('');
    setSuccessAlert('');

    if (!createForm.patientId || !createForm.appointmentDateTime) {
      setCreateError('Please select a patient and appointment date/time.');
      return;
    }

    setCreating(true);
    try {
      const payload = {
        patientId: createForm.patientId,
        appointmentDateTime: new Date(createForm.appointmentDateTime).toISOString(),
        visitType: createForm.visitType,
        routeRegion: createForm.routeRegion.trim(),
        notes: createForm.notes.trim(),
      };
      if (createForm.assignedNurseId) {
        payload.assignedNurseId = createForm.assignedNurseId;
      }

      const response = await axiosClient.post('/appointments', payload);
      setSuccessAlert(
        response.data?.message || 'Direct appointment created successfully.'
      );
      setCreateModalOpen(false);
      setCreateForm({
        patientId: '',
        appointmentDateTime: getDefaultTomorrowSlotValue(),
        visitType: 'Home Visit',
        routeRegion: '',
        assignedNurseId: '',
        notes: '',
      });
      await fetchBookingData({ silent: true });
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.message || 'Unable to create appointment.';
      if (status === 409) {
        setConflictAlert(message);
      }
      setCreateError(message);
    } finally {
      setCreating(false);
    }
  };

  const getPatientPhoneDisplay = (appt) => {
    if (appt.triageTicketId?.mobileNumber) return appt.triageTicketId.mobileNumber;
    const email = appt.patientId?.email || '';
    const match = email.match(/^(\d{10})@patient\.realitycare\.lk$/);
    return match ? match[1] : email || 'N/A';
  };

  const getPatientAddressDisplay = (appt) =>
    appt.triageTicketId?.homeAddress ||
    appt.routeRegion ||
    appt.patientId?.currentRegion ||
    'Address pending';

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <section className="grid gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Unassigned Visits
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{kpiStats.unassigned}</p>
          <p className="mt-1 text-xs text-slate-500">
            Awaiting nurse assignment &amp; slot dispatch
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Scheduled Active Routes
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <Calendar className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {kpiStats.scheduledActive}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Confirmed Scheduled &amp; Active clinical visits
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Nurses On-Duty
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <Stethoscope className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {kpiStats.activeNurses}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            SLNC registered nurses eligible for dispatch
          </p>
        </div>
      </section>

      {/* Prominent 409 Conflict Banner (Crimson Red #DC2626) */}
      {conflictAlert && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 rounded-xl border-2 border-emergency-600 bg-emergency-600 p-4 text-white shadow-md"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-white" />
            <div>
              <p className="text-sm font-bold uppercase tracking-wide">
                409 Conflict — Double-Booking Blocked
              </p>
              <p className="mt-0.5 text-sm text-emergency-50">{conflictAlert}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConflictAlert('')}
            className="rounded-lg p-1 text-emergency-100 hover:bg-emergency-700 hover:text-white"
            aria-label="Dismiss conflict alert"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Standard Error & Success Feedback */}
      {errorAlert && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-emergency-200 bg-emergency-50 p-4 text-sm text-emergency-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{errorAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorAlert('')}
            className="text-emergency-600 hover:text-emergency-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {successAlert && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm text-primary-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-primary-700 mt-0.5" />
            <span className="font-medium">{successAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessAlert('')}
            className="text-primary-700 hover:text-primary-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main 12-Col Grid: Booking Assignment Grid + Active Nurses Workload Panel */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left/Main Booking & Nurse Assignment Grid */}
        <section className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {APPOINTMENT_FILTERS.map((filterName) => {
                const active = statusFilter === filterName;
                return (
                  <button
                    key={filterName}
                    type="button"
                    onClick={() => setStatusFilter(filterName)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-primary-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {filterName}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchBookingData({ silent: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>

              <button
                type="button"
                onClick={() => {
                  setCreateError('');
                  setCreateModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                + New Direct Appointment
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="h-9 w-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
              <p className="mt-3 text-sm text-slate-600">Loading appointment schedule...</p>
            </div>
          ) : filteredAppointments.length === 0 ? (
            <div className="py-16 text-center px-6">
              <Calendar className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No appointments found for this filter
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Approve a triage ticket or create a direct appointment to schedule a nurse.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredAppointments.map((appt) => {
                const draft = draftAssignments[appt._id] || {
                  assignedNurseId:
                    appt.assignedNurseId?._id || appt.suggestedNurseId?._id || '',
                  appointmentDateTime: toDateTimeLocalValue(appt.appointmentDateTime),
                };
                const isBusy = submittingId === appt._id;
                const isLocked = ['Cancelled', 'Completed'].includes(appt.status);
                const resolvedWoundLabel =
                  appt.woundLabel ||
                  appt.rootCaseId?.woundLabel ||
                  appt.triageTicketId?.woundLabel;
                const isFollowUpAppt = Boolean(appt.triageTicketId?.isFollowUp);

                return (
                  <article key={appt._id} className="p-5 sm:p-6 hover:bg-slate-50/70">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      {/* Patient & Address Info */}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {appt.patientId?.name || 'Patient'}
                          </h3>
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              STATUS_STYLES[appt.status] || STATUS_STYLES.Unassigned
                            }`}
                          >
                            {appt.status}
                          </span>
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                            {appt.visitType}
                          </span>
                          {isFollowUpAppt && (
                            <span className="inline-flex items-center rounded-full bg-primary-100 px-2.5 py-0.5 text-[11px] font-bold text-primary-800">
                              Follow-Up
                            </span>
                          )}
                        </div>

                        {resolvedWoundLabel && (
                          <p className="text-xs font-semibold text-primary-700">
                            Wound Case: {resolvedWoundLabel}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-primary-600" />
                            {getPatientPhoneDisplay(appt)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {getPatientAddressDisplay(appt)}
                          </span>
                        </div>

                        {appt.notes && (
                          <p className="text-xs text-slate-500 line-clamp-2 pt-0.5">
                            Notes: {appt.notes}
                          </p>
                        )}

                        {appt.assignedNurseId && (
                          <p className="text-xs font-medium text-primary-700 pt-0.5">
                            Assigned Nurse: {appt.assignedNurseId.name} (
                            {appt.assignedNurseId.registrationNumber || 'RN'})
                          </p>
                        )}
                      </div>

                      {/* Quick Lifecycle Transitions for Scheduled / Active */}
                      {!isLocked && appt.status !== 'Unassigned' && (
                        <div className="flex items-center gap-1.5">
                          {appt.status === 'Scheduled' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(appt._id, 'Active')}
                              className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                            >
                              Mark Active
                            </button>
                          )}
                          {['Scheduled', 'Active'].includes(appt.status) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(appt._id, 'Completed')}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(appt._id, 'Cancelled')}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-emergency-200 hover:bg-emergency-50 hover:text-emergency-600 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Date/Time Picker + Nurse Dropdown + Assign & Dispatch */}
                    {!isLocked && (
                      <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-12 sm:items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                            Slot Date &amp; Time
                          </label>
                          <input
                            type="datetime-local"
                            value={draft.appointmentDateTime || ''}
                            onChange={(e) =>
                              updateDraftField(
                                appt._id,
                                'appointmentDateTime',
                                e.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                            Assign Registered Nurse
                          </label>
                          <select
                            value={draft.assignedNurseId || ''}
                            onChange={(e) =>
                              updateDraftField(
                                appt._id,
                                'assignedNurseId',
                                e.target.value
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                          >
                            <option value="">-- Select Nurse --</option>
                            {nurses.map((nurse) => (
                              <option key={nurse._id} value={nurse._id}>
                                {nurse.name} ({nurse.registrationNumber || 'RN'} •{' '}
                                {nurse.currentRegion || 'General'})
                              </option>
                            ))}
                          </select>
                          {appt.status === 'Unassigned' && appt.suggestedNurseId && (
                            <p className="mt-1 text-[11px] font-medium text-primary-700">
                              Pre-selected previous case nurse: {appt.suggestedNurseId.name}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-3">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAssignAndDispatch(appt)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <Send className="h-3.5 w-3.5" />
                            {isBusy ? 'Dispatching...' : 'Assign & Dispatch'}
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

        {/* Right Side Panel: Active Nurses Workload */}
        <aside className="xl:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Active Nurses Workload
                  </h2>
                  <p className="text-xs text-slate-500">
                    +/- 60 min conflict guard active
                  </p>
                </div>
              </div>
            </div>

            {nurses.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No active nurses found. Seed initial accounts via POST /api/auth/seed.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {nurses.map((nurse) => (
                  <li
                    key={nurse._id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {nurse.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-primary-700">
                          <BadgeCheck className="h-3.5 w-3.5" />
                          {nurse.registrationNumber || 'SLNC-RN'}
                        </span>
                        <span>• {nurse.currentRegion || 'Unassigned Region'}</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-center rounded-lg border border-slate-200 bg-white px-3 py-1.5">
                      <p className="text-base font-bold text-primary-700 leading-none">
                        {nurse.assignedCount ?? 0}
                      </p>
                      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Visits
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* + New Direct Appointment Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-appointment-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2
                  id="create-appointment-title"
                  className="text-base font-bold text-slate-900"
                >
                  New Direct Appointment
                </h2>
                <p className="text-xs text-slate-500">
                  Schedule a home visit or in-center slot for an existing patient
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="p-6 space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-emergency-200 bg-emergency-50 p-3 text-xs font-medium text-emergency-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="directPatientId"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Existing Patient <span className="text-emergency-600">*</span>
                </label>
                <select
                  id="directPatientId"
                  required
                  value={createForm.patientId}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, patientId: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                >
                  <option value="">-- Select Registered Patient --</option>
                  {patients.map((patient) => (
                    <option key={patient._id} value={patient._id}>
                      {patient.name} ({patient.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="directDateTime"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Date &amp; Time <span className="text-emergency-600">*</span>
                  </label>
                  <input
                    id="directDateTime"
                    type="datetime-local"
                    required
                    value={createForm.appointmentDateTime}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        appointmentDateTime: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="directVisitType"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Visit Type
                  </label>
                  <select
                    id="directVisitType"
                    value={createForm.visitType}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, visitType: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  >
                    <option value="Home Visit">Home Visit</option>
                    <option value="In-Center">In-Center</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="directRegion"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Route Region
                  </label>
                  <input
                    id="directRegion"
                    type="text"
                    placeholder="e.g., Colombo 07"
                    value={createForm.routeRegion}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, routeRegion: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="directNurseId"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Assign Nurse (Optional)
                  </label>
                  <select
                    id="directNurseId"
                    value={createForm.assignedNurseId}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        assignedNurseId: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                  >
                    <option value="">Leave Unassigned</option>
                    {nurses.map((nurse) => (
                      <option key={nurse._id} value={nurse._id}>
                        {nurse.name} ({nurse.registrationNumber || 'RN'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="directNotes"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Clinical Notes
                </label>
                <textarea
                  id="directNotes"
                  rows={2}
                  placeholder="Optional dressing protocol or patient access instructions..."
                  value={createForm.notes}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create Appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
