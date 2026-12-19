import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileImage,
  MapPin,
  Phone,
  RefreshCw,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import axiosClient, { API_ORIGIN } from '../api/axiosClient';
import AdminLayout from '../layouts/AdminLayout';
import BookingNurseGrid from '../components/BookingNurseGrid';
import InventoryManagement from '../components/InventoryManagement';
import BillingPosPanel from '../components/BillingPosPanel';
import NurseInviteCodesPanel from '../components/NurseInviteCodesPanel';

const FILTER_OPTIONS = ['All', 'Pending', 'Overdue', 'Approved', 'Rejected'];

const formatElapsedTime = (createdAt) => {
  if (!createdAt) return '';
  const diffMinutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000)
  );
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
};

const isSameLocalDay = (dateInput) => {
  if (!dateInput) return false;
  const target = new Date(dateInput);
  const now = new Date();
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate()
  );
};

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('Triage Queue');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [errorMessage, setErrorMessage] = useState('');
  const [actionFeedback, setActionFeedback] = useState(null);
  const [processingTicketId, setProcessingTicketId] = useState(null);
  const [previewTicket, setPreviewTicket] = useState(null);

  const fetchTriageTickets = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage('');

    try {
      const response = await axiosClient.get('/triage');
      setTickets(response.data?.data?.tickets || []);
    } catch (error) {
      const message =
        error.response?.data?.message ||
        'Failed to load triage queue. Verify backend and MongoDB connectivity.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTriageTickets();
  }, [fetchTriageTickets]);

  const kpiStats = useMemo(() => {
    const pending = tickets.filter((t) => t.status === 'Pending').length;
    const overdue = tickets.filter((t) => Boolean(t.isOverdue)).length;
    const approvedToday = tickets.filter(
      (t) => t.status === 'Approved' && isSameLocalDay(t.updatedAt || t.createdAt)
    ).length;

    return { pending, overdue, approvedToday };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    if (statusFilter === 'All') return tickets;
    if (statusFilter === 'Overdue') return tickets.filter((t) => Boolean(t.isOverdue));
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  const handleApproveTicket = async (ticketId) => {
    setProcessingTicketId(ticketId);
    setErrorMessage('');
    setActionFeedback(null);

    try {
      const response = await axiosClient.patch(`/triage/${ticketId}/approve`);
      const {
        ticket: updatedTicket,
        patient,
        suggestedNurse,
        accountCreated,
      } = response.data.data;

      setTickets((prev) =>
        prev.map((item) => (item._id === ticketId ? updatedTicket : item))
      );

      const nurseHint = suggestedNurse
        ? ` Suggested continuity nurse: ${suggestedNurse.name} (${
            suggestedNurse.registrationNumber || 'RN'
          }) pre-selected in Booking & Nurse Grid.`
        : ' Added to Booking & Nurse Grid for tomorrow at 09:00 AM.';

      setActionFeedback({
        type: 'success',
        title: accountCreated
          ? 'Ticket Approved, Patient Profile & Appointment Created'
          : 'Ticket Approved & Unassigned Appointment Queued',
        detail: accountCreated
          ? `Patient profile provisioned for ${patient?.name || 'patient'}. They can create their portal login via Create Account using their registered mobile number.${nurseHint}`
          : `Linked to existing patient account (${patient?.name || 'patient'}).${nurseHint}`,
      });
    } catch (error) {
      const message =
        error.response?.data?.message || 'Unable to approve triage ticket.';
      setErrorMessage(message);
    } finally {
      setProcessingTicketId(null);
    }
  };

  const handleRejectTicket = async (ticketId) => {
    setProcessingTicketId(ticketId);
    setErrorMessage('');
    setActionFeedback(null);

    try {
      const response = await axiosClient.patch(`/triage/${ticketId}/reject`);
      const updatedTicket = response.data.data.ticket;

      setTickets((prev) =>
        prev.map((item) => (item._id === ticketId ? updatedTicket : item))
      );

      setActionFeedback({
        type: 'info',
        title: 'Triage Ticket Rejected',
        detail: `Ticket ${ticketId} has been marked as Rejected.`,
      });
    } catch (error) {
      const message =
        error.response?.data?.message || 'Unable to reject triage ticket.';
      setErrorMessage(message);
    } finally {
      setProcessingTicketId(null);
    }
  };

  const getPhotoUrl = (relativePath) => {
    if (!relativePath) return '';
    if (relativePath.startsWith('http')) return relativePath;
    return `${API_ORIGIN}${relativePath}`;
  };

  const renderStatusBadge = (status) => {
    if (status === 'Approved') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2.5 py-1 text-xs font-semibold text-primary-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Approved
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
          <XCircle className="h-3.5 w-3.5" />
          Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
        <Clock className="h-3.5 w-3.5" />
        Pending
      </span>
    );
  };

  return (
    <AdminLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      pendingCount={kpiStats.pending}
      overdueCount={kpiStats.overdue}
    >
      {activeTab === 'Booking & Nurse Grid' ? (
        <BookingNurseGrid />
      ) : activeTab === 'Inventory' ? (
        <InventoryManagement />
      ) : activeTab === 'Billing & POS' ? (
        <BillingPosPanel />
      ) : activeTab === 'Nurse Codes' ? (
        <NurseInviteCodesPanel />
      ) : (
        <div className="space-y-6">
          {/* Summary KPI Cards */}
          <section className="grid gap-5 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Pending Tickets
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Clock className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{kpiStats.pending}</p>
              <p className="mt-1 text-xs text-slate-500">Awaiting clinical triage decision</p>
            </div>

            <div
              className={`rounded-2xl border p-6 shadow-sm ${
                kpiStats.overdue > 0
                  ? 'border-emergency-300 bg-emergency-50/70'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <p
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    kpiStats.overdue > 0 ? 'text-emergency-700' : 'text-slate-500'
                  }`}
                >
                  Overdue (&gt;15m) Alerts
                </p>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    kpiStats.overdue > 0
                      ? 'bg-emergency-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </span>
              </div>
              <p
                className={`mt-3 text-3xl font-bold ${
                  kpiStats.overdue > 0 ? 'text-emergency-700' : 'text-slate-900'
                }`}
              >
                {kpiStats.overdue}
              </p>
              <p
                className={`mt-1 text-xs ${
                  kpiStats.overdue > 0 ? 'text-emergency-700 font-medium' : 'text-slate-500'
                }`}
              >
                {kpiStats.overdue > 0
                  ? 'Requires immediate administrator review (15-minute response target exceeded)'
                  : 'All pending tickets are within the 15-min SLA'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Approved Today
                </p>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <UserCheck className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {kpiStats.approvedToday}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Onboarded to active Patient accounts today
              </p>
            </div>
          </section>

          {/* Action Feedback & Error Alerts */}
          {actionFeedback && (
            <div
              role="status"
              className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
                actionFeedback.type === 'success'
                  ? 'border-primary-200 bg-primary-50 text-primary-900'
                  : 'border-slate-200 bg-slate-100 text-slate-800'
              }`}
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-primary-700 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">{actionFeedback.title}</p>
                  <p className="mt-0.5 text-xs">{actionFeedback.detail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActionFeedback(null)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-emergency-200 bg-emergency-50 p-4 text-sm text-emergency-700"
            >
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Queue Controls & Filter Bar */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex flex-wrap items-center gap-2">
                {FILTER_OPTIONS.map((option) => {
                  const active = statusFilter === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setStatusFilter(option)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-primary-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => fetchTriageTickets({ silent: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-primary-500 hover:text-primary-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh Queue
              </button>
            </div>

            {/* Ticket Table */}
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="h-9 w-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
                <p className="mt-3 text-sm text-slate-600">Loading triage queue...</p>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="py-16 text-center px-4">
                <FileImage className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  No triage tickets match the selected filter
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Public requests submitted at /triage will appear here in real time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3.5">Patient Details</th>
                      <th className="px-6 py-3.5">Condition / Symptoms</th>
                      <th className="px-6 py-3.5">Wound Photo</th>
                      <th className="px-6 py-3.5">Submitted &amp; SLA</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredTickets.map((ticket) => {
                      const isProcessing = processingTicketId === ticket._id;
                      const photoUrl = getPhotoUrl(ticket.initialWoundPhotoUrl);

                      return (
                        <tr
                          key={ticket._id}
                          className={
                            ticket.isOverdue
                              ? 'bg-emergency-50/40 hover:bg-emergency-50/70'
                              : 'hover:bg-slate-50/80'
                          }
                        >
                          {/* Patient Info */}
                          <td className="px-6 py-4 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-slate-900">
                                {ticket.patientName}
                              </p>
                              {ticket.isFollowUp && (
                                <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-bold text-primary-800">
                                  Follow-Up
                                </span>
                              )}
                            </div>
                            {ticket.woundLabel && (
                              <p className="mt-0.5 text-xs font-medium text-primary-700">
                                Case: {ticket.woundLabel}
                              </p>
                            )}
                            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600">
                              <Phone className="h-3.5 w-3.5 text-primary-600" />
                              {ticket.mobileNumber}
                            </p>
                            <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500 max-w-xs">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                              <span>{ticket.homeAddress}</span>
                            </p>
                          </td>

                          {/* Description */}
                          <td className="px-6 py-4 align-top max-w-sm">
                            <p className="text-xs leading-relaxed text-slate-700 line-clamp-3">
                              {ticket.description}
                            </p>
                          </td>

                          {/* Wound Photo Preview Button */}
                          <td className="px-6 py-4 align-top">
                            {photoUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewTicket(ticket)}
                                className="group relative inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pr-3 text-xs font-semibold text-slate-700 transition hover:border-primary-500 hover:text-primary-700"
                              >
                                <img
                                  src={photoUrl}
                                  alt={`Wound photo for ${ticket.patientName}`}
                                  className="h-12 w-12 rounded-lg object-cover bg-slate-100"
                                />
                                <span className="inline-flex items-center gap-1">
                                  <Eye className="h-3.5 w-3.5" />
                                  Inspect
                                </span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-500">
                                No photo attached
                              </span>
                            )}
                          </td>

                          {/* Timestamp & SLA Alert */}
                          <td className="px-6 py-4 align-top whitespace-nowrap">
                            <p className="text-xs font-medium text-slate-800">
                              {new Date(ticket.createdAt).toLocaleString()}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {formatElapsedTime(ticket.createdAt)}
                            </p>
                            {ticket.isOverdue && (
                              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emergency-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                                <AlertTriangle className="h-3 w-3" />
                                OVERDUE &gt;15m
                              </span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="px-6 py-4 align-top">
                            {renderStatusBadge(ticket.status)}
                            {ticket.status === 'Approved' && ticket.convertedPatientId?.email && (
                              <p className="mt-1.5 text-[11px] font-mono text-primary-700">
                                {ticket.convertedPatientId.email}
                              </p>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="px-6 py-4 align-top text-right whitespace-nowrap">
                            {ticket.status === 'Pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() => handleApproveTicket(ticket._id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <UserCheck className="h-3.5 w-3.5" />
                                  {isProcessing
                                    ? 'Processing...'
                                    : 'Approve & Create Patient'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() => handleRejectTicket(ticket._id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emergency-200 bg-white px-3 py-1.5 text-xs font-semibold text-emergency-600 transition hover:bg-emergency-50 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Completed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Wound Photo Preview Modal */}
      {previewTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wound-preview-title"
          onClick={() => setPreviewTicket(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 id="wound-preview-title" className="text-base font-bold text-slate-900">
                  Wound Assessment Photo — {previewTicket.patientName}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewTicket.mobileNumber} • Submitted{' '}
                  {new Date(previewTicket.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTicket(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close photo preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-slate-950 flex items-center justify-center p-4">
              <img
                src={getPhotoUrl(previewTicket.initialWoundPhotoUrl)}
                alt={`Clinical wound view for ${previewTicket.patientName}`}
                className="max-h-[65vh] w-auto rounded-lg object-contain"
              />
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Clinical Notes: </span>
              {previewTicket.description}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
