import { useState } from 'react';
import {
  Activity,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  KeyRound,
  LogOut,
  Menu,
  Package,
  Radio,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';

export const ADMIN_TABS = [
  {
    id: 'Triage Queue',
    label: 'Triage Queue',
    icon: ClipboardList,
    subtitle: 'Review incoming public wound assessments & onboard patients',
  },
  {
    id: 'Booking & Nurse Grid',
    label: 'Booking & Nurse Grid',
    icon: CalendarClock,
    subtitle: 'Regional nurse assignments, shift coverage & home visits',
  },
  {
    id: 'Inventory',
    label: 'Inventory',
    icon: Package,
    subtitle: 'Clinical wound-care supplies, kits & stock thresholds',
  },
  {
    id: 'Billing & POS',
    label: 'Billing & POS',
    icon: CreditCard,
    subtitle: 'Patient invoicing, service settlements & payment tracking',
  },
  {
    id: 'Nurse Codes',
    label: 'Nurse Codes',
    icon: KeyRound,
    subtitle: 'Generate & revoke one-time nursing officer registration codes',
  },
];

const BROADCAST_CHANNELS = [
  { id: 'SMS', label: 'SMS Gateway' },
  { id: 'WhatsApp', label: 'WhatsApp Clinical Alert' },
  { id: 'Email', label: 'Staff Email Dispatch' },
];

export default function AdminLayout({
  activeTab,
  onTabChange,
  pendingCount = 0,
  overdueCount = 0,
  children,
}) {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Emergency Broadcast Modal state
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastTarget, setBroadcastTarget] = useState('All On-Duty Nurses');
  const [broadcastChannels, setBroadcastChannels] = useState(['SMS', 'WhatsApp', 'Email']);
  const [broadcastSeverity, setBroadcastSeverity] = useState('Critical');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastReceipt, setBroadcastReceipt] = useState(null);

  const currentTabMeta =
    ADMIN_TABS.find((tab) => tab.id === activeTab) || ADMIN_TABS[0];

  const toggleChannel = (channelId) => {
    setBroadcastChannels((prev) =>
      prev.includes(channelId)
        ? prev.filter((item) => item !== channelId)
        : [...prev, channelId]
    );
  };

  const handleOpenBroadcast = () => {
    setBroadcastReceipt(null);
    setBroadcastOpen(true);
  };

  const handleDispatchBroadcast = (event) => {
    event.preventDefault();
    if (!broadcastMessage.trim() || broadcastChannels.length === 0) {
      return;
    }

    setBroadcastReceipt({
      dispatchId: `EB-${Date.now().toString().slice(-6)}`,
      target: broadcastTarget,
      severity: broadcastSeverity,
      channels: [...broadcastChannels],
      message: broadcastMessage.trim(),
      dispatchedAt: new Date().toLocaleTimeString(),
      dispatchedBy: user?.name || 'Administrator',
    });
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-100">
      <div>
        {/* Brand Block */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1 shadow-sm">
              <BrandLogo sizeClass="h-8 w-8" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-white">
                Reality Nursing Care Center
              </p>
              <p className="text-[11px] font-medium text-primary-300">
                Admin Command Center
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="mt-6 px-3 space-y-1.5" aria-label="Admin Navigation">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Clinical Modules
          </p>
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onTabChange(tab.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </span>

                {tab.id === 'Triage Queue' && (pendingCount > 0 || overdueCount > 0) && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      overdueCount > 0
                        ? 'bg-emergency-600 text-white'
                        : isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-800 text-primary-300'
                    }`}
                  >
                    {overdueCount > 0 ? `${overdueCount} SLA` : pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Security Badge */}
      <div className="border-t border-slate-800 p-4">
        <div className="rounded-xl bg-slate-800/80 p-3.5 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-primary-300">
            <Clock className="h-3.5 w-3.5" />
            Session Guard Active
          </div>
          <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
            Auto-logout enforced after 10 minutes of inactivity.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed Desktop Sidebar / Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 transform transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Main Content Area (1440p Desktop Offset) */}
      <div className="lg:pl-72 flex min-h-screen flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                  {currentTabMeta.label}
                </h1>
                <p className="hidden sm:block text-xs text-slate-500">
                  {currentTabMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Emergency Broadcast Trigger */}
              <button
                type="button"
                onClick={handleOpenBroadcast}
                className="inline-flex items-center gap-2 rounded-lg bg-emergency-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-emergency-700 focus:outline-none focus:ring-2 focus:ring-emergency-500 focus:ring-offset-2"
              >
                <Radio className="h-4 w-4 animate-pulse" />
                <span className="hidden sm:inline">Emergency Broadcast</span>
                <span className="sm:hidden">Broadcast</span>
              </button>

              {/* Admin User Chip */}
              <div className="hidden md:flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-100 text-primary-700">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">
                    {user?.name || 'Administrator'}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {user?.role} {user?.currentRegion ? `• ${user.currentRegion}` : ''}
                  </p>
                </div>
              </div>

              {/* Logout Button */}
              <button
                type="button"
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition hover:border-emergency-300 hover:bg-emergency-50 hover:text-emergency-700"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Active Workspace Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>

      {/* Emergency Broadcast Modal */}
      {broadcastOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emergency-broadcast-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between bg-emergency-600 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <BellRing className="h-5 w-5" />
                <div>
                  <h2 id="emergency-broadcast-title" className="text-base font-bold">
                    Emergency Multi-Channel Broadcast
                  </h2>
                  <p className="text-xs text-emergency-100">
                    Multi-Channel SMS, WhatsApp &amp; Email Emergency Alert Dispatch
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBroadcastOpen(false)}
                className="rounded-lg p-1 text-emergency-100 hover:bg-emergency-700 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {broadcastReceipt ? (
              <div className="p-6 space-y-4">
                <div className="flex items-start gap-3 rounded-xl border border-primary-200 bg-primary-50 p-4">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-primary-700 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-primary-900">
                      Simulated Broadcast Dispatched ({broadcastReceipt.dispatchId})
                    </p>
                    <p className="mt-1 text-xs text-primary-800">
                      Triggered at {broadcastReceipt.dispatchedAt} by{' '}
                      {broadcastReceipt.dispatchedBy}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Target Audience</span>
                    <span className="font-semibold text-slate-900">
                      {broadcastReceipt.target}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Severity Level</span>
                    <span className="font-semibold text-emergency-600">
                      {broadcastReceipt.severity}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Channels</span>
                    <span className="font-semibold text-slate-900">
                      {broadcastReceipt.channels.join(', ')}
                    </span>
                  </div>
                  <div className="border-t border-slate-200 pt-2">
                    <p className="text-slate-500 mb-1">Dispatched Payload</p>
                    <p className="rounded-lg bg-white p-2.5 text-slate-800 border border-slate-200">
                      {broadcastReceipt.message}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBroadcastReceipt(null);
                      setBroadcastMessage('');
                    }}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    New Broadcast
                  </button>
                  <button
                    type="button"
                    onClick={() => setBroadcastOpen(false)}
                    className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleDispatchBroadcast} className="p-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="broadcastTarget"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Target Recipient Group
                    </label>
                    <select
                      id="broadcastTarget"
                      value={broadcastTarget}
                      onChange={(e) => setBroadcastTarget(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                    >
                      <option>All On-Duty Nurses</option>
                      <option>Colombo Regional Team</option>
                      <option>Kandy Regional Team</option>
                      <option>All Active Clinical Staff</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="broadcastSeverity"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Priority Severity
                    </label>
                    <select
                      id="broadcastSeverity"
                      value={broadcastSeverity}
                      onChange={(e) => setBroadcastSeverity(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-600 focus:outline-none"
                    >
                      <option value="Critical">Critical (Immediate)</option>
                      <option value="Urgent">Urgent Dispatch</option>
                      <option value="Advisory">Operational Advisory</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    Dispatch Channels
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {BROADCAST_CHANNELS.map((channel) => {
                      const active = broadcastChannels.includes(channel.id);
                      return (
                        <button
                          key={channel.id}
                          type="button"
                          onClick={() => toggleChannel(channel.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'border-primary-600 bg-primary-50 text-primary-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {channel.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="broadcastMessage"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Alert Message
                  </label>
                  <textarea
                    id="broadcastMessage"
                    rows={3}
                    required
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    placeholder="e.g., Immediate nursing backup needed for high-priority wound triage in Colombo 07..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setBroadcastOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!broadcastMessage.trim() || broadcastChannels.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emergency-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emergency-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Dispatch Alert
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
