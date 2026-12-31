import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CalendarCheck2,
  ClipboardCheck,
  LineChart,
  Lock,
  MapPin,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import PublicFooter from '../components/PublicFooter';
import PublicNavbar, { MobileHeroMenuToggle } from '../components/PublicNavbar';
import WhatsAppFloatButton from '../components/WhatsAppFloatButton';
import { SERVICE_AREAS } from '../constants/clinicInfo';

const CARE_PROCESS_STEPS = [
  {
    step: '01',
    icon: ClipboardCheck,
    title: 'Online Triage or Direct Request',
    description:
      'Patients or caregivers submit wound details and an optional photograph through our public triage gateway without creating an account first. Urgent requests are flagged automatically for rapid clinical screening.',
  },
  {
    step: '02',
    icon: CalendarCheck2,
    title: 'Coordinated Home or Center Visit',
    description:
      'Once screened, our care coordinator assigns a qualified nursing officer in your region with conflict-free scheduling. Follow-up visits prioritize the same nurse who already knows your wound history.',
  },
  {
    step: '03',
    icon: LineChart,
    title: 'Digital Healing & Supply Tracking',
    description:
      'During each dressing change, the nurse logs exact length, width, surface area, wound photos, and sterile consumables used, giving you a clear timeline of recovery and transparent invoicing.',
  },
];

const TRUST_PILLARS = [
  {
    icon: Stethoscope,
    title: 'Qualified Clinical Care',
    description:
      'Every nursing officer on our roster is vetted with verified credentials and qualification certificates before receiving portal access.',
  },
  {
    icon: CalendarCheck2,
    title: 'Structured, Predictable Schedules',
    description:
      'Built-in scheduling guards keep visit slots separated with travel buffer time so families are never left waiting on an overbooked nurse.',
  },
  {
    icon: Lock,
    title: 'Respect for Patient Privacy',
    description:
      'Wound photographs, clinical notes, and invoices are protected behind role-scoped access controls, two-factor email verification, and automatic terminal timeouts.',
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <PublicNavbar />

      <main className="flex-1">
        {/* Compact Emerald / Teal Page Header */}
        <section className="bg-gradient-to-br from-primary-800 via-primary-700 to-primary-600 text-white">
          <div className="mx-auto max-w-7xl px-4 pt-5 pb-12 sm:px-8 sm:py-14">
            <MobileHeroMenuToggle className="mb-4" />

            <div className="inline-flex items-center gap-2.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide uppercase backdrop-blur-sm">
              <BrandLogo sizeClass="h-6 w-6 bg-white p-0.5 rounded-md" />
              <span>Reality Nursing Care Center</span>
            </div>

            <h1 className="mt-4 max-w-3xl text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
              Attentive Home Wound Care Backed by Clear Digital Records
            </h1>
            <p className="mt-3 max-w-2xl text-sm sm:text-base text-primary-50/95 leading-relaxed">
              Based in Boralesgamuwa and serving families across Colombo, we combine
              compassionate bedside nursing with modern clinical documentation so
              recovery never gets lost on paper.
            </p>
          </div>
        </section>

        {/* Section 1: Our Story & Clinical Mission */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Our Story &amp; Clinical Mission
              </span>

              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
                Replacing Scattered Paper Folders with Measurable Wound Care
              </h2>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                For years, home-care patients and their families had to piece together
                recovery from handwritten notebooks, separate pharmacy receipts, and phone
                messages. When a different nurse stepped in or a doctor asked whether an
                ulcer had shrunk since last month, reliable comparisons were hard to find.
              </p>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Reality Nursing Care Center was built to solve that gap in Boralesgamuwa
                and across the Colombo suburbs. Every visit is recorded directly at the
                bedside, capturing wound dimensions, surface area trends, sterile
                consumables used, and dated photographs so patients, caregivers, and
                clinicians share one dependable view of healing.
              </p>

              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to="/triage"
                  className="inline-flex items-center gap-2 rounded-xl bg-emergency-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emergency-700"
                >
                  <Activity className="h-4 w-4" />
                  Open Public Triage Gateway
                </Link>
                <Link
                  to="/services"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-primary-600 hover:text-primary-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-primary-400 dark:hover:text-primary-300"
                >
                  Explore Clinical Services
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-slate-600 shadow-md dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 text-sm">
                <img
                  src="/images/about-clinic.jpg"
                  alt="Reality Nursing Care Center clinical team inside the care facility"
                  loading="lazy"
                  decoding="async"
                  className="h-72 sm:h-96 w-full object-cover bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-sm"
                />
                <div className="border-t border-slate-100 bg-white px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Clinical Home &amp; Center Support
                  </span>
                  <span>Boralesgamuwa &amp; Colombo District, Sri Lanka</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: How Our Care Works (3-Step Process) */}
        <section className="border-y border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                Care Workflow
              </span>
              <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                How Our Care Works
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                From your first triage submission to ongoing dressing follow-ups, every
                step is structured for speed, clarity, and clinical continuity.
              </p>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {CARE_PROCESS_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 shadow-sm flex flex-col justify-between dark:border-slate-800 dark:bg-slate-950/70"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="font-mono text-sm font-bold text-primary-700 bg-primary-50 border border-primary-100 rounded-lg px-2.5 py-1 dark:bg-primary-900/40 dark:text-primary-300 dark:border-primary-800">
                          Step {item.step}
                        </span>
                      </div>

                      <h3 className="mt-5 text-lg font-bold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Why Trust Our Nursing Team */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
              Why Trust Our Nursing Team
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Clinical safety and family peace of mind guide how we vet staff, schedule
              visits, and safeguard medical records.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {TRUST_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 4: Full Service Areas Grid */}
        <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-8 sm:pb-16">
          <div className="rounded-2xl border border-primary-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
                <MapPin className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Boralesgamuwa &amp; Colombo District Service Areas
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Home-visit wound care and nursing support are available Monday through
                  Sunday across the following areas:
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {SERVICE_AREAS.map((area) => (
                <div
                  key={area}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full bg-primary-600 dark:bg-primary-400" />
                  <span className="truncate">{area}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
      <WhatsAppFloatButton />
    </div>
  );
}
