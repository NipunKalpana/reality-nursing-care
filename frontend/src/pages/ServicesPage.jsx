import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bandage,
  CheckCircle2,
  ClipboardPlus,
  Flame,
  HeartPulse,
  Home,
  MessageCircle,
  Scissors,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import PublicFooter from '../components/PublicFooter';
import PublicNavbar, { MobileHeroMenuToggle } from '../components/PublicNavbar';
import WhatsAppFloatButton from '../components/WhatsAppFloatButton';

const WHATSAPP_URL = 'https://wa.me/94716694497';

const CLINICAL_SERVICES = [
  {
    icon: Bandage,
    category: 'Diabetic & Foot Care',
    title: 'Diabetic Wound Care & Foot Ulcer Dressing',
    description:
      'Gentle cleansing, sterile offloading dressings, and consistent measurement tracking for diabetic foot ulcers so subtle changes in healing are spotted early.',
  },
  {
    icon: HeartPulse,
    category: 'Long-Term Wound Healing',
    title: 'Chronic & Non-Healing Wound Management',
    description:
      'Structured dressing plans for venous, arterial, and pressure ulcers with dated wound photographs and surface-area trends recorded after every visit.',
  },
  {
    icon: Scissors,
    category: 'Surgical Recovery',
    title: 'Post-Operative Wound Care & Suture Removal',
    description:
      'Clean incision checks, sterile re-dressing, and timely suture or staple removal at home following hospital discharge without unnecessary travel.',
  },
  {
    icon: Flame,
    category: 'Acute & Skin Infections',
    title: 'Cut, Burn & Fungal Infection Wound Dressing',
    description:
      'Aseptic dressing changes for lacerations, minor burns, and localized skin or wound infections to keep healing tissues clean and protected.',
  },
  {
    icon: Home,
    category: 'Bedside Support',
    title: 'Home Visit Nursing & Bedside Care',
    description:
      'Attentive one-on-one nursing visits across Boralesgamuwa and Colombo suburbs for elderly, post-surgical, and mobility-limited patients.',
  },
  {
    icon: ClipboardPlus,
    category: 'Digital Intake & Escalation',
    title: 'Online Wound Triage & Specialist Medical Referrals',
    description:
      'Fast pre-visit symptom screening via our Public Triage Gateway, with prompt medical referral recommendations whenever hospital specialist review is needed.',
  },
];

