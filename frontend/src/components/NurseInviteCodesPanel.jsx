import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileCheck2,
  KeyRound,
  MailCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import DocumentPreviewModal from './DocumentPreviewModal';

const CODE_BADGE_STYLES = {
  Active: 'bg-primary-100 text-primary-800',
  Used: 'bg-slate-200 text-slate-700',
  Revoked: 'bg-emergency-100 text-emergency-700',
};

const APPLICATION_BADGE_STYLES = {
  Pending: 'bg-amber-100 text-amber-800',
  Approved: 'bg-primary-100 text-primary-800',
  Rejected: 'bg-emergency-100 text-emergency-700',
};

const getApplicationCertificates = (app) => {
  if (Array.isArray(app?.certificateUrls) && app.certificateUrls.length > 0) {
    return app.certificateUrls.filter(Boolean);
  }
  return app?.certificateUrl ? [app.certificateUrl] : [];
};

export default function NurseInviteCodesPanel() {
  const [inviteCodes, setInviteCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assignedNote, setAssignedNote] = useState('');
  const [generating, setGenerating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [latestGenerated, setLatestGenerated] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  const [nurses, setNurses] = useState([]);
  const [nursesLoading, setNursesLoading] = useState(true);
  const [nursesRefreshing, setNursesRefreshing] = useState(false);
  const [togglingNurseId, setTogglingNurseId] = useState(null);
  const [nurseToDelete, setNurseToDelete] = useState(null);
  const [deletingNurseId, setDeletingNurseId] = useState(null);

  // Nurse Recruitment Applications state
  const [applications, setApplications] = useState([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [appsRefreshing, setAppsRefreshing] = useState(false);
  const [processingAppId, setProcessingAppId] = useState(null);
  const [previewState, setPreviewState] = useState(null);

  const fetchInviteCodes = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage('');

    try {
      const response = await axiosClient.get('/auth/nurse-codes');
      setInviteCodes(response.data?.data?.inviteCodes || []);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to load nurse registration codes.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchRegisteredNurses = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setNursesRefreshing(true);
    } else {
      setNursesLoading(true);
    }

    try {
      const response = await axiosClient.get('/auth/nurses');
      setNurses(response.data?.data?.nurses || []);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to load registered nursing officers.'
      );
    } finally {
      setNursesLoading(false);
      setNursesRefreshing(false);
    }
  }, []);

  const fetchNurseApplications = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setAppsRefreshing(true);
    } else {
      setAppsLoading(true);
    }

    try {
      const response = await axiosClient.get('/nurse-applications');
      setApplications(response.data?.data?.applications || []);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to load nurse recruitment applications.'
      );
    } finally {
      setAppsLoading(false);
      setAppsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchInviteCodes();
    fetchRegisteredNurses();
    fetchNurseApplications();
  }, [fetchInviteCodes, fetchRegisteredNurses, fetchNurseApplications]);

  const pendingAppCount = useMemo(
    () => applications.filter((a) => a.status === 'Pending').length,
    [applications]
  );

  const handleApproveApplication = async (application) => {
    setErrorMessage('');
    setFeedback('');
    setProcessingAppId(application._id);

    try {
      const response = await axiosClient.patch(
        `/nurse-applications/${application._id}/approve`
      );
      const generatedCode = response.data?.data?.inviteCode || null;
      if (generatedCode) {
        setLatestGenerated(generatedCode);
      }
      setFeedback(
        response.data?.message ||
          `${application.fullName} approved and onboarding invite code dispatched.`
      );
      await Promise.all([
        fetchNurseApplications({ silent: true }),
        fetchInviteCodes({ silent: true }),
      ]);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to approve nurse application.'
      );
    } finally {
      setProcessingAppId(null);
    }
  };

  const handleRejectApplication = async (application) => {
    setErrorMessage('');
    setFeedback('');
    setProcessingAppId(application._id);

    try {
      const response = await axiosClient.patch(
        `/nurse-applications/${application._id}/reject`
      );
      setFeedback(
        response.data?.message || `${application.fullName}'s application marked as Rejected.`
      );
      await fetchNurseApplications({ silent: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to reject nurse application.'
      );
    } finally {
      setProcessingAppId(null);
    }
  };

  const nurseStats = useMemo(() => {
    const active = nurses.filter((n) => n.isActive !== false).length;
    const suspended = nurses.filter((n) => n.isActive === false).length;
    return { total: nurses.length, active, suspended };
  }, [nurses]);

  const stats = useMemo(() => {
    const active = inviteCodes.filter((c) => c.status === 'Active').length;
    const used = inviteCodes.filter((c) => c.status === 'Used').length;
    const revoked = inviteCodes.filter((c) => c.status === 'Revoked').length;
    return { active, used, revoked };
  }, [inviteCodes]);

  const handleGenerateCode = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setFeedback('');
    setGenerating(true);

    try {
      const response = await axiosClient.post('/auth/nurse-codes', {
        assignedNote: assignedNote.trim(),
      });
      const created = response.data?.data?.inviteCode || null;
      setLatestGenerated(created);
      setAssignedNote('');
      setFeedback(
        response.data?.message || 'One-time Nurse Registration Code generated.'
      );
      await fetchInviteCodes({ silent: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to generate nurse invite code.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleRevokeCode = async (invite) => {
    setErrorMessage('');
    setFeedback('');
    setRevokingId(invite._id);

    try {
      const response = await axiosClient.patch(
        `/auth/nurse-codes/${invite._id}/revoke`
      );
      setFeedback(
        response.data?.message || `Code ${invite.code} has been revoked.`
      );
      if (latestGenerated?._id === invite._id) {
        setLatestGenerated(null);
      }
      await fetchInviteCodes({ silent: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to revoke invite code.'
      );
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopyCode = async (codeText, idKey) => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedId(idKey);
      setTimeout(() => {
        setCopiedId((prev) => (prev === idKey ? null : prev));
      }, 2000);
    } catch {
      setErrorMessage('Clipboard access denied. Copy the code manually.');
    }
  };

  const handleToggleNurseStatus = async (nurse) => {
    setErrorMessage('');
    setFeedback('');
    setTogglingNurseId(nurse._id);

    try {
      const response = await axiosClient.patch(
        `/auth/nurses/${nurse._id}/toggle-status`
      );
      setFeedback(
        response.data?.message ||
          `Updated account access for ${nurse.name}.`
      );
      await fetchRegisteredNurses({ silent: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to update nursing officer status.'
      );
    } finally {
      setTogglingNurseId(null);
    }
  };

  const handleConfirmDeleteNurse = async () => {
    if (!nurseToDelete) return;
    setErrorMessage('');
    setFeedback('');
    setDeletingNurseId(nurseToDelete._id);

    try {
      const response = await axiosClient.delete(`/auth/nurses/${nurseToDelete._id}`);
      const unassignedCount =
        response.data?.data?.unassignedAppointmentsCount || 0;
      const baseMsg =
        response.data?.message ||
        `${nurseToDelete.name}'s account has been deleted.`;
      setFeedback(
        unassignedCount > 0
          ? `${baseMsg} ${unassignedCount} open appointment(s) returned to the Unassigned queue.`
          : baseMsg
      );
      setNurseToDelete(null);
      await fetchRegisteredNurses({ silent: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to delete nursing officer account.'
      );
    } finally {
      setDeletingNurseId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <section className="grid gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active Unused Codes
          </p>
          <p className="mt-2 text-3xl font-bold text-primary-700">{stats.active}</p>
          <p className="mt-1 text-xs text-slate-500">
            Ready for single-use nurse onboarding
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Redeemed Codes
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{stats.used}</p>
          <p className="mt-1 text-xs text-slate-500">
            Consumed by verified registered nurses
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Revoked Codes
          </p>
          <p className="mt-2 text-3xl font-bold text-emergency-600">{stats.revoked}</p>
          <p className="mt-1 text-xs text-slate-500">
            Invalidated prior to redemption
          </p>
        </div>
      </section>

      {/* Alerts */}
      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm font-medium text-primary-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary-700" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-emergency-200 bg-emergency-50 p-4 text-sm text-emergency-700"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errorMessage}
          </span>
          <button type="button" onClick={() => setErrorMessage('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Nurse Recruitment Applications Review Section */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <FileCheck2 className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base font-bold text-slate-900">
                  Nurse Applications ({applications.length})
                </h3>
                {pendingAppCount > 0 && (
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    {pendingAppCount} Pending Review
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Review nursing officer applications, inspect qualification certificates,
                and automatically email one-time invite codes upon approval.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fetchNurseApplications({ silent: true })}
            disabled={appsRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${appsRefreshing ? 'animate-spin' : ''}`}
            />
            Refresh Applications
          </button>
        </div>

        {appsLoading ? (
          <div className="py-12 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
            <p className="mt-3 text-xs text-slate-600">
              Loading nurse applications...
            </p>
          </div>
        ) : applications.length === 0 ? (
          <div className="py-12 text-center px-6">
            <FileCheck2 className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              No nurse recruitment applications submitted yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Prospective nurses applying from the landing page will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Applicant</th>
                  <th className="px-6 py-3.5">Qualifications &amp; SLMC</th>
                  <th className="px-6 py-3.5">Certificates</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {applications.map((app) => {
                  const isBusy = processingAppId === app._id;
                  const isPending = app.status === 'Pending';

                  return (
                    <tr key={app._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4 align-top">
                        <p className="font-semibold text-slate-900">{app.fullName}</p>
                        <p className="text-xs text-slate-600">{app.email}</p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">
                          {app.mobileNumber}
                        </p>
                      </td>

                      <td className="px-6 py-4 align-top max-w-sm">
                        {app.slmcNumber && (
                          <span className="inline-block mb-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            SLMC: {app.slmcNumber}
                          </span>
                        )}
                        <p className="text-xs text-slate-700 leading-relaxed line-clamp-3">
                          {app.qualifications}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          Applied {new Date(app.createdAt).toLocaleString()}
                        </p>
                      </td>

                      <td className="px-6 py-4 align-top">
                        {(() => {
                          const certs = getApplicationCertificates(app);
                          if (certs.length === 0) {
                            return (
                              <span className="text-xs text-slate-400">No files</span>
                            );
                          }
                          if (certs.length === 1) {
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewState({ app, initialIndex: 0 })
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700"
                              >
                                <Eye className="h-3.5 w-3.5 text-primary-600" />
                                View Certificate
                              </button>
                            );
                          }
                          return (
                            <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                              {certs.map((url, idx) => {
                                const isPdf = /\.pdf(\?|$)/i.test(url);
                                return (
                                  <button
                                    key={`${url}-${idx}`}
                                    type="button"
                                    onClick={() =>
                                      setPreviewState({ app, initialIndex: idx })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700"
                                  >
                                    <Eye className="h-3 w-3 text-primary-600" />
                                    <span>
                                      Cert {idx + 1} ({isPdf ? 'PDF' : 'IMG'})
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </td>

                      <td className="px-6 py-4 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            APPLICATION_BADGE_STYLES[app.status] ||
                            'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {app.status}
                        </span>
                        {app.generatedInviteCode && (
                          <p className="mt-1 font-mono text-[11px] font-bold text-primary-700">
                            {app.generatedInviteCode}
                          </p>
                        )}
                      </td>

                      <td className="px-6 py-4 align-top text-right whitespace-nowrap">
                        {isPending ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApproveApplication(app)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-700 disabled:opacity-60"
                            >
                              <MailCheck className="h-3.5 w-3.5" />
                              {isBusy
                                ? 'Approving...'
                                : 'Approve & Email Invite Code'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRejectApplication(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emergency-200 bg-white px-3 py-1.5 text-xs font-semibold text-emergency-600 transition hover:bg-emergency-50 disabled:opacity-60"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Reviewed</span>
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

      {/* Generator Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Nurse Registration Codes
            </h2>
            <p className="text-xs text-slate-500">
              Issue single-use registration codes to verified nursing officers. Each code
              automatically locks once redeemed.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleGenerateCode}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="nurseInviteNote"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Nurse Name / Note (Optional)
            </label>
            <input
              id="nurseInviteNote"
              type="text"
              maxLength={150}
              value={assignedNote}
              onChange={(e) => setAssignedNote(e.target.value)}
              placeholder="e.g., Nurse Kavindi (Colombo North)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>

          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {generating ? 'Generating...' : 'Generate One-Time Nurse Code'}
          </button>
        </form>

        {/* Newly Generated Code Spotlight */}
        {latestGenerated && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary-300 bg-primary-50/70 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-800">
                New One-Time Code Ready to Share
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-slate-900">
                {latestGenerated.code}
              </p>
              {latestGenerated.assignedNote && (
                <p className="mt-0.5 text-xs text-slate-600">
                  Assigned Note: {latestGenerated.assignedNote}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                handleCopyCode(latestGenerated.code, `spot-${latestGenerated._id}`)
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-primary-300 px-4 py-2 text-xs font-bold text-primary-700 shadow-sm hover:bg-primary-100"
            >
              {copiedId === `spot-${latestGenerated._id}` ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Code
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* Codes Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Issued Registration Codes ({inviteCodes.length})
            </h3>
          </div>

          <button
            type="button"
            onClick={() => fetchInviteCodes({ silent: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-14 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
            <p className="mt-3 text-xs text-slate-600">Loading registration codes...</p>
          </div>
        ) : inviteCodes.length === 0 ? (
          <div className="py-14 text-center px-6">
            <KeyRound className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              No nurse registration codes generated yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Generate a one-time code above whenever onboarding a new nursing officer.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Code</th>
                  <th className="px-6 py-3.5">Assigned Note</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Redeemed By</th>
                  <th className="px-6 py-3.5">Created</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {inviteCodes.map((invite) => {
                  const isActive = invite.status === 'Active';
                  const isRevoking = revokingId === invite._id;

                  return (
                    <tr key={invite._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {invite.code}
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-700">
                        {invite.assignedNote || (
                          <span className="text-slate-400">No label</span>
                        )}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            CODE_BADGE_STYLES[invite.status] ||
                            'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {invite.status}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-700">
                        {invite.usedBy ? (
                          <div>
                            <p className="font-semibold text-slate-900">
                              {invite.usedBy.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {invite.usedBy.email}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">N/A</span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(invite.createdAt).toLocaleString()}
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        {isActive ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyCode(invite.code, invite._id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700"
                            >
                              {copiedId === invite._id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-primary-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  Copy
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={isRevoking}
                              onClick={() => handleRevokeCode(invite)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emergency-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-emergency-600 hover:bg-emergency-50 disabled:opacity-60"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              {isRevoking ? 'Revoking...' : 'Revoke'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Locked</span>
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

      {/* Registered Nursing Officers Roster Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base font-bold text-slate-900">
                  Registered Nursing Officers ({nurseStats.total})
                </h3>
                <span className="inline-flex items-center rounded-full bg-primary-100 px-2.5 py-0.5 text-[11px] font-bold text-primary-800">
                  {nurseStats.active} Active
                </span>
                {nurseStats.suspended > 0 && (
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    {nurseStats.suspended} Suspended
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage clinic nursing officer login access or remove inactive staff accounts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fetchRegisteredNurses({ silent: true })}
            disabled={nursesRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${nursesRefreshing ? 'animate-spin' : ''}`}
            />
            Refresh Roster
          </button>
        </div>

        {nursesLoading ? (
          <div className="py-14 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
            <p className="mt-3 text-xs text-slate-600">
              Loading registered nursing officers...
            </p>
          </div>
        ) : nurses.length === 0 ? (
          <div className="py-14 text-center px-6">
            <Users className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              No registered nursing officers found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Issue a one-time registration code above to onboard a new nurse.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Name</th>
                  <th className="px-6 py-3.5">Email</th>
                  <th className="px-6 py-3.5">Mobile Number</th>
                  <th className="px-6 py-3.5">Joined Date</th>
                  <th className="px-6 py-3.5">Account Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {nurses.map((nurse) => {
                  const isActive = nurse.isActive !== false;
                  const isToggling = togglingNurseId === nurse._id;
                  const isDeleting = deletingNurseId === nurse._id;

                  return (
                    <tr key={nurse._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900">{nurse.name}</p>
                        {(nurse.registrationNumber || nurse.currentRegion) && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {[nurse.registrationNumber, nurse.currentRegion]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-700 whitespace-nowrap">
                        {nurse.email}
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-700 whitespace-nowrap font-mono">
                        {nurse.mobileNumber || (
                          <span className="font-sans text-slate-400">Not provided</span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-500 whitespace-nowrap">
                        {nurse.createdAt
                          ? new Date(nurse.createdAt).toLocaleDateString()
                          : 'N/A'}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            isActive
                              ? 'bg-primary-100 text-primary-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isToggling || isDeleting}
                            onClick={() => handleToggleNurseStatus(nurse)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                              isActive
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-primary-200 bg-primary-50 text-primary-800 hover:bg-primary-100'
                            }`}
                          >
                            {isActive ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                {isToggling ? 'Updating...' : 'Suspend'}
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                {isToggling ? 'Updating...' : 'Activate'}
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isToggling || isDeleting}
                            onClick={() => setNurseToDelete(nurse)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emergency-200 bg-white px-3 py-1.5 text-xs font-semibold text-emergency-600 transition hover:bg-emergency-50 disabled:opacity-60"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete Account
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Delete Nurse Confirmation Dialog */}
      {nurseToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-nurse-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emergency-100 text-emergency-600">
                <AlertCircle className="h-5 w-5" />
              </span>
              <div className="flex-1">
                <h4
                  id="delete-nurse-dialog-title"
                  className="text-base font-bold text-slate-900"
                >
                  Delete Nursing Officer Account?
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  You are about to permanently delete{' '}
                  <span className="font-semibold text-slate-900">
                    {nurseToDelete.name}
                  </span>{' '}
                  ({nurseToDelete.email}). Any uncompleted appointments currently
                  assigned to this nurse will automatically be returned to the{' '}
                  <span className="font-semibold text-slate-800">Unassigned</span>{' '}
                  queue.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={Boolean(deletingNurseId)}
                onClick={() => setNurseToDelete(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingNurseId)}
                onClick={handleConfirmDeleteNurse}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emergency-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emergency-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingNurseId ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Certificate Preview Modal */}
      <DocumentPreviewModal
        isOpen={Boolean(previewState?.app)}
        onClose={() => setPreviewState(null)}
        title={
          previewState?.app
            ? `Qualification Certificates: ${previewState.app.fullName}`
            : 'Qualification Certificates'
        }
        subtitle={
          previewState?.app
            ? `${previewState.app.email}${
                previewState.app.slmcNumber
                  ? ` • SLMC: ${previewState.app.slmcNumber}`
                  : ''
              }`
            : ''
        }
        files={getApplicationCertificates(previewState?.app).map((url, idx) => {
          const isPdf = /\.pdf(\?|$)/i.test(url);
          return {
            url,
            label: `Certificate ${idx + 1} (${isPdf ? 'PDF' : 'Image'})`,
            isPdf,
          };
        })}
        initialIndex={previewState?.initialIndex || 0}
      />
    </div>
  );
}
