import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bandage,
  BriefcaseMedical,
  Camera,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Home,
  MapPin,
  PackageCheck,
  Ruler,
  ShieldCheck,
  Stethoscope,
  UserPlus,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import NurseRecruitmentModal from '../components/NurseRecruitmentModal';
import PublicFooter from '../components/PublicFooter';
import PublicNavbar, { MobileHeroMenuToggle } from '../components/PublicNavbar';
import WhatsAppFloatButton from '../components/WhatsAppFloatButton';
import { SERVICE_AREAS } from '../constants/clinicInfo';

const WHY_FAMILIES_CHOOSE_US = [
  {
    icon: Ruler,
    title: 'Digital Wound Photo & Measurement Tracking',
    description:
      'Every dressing visit records wound length, width, surface area, and clinical photos so patients and families can follow real healing progress over time.',
  },
  {
    icon: Clock,
    title: 'Reliable Coordinated Home Visits',
    description:
      'Scheduled visit windows keep your family informed and prevent double-booked nurses, whether you need recurring care or post-discharge follow-ups.',
  },
  {
    icon: PackageCheck,
    title: 'Sterile Consumable Tracking',
    description:
      'Sterile dressings, swabs, and nursing supplies used during each visit are logged cleanly alongside transparent itemized billing.',
  },
  {
    icon: Camera,
    title: 'Pre-Visit Photo Triage',
    description:
      'Share wound symptoms and an optional photograph online before a visit so our clinical team arrives prepared with the right dressings and care plan.',
  },
];

const CORE_SERVICES_PREVIEW = [
  {
    icon: Bandage,
    badge: 'Chronic & Diabetic Care',
    title: 'Diabetic Wound Care',
    description:
      'Careful cleansing, sterile dressing changes, and regular surface-area monitoring for diabetic foot ulcers and slow-healing wounds in the comfort of home.',
  },
  {
    icon: Stethoscope,
    badge: 'Surgical Aftercare',
    title: 'Post-Operative Recovery & Suture Removal',
    description:
      'Gentle surgical site inspection, sterile incision dressing, and timely suture or staple removal following hospital discharge without stressful clinic queues.',
  },
  {
    icon: Home,
    badge: 'Bedside Nursing',
    title: 'Home Visit Nursing',
    description:
      'Dependable one-on-one nursing visits across Boralesgamuwa and Colombo suburbs for elderly patients, mobility-limited individuals, and recovering families.',
  },
];