export default function ServicesPage() {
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
              Specialized Wound Care &amp; Home Visit Nursing Services
            </h1>
            <p className="mt-3 max-w-2xl text-sm sm:text-base text-primary-50/95 leading-relaxed">
              From diabetic foot ulcer dressings to post-operative incision recovery, our
              registered nursing officers deliver sterile, well-documented care in your
              home or at our center.
            </p>
          </div>
        </section>

        {/* Two Visual Clinical Highlight Sections */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16 space-y-10">
          {/* Highlight 1: Sterile Wound Dressing & Chronic Ulcer Care */}
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="lg:col-span-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 text-sm">
              <img
                src="/images/wound-care.jpg"
                alt="Clinical nurse applying a sterile bandage dressing to a patient's wound"
                loading="lazy"
                decoding="async"
                className="h-64 sm:h-80 w-full object-cover bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-sm"
              />
            </div>
            <div className="lg:col-span-6 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Sterile Wound Protocol
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                Precision Dressing &amp; Chronic Ulcer Care
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Chronic and diabetic wounds heal best with consistent sterile technique
                and reliable follow-up. During each dressing session, our nursing team
                cleanses the wound bed carefully, applies appropriate sterile dressings,
                and logs measurements so progress stays visible from visit to visit.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span>Sterile dressing kits and transparent consumable tracking</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span>Dated wound photographs and surface-area healing charts</span>
                </li>
              </ul>
              <div className="pt-2">
                <Link
                  to="/triage"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-primary-700"
                >
                  <span>Request Wound Assessment</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* Highlight 2: Home-Visit Post-Operative & Bedside Nursing */}
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="lg:col-span-6 lg:order-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 text-sm">
              <img
                src="/images/post-op-care.jpg"
                alt="Nursing officer checking a patient's blood pressure during a home care visit"
                loading="lazy"
                decoding="async"
                className="h-64 sm:h-80 w-full object-cover bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-sm"
              />
            </div>
            <div className="lg:col-span-6 lg:order-1 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                <Stethoscope className="h-3.5 w-3.5" />
                Home-Visit Recovery
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                Post-Operative &amp; Bedside Nursing at Home
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Travelling with fresh surgical incisions or limited mobility can delay
                comfort and add stress for caregivers. Our nurses visit homes across
                Boralesgamuwa and Colombo suburbs to handle incision checks, suture
                removal, and bedside recovery support in a calm home setting.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span>Continuity nurse assignment for follow-up care</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span>Scheduled home visit windows without hospital waiting rooms</span>
                </li>
              </ul>
              <div className="pt-2">
                <Link
                  to="/triage"
                  className="inline-flex items-center gap-2 rounded-xl bg-emergency-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emergency-700"
                >
                  <Activity className="h-4 w-4" />
                  <span>Schedule via Public Triage</span>
                </Link>
              </div>
            </div>
          </div>
          {/* Highlight 3: Sterile Supplies & Clinical Consumables */}
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="lg:col-span-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 text-sm">
              <img
                src="/images/sterile-supplies.jpg"
                alt="Clean sterile medical gauze, bandages, gloves, and wound care supplies"
                loading="lazy"
                decoding="async"
                className="h-64 sm:h-80 w-full object-cover bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-sm"
              />
            </div>
            <div className="lg:col-span-6 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Sterile Consumables &amp; Billing
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                Sterile Nursing Supplies &amp; Transparent Billing
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Our nurses arrive equipped with sealed sterile gauze, antiseptic
                solutions, surgical sutures, and protective dressings. Every supply used
                during your home visit is logged automatically into your itemized invoice
                for clear, trustworthy pricing.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span>Sealed sterile dressings brought directly to your doorstep</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span>Clear itemized invoices with easy bank transfer slip upload</span>
                </li>
              </ul>
              <div className="pt-2">
                <Link
                  to="/triage"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-primary-700"
                >
                  <span>Book a Home Wound Visit</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 6 Core Clinical Services Grid */}
        <section className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                Complete Care Scope
              </span>
              <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                6 Core Clinical Services
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                Choose the support you need and submit a quick pre-visit triage request
                so our nursing team can review your symptoms promptly.
              </p>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {CLINICAL_SERVICES.map((service) => {
                const Icon = service.icon;
                return (
                  <article
                    key={service.title}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 shadow-sm flex flex-col justify-between transition hover:border-primary-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/70 dark:hover:border-primary-600 dark:hover:bg-slate-950"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="rounded-full bg-primary-50 px-3 py-1 text-[11px] font-bold text-primary-700 border border-primary-100 dark:bg-primary-900/40 dark:text-primary-300 dark:border-primary-800">
                          {service.category}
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
                        to="/triage"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-700"
                      >
                        <span>Request This Service</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom Urgent Triage & WhatsApp CTA Banner */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
          <div className="rounded-2xl bg-gradient-to-br from-primary-800 via-primary-700 to-primary-600 p-6 sm:p-10 text-white shadow-lg flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-50">
                <Activity className="h-4 w-4 text-emergency-200" />
                Need Immediate Wound Review?
              </div>
              <h2 className="mt-3 text-2xl sm:text-3xl font-bold">
                Start an Online Triage Request or Message Us Directly
              </h2>
              <p className="mt-2 text-sm sm:text-base text-primary-50/90 leading-relaxed">
                For urgent wound dressings, post-surgical checks, or home-visit scheduling
                in Boralesgamuwa and Colombo, open our Public Triage Gateway or reach our
                care desk on WhatsApp.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap gap-3 shrink-0">
              <Link
                to="/triage"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emergency-600 px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-emergency-700"
              >
                <Activity className="h-4 w-4" />
                <span>Open Public Triage Gateway</span>
              </Link>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-[#1ebe5d]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
      <WhatsAppFloatButton />
    </div>
  );
}
