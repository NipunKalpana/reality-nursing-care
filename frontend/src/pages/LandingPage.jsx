import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BriefcaseMedical,
  Clock,
  LogIn,
  ShieldCheck,
  Stethoscope,
  UserPlus,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import NurseRecruitmentModal from '../components/NurseRecruitmentModal';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const [recruitModalOpen, setRecruitModalOpen] = useState(false);

  const authDestination =
    isAuthenticated && user?.role ? getRoleDashboardPath(user.role) : '/login';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Public Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <BrandLogo sizeClass="h-9 w-9 sm:h-10 sm:w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm sm:text-base font-bold text-slate-900 leading-tight">
                Reality Nursing Care Center
              </p>
              <p className="hidden sm:block text-xs font-medium text-primary-700">
                Clinical Home &amp; Center Wound Care • Boralesgamuwa
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/triage"
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-emergency-200 bg-emergency-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emergency-700 transition hover:bg-emergency-100"
            >
              <Activity className="h-4 w-4" />
              Urgent Wound Triage
            </Link>
            <Link
              to={authDestination}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
            >
              <LogIn className="h-4 w-4 shrink-0" />
              <span>
                {isAuthenticated && user?.role
                  ? `Open ${user.role} Portal`
                  : 'Sign In / Create Account'}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Full-Width Emerald / Teal Hero Section */}
        <section className="bg-gradient-to-br from-primary-800 via-primary-700 to-primary-600 text-white">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide uppercase backdrop-blur-sm">
                  <BrandLogo sizeClass="h-6 w-6 bg-white p-0.5 rounded-md" />
                  <span>Reality Nursing Care Center</span>
                </div>

                <h1 className="mt-5 text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
                  Integrated Digital Platform for Clinical Home &amp; Center Care
                </h1>

                <p className="mt-4 max-w-2xl text-sm sm:text-base lg:text-lg text-primary-50/95 leading-relaxed">
                  Specialized home-visit wound care, diabetic wound dressing, and
                  post-operative nursing across Boralesgamuwa and Colombo — uniting
                  patients, Sri Lanka Nursing Council registered nursing officers, and
                  clinic administrators in one secure care network.
                </p>

                {/* Primary Hero CTAs */}
                <div className="mt-7 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3.5">
                  <Link
                    to="/triage"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emergency-600 px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-lg transition hover:bg-emergency-700 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-primary-700"
                  >
                    <Activity className="h-5 w-5 shrink-0" />
                    <span>Open Public Triage Gateway</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </Link>

                  <Link
                    to="/login?mode=register"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>Create Patient Account</span>
                  </Link>
                </div>
              </div>

              {/* Hero Right Quick-Care Summary Panel */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-white/20 bg-white/10 p-5 sm:p-6 backdrop-blur-sm shadow-sm space-y-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="h-5 w-5 text-primary-100 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Verified Staff Access Control
                      </p>
                      <p className="text-xs text-primary-100/90 mt-1 leading-relaxed">
                        Nursing officer and administrator onboarding is protected by
                        issued credential authorization codes and role-scoped JWTs.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-white/15 pt-4 flex items-start gap-3">
                    <Clock className="h-5 w-5 text-primary-100 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        10-Minute Clinical Session Guard
                      </p>
                      <p className="text-xs text-primary-100/90 mt-1 leading-relaxed">
                        Automatic inactivity sign-out and OTP verification safeguard
                        sensitive patient records across home and center terminals.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-white/15 pt-4 flex items-start gap-3">
                    <Activity className="h-5 w-5 text-emergency-200 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        15-Minute Urgent Triage SLA
                      </p>
                      <p className="text-xs text-primary-100/90 mt-1 leading-relaxed">
                        Submit wound details without signing in first for rapid clinical
                        review and home-visit nurse dispatch.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Action Cards: Urgent Triage & Nurse Recruitment */}
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-8 sm:py-14">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Urgent Wound Intake CTA Card */}
            <div className="rounded-2xl border border-emergency-200 bg-emergency-600 p-6 sm:p-8 text-white shadow-md flex flex-col justify-between">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emergency-50">
                  <Activity className="h-4 w-4" />
                  Urgent Wound Intake
                </div>
                <h2 className="mt-4 text-xl sm:text-2xl font-bold">
                  Need immediate clinical wound assessment without signing in first?
                </h2>
                <p className="mt-2 text-sm text-white/90 leading-relaxed">
                  Share your contact details, symptom description, and optional wound
                  photograph for immediate triage review or check an existing ticket.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  to="/triage"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-emergency-600 shadow-sm transition hover:bg-emergency-50"
                >
                  Open Public Triage Gateway
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Public Nurse Recruitment Card */}
            <div className="rounded-2xl border border-primary-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col justify-between">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700">
                  <BriefcaseMedical className="h-4 w-4" />
                  Clinical Careers &amp; Onboarding
                </div>
                <h2 className="mt-4 text-xl sm:text-2xl font-bold text-slate-900">
                  Apply as a Registered Nursing Officer
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Are you an SLMC-qualified nursing officer? Submit your credentials and
                  qualification certificates to join our Boralesgamuwa and Colombo
                  home-care network.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setRecruitModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-primary-700"
                >
                  <Stethoscope className="h-4 w-4" />
                  Apply as a Registered Nursing Officer
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-3">
            <BrandLogo sizeClass="h-8 w-8" />
            <div>
              <p className="text-xs font-bold text-slate-900">
                Reality Nursing Care Center
              </p>
              <p className="text-[11px] text-slate-500">
                Home Visit Wound Care &amp; Digital Clinical Care • Boralesgamuwa, Sri
                Lanka
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600">
            <Link to="/triage" className="hover:text-emergency-600">
              Public Triage Gateway
            </Link>
            <Link to="/login" className="hover:text-primary-700">
              Patient &amp; Staff Portal
            </Link>
          </div>
        </div>
      </footer>

      <NurseRecruitmentModal
        isOpen={recruitModalOpen}
        onClose={() => setRecruitModalOpen(false)}
      />
    </div>
  );
}