export default function LandingPage() {
  const [recruitModalOpen, setRecruitModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <PublicNavbar />

      <main className="flex-1">
        {/* Full-Width Emerald / Teal Hero Section */}
        <section className="bg-gradient-to-br from-primary-800 via-primary-700 to-primary-600 text-white">
          <div className="mx-auto max-w-7xl px-4 pt-5 pb-12 sm:px-8 sm:py-16 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                {/* Mobile Hamburger Menu inside Hero above Brand Pill */}
                <MobileHeroMenuToggle className="mb-4" />

                <div className="inline-flex items-center gap-2.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide uppercase backdrop-blur-sm">
                  <BrandLogo sizeClass="h-6 w-6 bg-white p-0.5 rounded-md" />
                  <span>Reality Nursing Care Center</span>
                </div>

                <h1 className="mt-5 text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
                  Integrated Digital Platform for Clinical Home &amp; Center Care
                </h1>

                <p className="mt-4 max-w-2xl text-sm sm:text-base lg:text-lg text-primary-50/95 leading-relaxed">
                  Specialized home-visit wound care, diabetic wound dressing, and
                  post-operative nursing across Boralesgamuwa and Colombo, bringing
                  hospital-standard bedside care and clear healing records straight to
                  your home.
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

                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-primary-100">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-primary-200 shrink-0" />
                    No login needed for urgent triage
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-primary-200 shrink-0" />
                    15-minute clinical triage review
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-primary-200 shrink-0" />
                    Protected patient health records
                  </span>
                </div>
              </div>

              {/* Hero Right Column: Framed Clinical Image (Desktop/Tablet) + Key Highlights */}
              <div className="lg:col-span-5 space-y-4">
                <div className="hidden md:block overflow-hidden rounded-2xl border border-white/20 bg-white/10 shadow-2xl backdrop-blur-sm">
                  <div className="relative h-64 lg:h-72 w-full overflow-hidden bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 text-sm">
                    <img
                      src="/images/home-visit-hero.jpg"
                      alt="Registered nursing officer assisting an elderly patient during a home visit"
                      decoding="async"
                      className="h-full w-full object-cover bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 text-sm"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-primary-900/80 via-primary-900/20 to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-primary-100">
                          Boralesgamuwa &amp; Colombo
                        </p>
                        <p className="text-sm font-semibold text-white">
                          Dedicated Home-Visit Wound Care
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-primary-800 shadow-sm">
                        Mon to Sun Support
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-sm shadow-sm space-y-3.5">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="h-5 w-5 text-primary-100 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Verified Staff Access Control
                      </p>
                      <p className="text-xs text-primary-100/90 mt-0.5 leading-relaxed">
                        Nursing officer and administrator onboarding uses verified
                        invitation codes and role-scoped security controls.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-white/15 pt-3.5 flex items-start gap-3">
                    <Clock className="h-5 w-5 text-primary-100 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        10-Minute Clinical Session Guard
                      </p>
                      <p className="text-xs text-primary-100/90 mt-0.5 leading-relaxed">
                        Automatic inactivity sign-out and email OTP checks safeguard
                        patient wound charts on every visit.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: Why Families Choose Reality Nursing Care Center */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
              <HeartHandshake className="h-3.5 w-3.5" />
              Patient-First Home Care
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
              Why Families Choose Reality Nursing Care Center
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Recovering from surgery or managing a chronic wound takes steady, attentive
              care. We pair skilled bedside nursing with clear digital tracking so your
              family always knows how healing is progressing.
            </p>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_FAMILIES_CHOOSE_US.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-primary-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-primary-700"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 2: Core Clinical Services Preview */}
        <section className="border-y border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                  <Stethoscope className="h-3.5 w-3.5" />
                  Clinical Specialties
                </span>
                <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                  Core Clinical Services
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  Targeted wound management and attentive home-visit nursing tailored to
                  each stage of recovery.
                </p>
              </div>

              <Link
                to="/services"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary-600 bg-white px-5 py-2.5 text-sm font-bold text-primary-700 transition hover:bg-primary-50 dark:border-primary-500 dark:bg-slate-950 dark:text-primary-300 dark:hover:bg-slate-800"
              >
                <span>View All Services</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {CORE_SERVICES_PREVIEW.map((service) => {
                const Icon = service.icon;
                return (
                  <div
                    key={service.title}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 shadow-sm flex flex-col justify-between transition hover:border-primary-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/70 dark:hover:border-primary-600 dark:hover:bg-slate-950"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="rounded-full bg-primary-50 px-3 py-1 text-[11px] font-bold text-primary-700 border border-primary-100 dark:bg-primary-900/40 dark:text-primary-300 dark:border-primary-800">
                          {service.badge}
                        </span>
                      </div>

                      <h3 className="mt-5 text-lg font-bold text-slate-900 dark:text-slate-100">
                        {service.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {service.description}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                      <Link
                        to="/services"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-700 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300"
                      >
                        Learn more about this service
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Service Areas Strip */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-400">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                    Home Visit Coverage Across Boralesgamuwa &amp; Colombo
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                    Our registered nursing officers travel across these neighborhoods for
                    scheduled home wound care and follow-ups.
                  </p>
                </div>
              </div>

              <Link
                to="/about"
                className="inline-flex shrink-0 items-center gap-1.5 text-xs sm:text-sm font-bold text-primary-700 hover:underline dark:text-primary-400"
              >
                About our care network
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {SERVICE_AREAS.map((area) => (
                <span
                  key={area}
                  className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {area}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Pre-Visit Online Triage & Assessment Showcase */}
        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="lg:col-span-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 text-sm">
              <img
                src="/images/triage-support.jpg"
                alt="Nurse reviewing an online wound triage request on a smartphone"
                loading="lazy"
                decoding="async"
                className="h-64 sm:h-72 w-full object-cover bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-sm"
              />
            </div>

            <div className="lg:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emergency-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emergency-700 dark:bg-red-950/60 dark:text-red-300 dark:border dark:border-red-900/60">
                <Activity className="h-3.5 w-3.5" />
                Pre-Visit Assessment &amp; Triage
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                Fast Online Triage Before Your Home Visit
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Unsure what dressing kit is needed or how soon a nurse should visit?
                Submit your wound symptoms and an optional photograph online without
                creating an account first. Our clinical team reviews new requests within
                15 minutes and coordinates the right home-visit schedule.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  to="/triage"
                  className="inline-flex items-center gap-2 rounded-xl bg-emergency-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emergency-700"
                >
                  <Activity className="h-4 w-4" />
                  <span>Open Public Triage Gateway</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-primary-600 hover:text-primary-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-primary-400 dark:hover:text-primary-300"
                >
                  Contact Care Desk
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Action Cards: Urgent Triage & Nurse Recruitment */}
        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-8 sm:pb-16">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Urgent Wound Intake CTA Card */}
            <div className="rounded-2xl border border-emergency-200 bg-emergency-600 p-6 sm:p-8 text-white shadow-md flex flex-col justify-between dark:border-emergency-800">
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
            <div className="rounded-2xl border border-primary-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col justify-between dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                  <BriefcaseMedical className="h-4 w-4" />
                  Clinical Careers &amp; Onboarding
                </div>
                <h2 className="mt-4 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Apply as a Registered Nursing Officer
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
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

      <PublicFooter />
      <WhatsAppFloatButton />

      <NurseRecruitmentModal
        isOpen={recruitModalOpen}
        onClose={() => setRecruitModalOpen(false)}
      />
    </div>
  );
}
