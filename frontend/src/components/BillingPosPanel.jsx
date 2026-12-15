import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Landmark,
  Lock,
  Printer,
  Receipt,
  RefreshCw,
  Save,
  Settings,
  Wallet,
  X,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import DocumentPreviewModal from './DocumentPreviewModal';

const formatLkr = (amount) =>
  `LKR ${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getInvoiceBreakdown = (invoice) => {
  const consumablesTotal =
    invoice?.consumablesTotal !== undefined
      ? Number(invoice.consumablesTotal)
      : (invoice?.consumablesUsed || []).reduce(
          (sum, c) => sum + Number(c.subtotal || 0),
          0
        );
  const baseServiceCharge =
    invoice?.baseServiceCharge !== undefined
      ? Number(invoice.baseServiceCharge)
      : Number(invoice?.clinicServiceFee || 0);
  const totalServiceFee = Number(invoice?.clinicServiceFee || 0);
  const routeCharge = Number(invoice?.nurseRouteCharge || 0);
  const totalAmount = Number(invoice?.totalAmount || 0);

  return {
    baseServiceCharge,
    consumablesTotal,
    totalServiceFee,
    routeCharge,
    totalAmount,
  };
};

export default function BillingPosPanel() {
  const [invoices, setInvoices] = useState([]);
  const [metrics, setMetrics] = useState({
    totalRevenue: 0,
    paidRevenue: 0,
    pendingReceivables: 0,
    totalCount: 0,
    paidCount: 0,
    unpaidCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedback, setFeedback] = useState('');
  const [lockingId, setLockingId] = useState(null);

  // 80mm Thermal POS Slip Modal state
  const [slipInvoice, setSlipInvoice] = useState(null);

  // Base Service Charge Settings state
  const [baseChargeInput, setBaseChargeInput] = useState('1500');
  const [savedBaseCharge, setSavedBaseCharge] = useState(1500);
  const [savingSettings, setSavingSettings] = useState(false);

  // Clinic Bank Transfer Settings state
  const [bankForm, setBankForm] = useState({
    bankName: '',
    accountName: 'Reality Nursing Care Center',
    accountNumber: '',
    branchName: '',
    paymentInstructions: '',
  });
  const [savingBank, setSavingBank] = useState(false);

  // Uploaded Payment Slip Preview Modal state
  const [previewSlipInvoice, setPreviewSlipInvoice] = useState(null);

  const fetchInvoices = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage('');

    try {
      const [invRes, settingsRes, bankRes] = await Promise.all([
        axiosClient.get('/invoices'),
        axiosClient.get('/billing/settings').catch(() => null),
        axiosClient.get('/settings/bank').catch(() => null),
      ]);

      setInvoices(invRes.data?.data?.invoices || []);
      if (invRes.data?.data?.metrics) {
        setMetrics(invRes.data.data.metrics);
      }
      if (settingsRes?.data?.data?.settings) {
        const charge = Number(settingsRes.data.data.settings.baseServiceCharge ?? 1500);
        setSavedBaseCharge(charge);
        setBaseChargeInput(String(charge));
      }
      if (bankRes?.data?.data?.settings) {
        const b = bankRes.data.data.settings;
        setBankForm({
          bankName: b.bankName || '',
          accountName: b.accountName || 'Reality Nursing Care Center',
          accountNumber: b.accountNumber || '',
          branchName: b.branchName || '',
          paymentInstructions: b.paymentInstructions || '',
        });
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to load billing invoices.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const handleSaveBaseServiceCharge = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setFeedback('');

    const parsed = Number(baseChargeInput);
    if (baseChargeInput.trim() === '' || !Number.isFinite(parsed) || parsed < 0) {
      setErrorMessage('Enter a valid non-negative Base Service Charge (LKR).');
      return;
    }

    setSavingSettings(true);
    try {
      const response = await axiosClient.put('/billing/settings', {
        baseServiceCharge: parsed,
      });
      const updatedCharge = Number(
        response.data?.data?.settings?.baseServiceCharge ?? parsed
      );
      setSavedBaseCharge(updatedCharge);
      setBaseChargeInput(String(updatedCharge));
      setFeedback(
        response.data?.message ||
          `Base Service Charge updated to ${formatLkr(updatedCharge)}.`
      );
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to update Base Service Charge.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveBankSettings = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setFeedback('');

    if (
      !bankForm.bankName.trim() ||
      !bankForm.accountName.trim() ||
      !bankForm.accountNumber.trim()
    ) {
      setErrorMessage('Bank Name, Account Name, and Account Number are required.');
      return;
    }

    setSavingBank(true);
    try {
      const response = await axiosClient.put('/settings/bank', {
        bankName: bankForm.bankName.trim(),
        accountName: bankForm.accountName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        branchName: bankForm.branchName.trim(),
        paymentInstructions: bankForm.paymentInstructions.trim(),
      });
      setFeedback(
        response.data?.message || 'Clinic bank transfer details saved successfully.'
      );
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Unable to save clinic bank details.'
      );
    } finally {
      setSavingBank(false);
    }
  };

  const handleMarkPaidAndLock = async (invoice) => {
    setLockingId(invoice._id);
    setErrorMessage('');
    setFeedback('');

    try {
      const response = await axiosClient.patch(`/invoices/${invoice._id}/pay`);
      setFeedback(
        response.data?.message ||
          `Invoice ${invoice.invoiceNumber} marked as Paid and locked.`
      );
      await fetchInvoices({ silent: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Failed to settle and lock invoice.'
      );
    } finally {
      setLockingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Financial Insights KPI Cards */}
      <section className="grid gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Billed Revenue
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <Banknote className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {formatLkr(metrics.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {metrics.totalCount} generated clinical invoice(s)
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Collected Paid Amount
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-emerald-800">
            {formatLkr(metrics.paidRevenue)}
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            {metrics.paidCount} locked &amp; settled invoice(s)
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Unpaid Pending
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Clock className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-amber-900">
            {formatLkr(metrics.pendingReceivables)}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {metrics.unpaidCount} invoice(s) awaiting POS settlement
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

      {/* Base Service Charge Settings Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <form
          onSubmit={handleSaveBaseServiceCharge}
          className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
              <Settings className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Base Service Charge Settings
              </h2>
              <p className="text-xs text-slate-500">
                Current clinic base charge:{' '}
                <span className="font-semibold text-primary-700">
                  {formatLkr(savedBaseCharge)}
                </span>{' '}
                applied to newly completed visits
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="baseServiceChargeInput"
                className="text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                Base Service Charge (LKR)
              </label>
              <input
                id="baseServiceChargeInput"
                type="number"
                min="0"
                step="1"
                value={baseChargeInput}
                onChange={(e) => setBaseChargeInput(e.target.value)}
                className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingSettings ? 'Saving...' : 'Save Charge'}
            </button>
          </div>
        </form>
      </section>

      {/* Clinic Bank Details Settings Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
            <Landmark className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Clinic Bank Details
            </h2>
            <p className="text-xs text-slate-500">
              Displayed to patients and public triage callers when paying invoices via
              bank transfer.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveBankSettings} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bank Name <span className="text-emergency-600">*</span>
              </label>
              <input
                type="text"
                required
                value={bankForm.bankName}
                onChange={(e) =>
                  setBankForm((prev) => ({ ...prev, bankName: e.target.value }))
                }
                placeholder="e.g., Commercial Bank of Ceylon"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Name <span className="text-emergency-600">*</span>
              </label>
              <input
                type="text"
                required
                value={bankForm.accountName}
                onChange={(e) =>
                  setBankForm((prev) => ({ ...prev, accountName: e.target.value }))
                }
                placeholder="Reality Nursing Care Center"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Number <span className="text-emergency-600">*</span>
              </label>
              <input
                type="text"
                required
                value={bankForm.accountNumber}
                onChange={(e) =>
                  setBankForm((prev) => ({ ...prev, accountNumber: e.target.value }))
                }
                placeholder="e.g., 1000482910"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Branch
              </label>
              <input
                type="text"
                value={bankForm.branchName}
                onChange={(e) =>
                  setBankForm((prev) => ({ ...prev, branchName: e.target.value }))
                }
                placeholder="e.g., Colombo 07 (Ward Place)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Transfer Instructions
              </label>
              <input
                type="text"
                value={bankForm.paymentInstructions}
                onChange={(e) =>
                  setBankForm((prev) => ({
                    ...prev,
                    paymentInstructions: e.target.value,
                  }))
                }
                placeholder="Include Invoice Number as reference and upload slip..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingBank}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingBank ? 'Saving Bank Details...' : 'Save Bank Details'}
            </button>
          </div>
        </form>
      </section>

      {/* Invoices Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Automated Billing &amp; POS Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Invoices automatically generated upon wound assessment completion
            </p>
          </div>

          <button
            type="button"
            onClick={() => fetchInvoices({ silent: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-500 hover:text-primary-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
            <p className="mt-3 text-sm text-slate-600">Loading billing ledger...</p>
          </div>
        ) : invoices.length === 0 ? (
          <div className="py-16 text-center px-6">
            <Receipt className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              No clinical invoices generated yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Completing a nurse wound assessment automatically generates an itemized invoice.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Invoice #</th>
                  <th className="px-6 py-3.5">Patient</th>
                  <th className="px-6 py-3.5">Breakdown</th>
                  <th className="px-6 py-3.5">Total Amount</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">POS Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {invoices.map((invoice) => {
                  const isBusy = lockingId === invoice._id;
                  const breakdown = getInvoiceBreakdown(invoice);

                  return (
                    <tr key={invoice._id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4 align-top whitespace-nowrap">
                        <p className="font-mono font-bold text-slate-900">
                          {invoice.invoiceNumber}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(invoice.createdAt).toLocaleDateString()}
                        </p>
                      </td>

                      <td className="px-6 py-4 align-top">
                        <p className="font-semibold text-slate-900">
                          {invoice.patientId?.name || 'Patient'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {invoice.patientId?.email || ''}
                        </p>
                      </td>

                      <td className="px-6 py-4 align-top text-xs text-slate-600 space-y-0.5 whitespace-nowrap">
                        <p>
                          Base Service Charge:{' '}
                          <span className="font-medium text-slate-800">
                            {formatLkr(breakdown.baseServiceCharge)}
                          </span>
                        </p>
                        <p>
                          Consumables Total ({invoice.consumablesUsed?.length || 0}):{' '}
                          <span className="font-medium text-slate-800">
                            {formatLkr(breakdown.consumablesTotal)}
                          </span>
                        </p>
                        <p className="font-semibold text-slate-800">
                          Total Service Fee: {formatLkr(breakdown.totalServiceFee)}
                        </p>
                        <p>
                          Route Charge:{' '}
                          <span className="font-medium text-slate-800">
                            {formatLkr(breakdown.routeCharge)}
                          </span>
                        </p>
                      </td>

                      <td className="px-6 py-4 align-top font-bold text-slate-900 whitespace-nowrap">
                        {formatLkr(breakdown.totalAmount)}
                      </td>

                      <td className="px-6 py-4 align-top whitespace-nowrap">
                        {invoice.isPaidLock ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                              <Lock className="h-3 w-3" />
                              Paid &amp; Locked
                            </span>
                            {invoice.paymentMethod && (
                              <p className="mt-1 text-[11px] font-medium text-slate-600">
                                {invoice.paymentMethod}
                              </p>
                            )}
                            {invoice.paidAt && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {new Date(invoice.paidAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        ) : invoice.paymentStatus === 'Slip Uploaded' ||
                          invoice.paymentSlipUrl ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-800">
                              <FileCheck2 className="h-3 w-3" />
                              Slip Uploaded
                            </span>
                            {invoice.transferReference && (
                              <p className="mt-1 text-[11px] font-mono text-slate-600">
                                Ref: {invoice.transferReference}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                            <Clock className="h-3 w-3" />
                            Unpaid
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          {invoice.paymentSlipUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewSlipInvoice(invoice)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition hover:bg-sky-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View Slip
                            </button>
                          )}

                          {!invoice.isPaidLock && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMarkPaidAndLock(invoice)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-700 disabled:opacity-60"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              {isBusy
                                ? 'Locking...'
                                : invoice.paymentSlipUrl
                                  ? 'Verify & Mark Paid'
                                  : 'Mark Paid & Lock'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSlipInvoice(invoice)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-primary-500 hover:text-primary-700"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print 80mm POS Slip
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

      {/* 80mm Thermal POS Slip Modal */}
      {slipInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pos-slip-title"
          onClick={() => setSlipInvoice(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 id="pos-slip-title" className="text-sm font-bold text-slate-900">
                80mm Thermal POS Slip Preview
              </h3>
              <button
                type="button"
                onClick={() => setSlipInvoice(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 80mm Monospace Receipt Body */}
            <div className="bg-slate-100 p-4 flex justify-center max-h-[68vh] overflow-y-auto">
              <div
                id="thermal-pos-receipt"
                className="w-[80mm] bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm border border-slate-200"
              >
                <div className="text-center border-b border-dashed border-slate-400 pb-2.5">
                  <p className="text-xs font-bold uppercase tracking-wide">
                    Reality Nursing Care Center
                  </p>
                  <p className="text-[10px] text-slate-600">
                    Integrated Clinical &amp; Home Care
                  </p>
                  <p className="text-[10px] text-slate-600">Tel: +94 11 269 1990</p>
                </div>

                <div className="py-2.5 border-b border-dashed border-slate-400 space-y-0.5 text-[10px]">
                  <div className="flex justify-between">
                    <span>INV #:</span>
                    <span className="font-bold">{slipInvoice.invoiceNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DATE:</span>
                    <span>{new Date(slipInvoice.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>PATIENT:</span>
                    <span className="font-semibold">
                      {slipInvoice.patientId?.name || 'Patient'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>VISIT:</span>
                    <span>{slipInvoice.appointmentId?.visitType || 'Home Visit'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>STATUS:</span>
                    <span className="font-bold">
                      {slipInvoice.isPaidLock ? 'PAID (LOCKED)' : 'UNPAID'}
                    </span>
                  </div>
                </div>

                <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1.5">
                  <div className="flex justify-between font-bold text-[10px] uppercase">
                    <span>Description</span>
                    <span>Amount (LKR)</span>
                  </div>

                  {(() => {
                    const slipBreakdown = getInvoiceBreakdown(slipInvoice);
                    return (
                      <>
                        <div className="flex justify-between">
                          <span>Base Service Charge</span>
                          <span>{slipBreakdown.baseServiceCharge.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Consumables Total</span>
                          <span>{slipBreakdown.consumablesTotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between font-bold">
                          <span>Total Service Fee</span>
                          <span>{slipBreakdown.totalServiceFee.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Route Charge</span>
                          <span>{slipBreakdown.routeCharge.toFixed(2)}</span>
                        </div>
                      </>
                    );
                  })()}

                  {(slipInvoice.consumablesUsed || []).length > 0 && (
                    <div className="pt-1 border-t border-dotted border-slate-300 space-y-1">
                      <p className="text-[10px] font-bold uppercase text-slate-600">
                        Consumables Itemized:
                      </p>
                      {slipInvoice.consumablesUsed.map((item, idx) => (
                        <div key={`${item.itemId}-${idx}`} className="flex justify-between">
                          <span className="pr-2">
                            {item.itemName} x{item.quantity}
                          </span>
                          <span>{Number(item.subtotal).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="py-2.5 border-b border-dashed border-slate-400">
                  <div className="flex justify-between text-xs font-bold">
                    <span>TOTAL DUE:</span>
                    <span>LKR {Number(slipInvoice.totalAmount).toFixed(2)}</span>
                  </div>
                  {slipInvoice.isPaidLock && slipInvoice.paidAt && (
                    <p className="mt-1 text-[10px] text-slate-600">
                      Settled: {new Date(slipInvoice.paidAt).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="pt-3 text-center text-[10px] text-slate-600 space-y-0.5">
                  <p>Thank you for trusting Reality Nursing Care.</p>
                  <p>*** OFFICIAL POS RECEIPT ***</p>
                </div>
              </div>
            </div>

            <div className="no-print flex justify-end gap-2 border-t border-slate-200 px-5 py-3.5 bg-white">
              <button
                type="button"
                onClick={() => setSlipInvoice(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Slip
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Uploaded Bank Payment Slip Preview Modal */}
      <DocumentPreviewModal
        isOpen={Boolean(previewSlipInvoice)}
        onClose={() => setPreviewSlipInvoice(null)}
        title={
          previewSlipInvoice
            ? `Bank Transfer Slip — ${previewSlipInvoice.invoiceNumber}`
            : 'Bank Transfer Slip'
        }
        subtitle={
          previewSlipInvoice
            ? `${previewSlipInvoice.patientId?.name || 'Patient'} • ${formatLkr(
                previewSlipInvoice.totalAmount
              )}${
                previewSlipInvoice.transferReference
                  ? ` • Ref: ${previewSlipInvoice.transferReference}`
                  : ''
              }`
            : ''
        }
        fileUrl={previewSlipInvoice?.paymentSlipUrl}
        footerAction={
          previewSlipInvoice && !previewSlipInvoice.isPaidLock ? (
            <button
              type="button"
              disabled={lockingId === previewSlipInvoice._id}
              onClick={async () => {
                await handleMarkPaidAndLock(previewSlipInvoice);
                setPreviewSlipInvoice(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              Verify &amp; Mark Paid
            </button>
          ) : null
        }
      />
    </div>
  );
}
