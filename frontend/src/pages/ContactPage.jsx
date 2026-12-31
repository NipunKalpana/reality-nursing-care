import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  PhoneCall,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import PublicFooter from '../components/PublicFooter';
import PublicNavbar, { MobileHeroMenuToggle } from '../components/PublicNavbar';
import WhatsAppFloatButton from '../components/WhatsAppFloatButton';
import { SERVICE_AREAS } from '../constants/clinicInfo';

const WHATSAPP_URL = 'https://wa.me/94716694497';
const WHATSAPP_NUMBER_DISPLAY = '+94716694497';
const OFFICIAL_EMAIL = 'noreply@realitynursingcare.tech';

export default function ContactPage() {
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
              Contact Our Home Care &amp; Wound Triage Desk
            </h1>
            <p className="mt-3 max-w-2xl text-sm sm:text-base text-primary-50/95 leading-relaxed">
              Reach Reality Nursing Care Center directly on WhatsApp, send an email, or
              submit an urgent wound assessment online for Boralesgamuwa and Colombo
              suburbs.
            </p>
          </div>
        </section>

        {/* Contact Details Grid */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16 space-y-8">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {/* Card 1: WhatsApp Direct Chat */}
            <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm flex flex-col justify-between dark:border-emerald-900/60 dark:bg-slate-900">
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">
                  WhatsApp Direct Chat
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Message our care coordination team for home-visit scheduling questions,
                  follow-up inquiries, and general wound care support.
                </p>
                <p className="mt-4 font-mono text-base font-bold text-slate-900 dark:text-slate-100">
                  {WHATSAPP_NUMBER_DISPLAY}
                </p>
              </div>

              <div className="mt-6">
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1ebe5d]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Chat on WhatsApp</span>
                </a>
              </div>
            </div>

            {/* Card 2: Email */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-400">
                  <Mail className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">
                  Email Support
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Write to our official clinic inbox for documentation inquiries,
                  nurse onboarding notices, and portal support.
                </p>
                <p className="mt-4 break-all font-mono text-sm font-bold text-primary-700 dark:text-primary-400">
                  {OFFICIAL_EMAIL}
                </p>
              </div>

              <div className="mt-6">
                <a
                  href={`mailto:${OFFICIAL_EMAIL}`}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-primary-600 hover:text-primary-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-primary-400 dark:hover:text-primary-300"
                >
                  <Mail className="h-4 w-4" />
                  <span>Send Email</span>
                </a>
              </div>
            </div>

            {/* Card 3: Operating Hours */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between md:col-span-2 lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-400">
                  <Clock className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">
                  Operating Hours
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Online triage intake is open around the clock, backed by scheduled
                  home visits and center care seven days a week.
                </p>
                <div className="mt-4 rounded-xl border border-primary-100 bg-primary-50/70 px-4 py-3 text-sm font-semibold text-primary-900 dark:border-primary-800 dark:bg-primary-900/30 dark:text-primary-200">
                  24-Hour Listing / Mon to Sun Home Visit &amp; In-Center Support
                </div>
              </div>

              <div className="mt-6">
                <Link
                  to="/triage"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-primary-700"
                >
                  <Activity className="h-4 w-4" />
                  <span>Open Public Triage Gateway</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* Service Coverage Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
                <MapPin className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Service Coverage: Boralesgamuwa &amp; Colombo Suburbs, Sri Lanka
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Our home-visit nurses serve families across the following areas:
                </p>
              </div>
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

          {/* Emergency Notice Card */}
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 sm:p-7 text-red-900 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-100">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emergency-600 text-white shadow-sm">
                  <PhoneCall className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-red-900 dark:text-red-200">
                    Medical Emergency Notice
                  </h2>
                  <p className="mt-1 text-sm text-red-900/90 dark:text-red-100 leading-relaxed">
                    For life-threatening medical emergencies, please call{' '}
                    <strong className="font-bold dark:text-red-200">1990 Suwa Seriya</strong>{' '}
                    ambulance services immediately rather than waiting for an online
                    triage response.
                  </p>
                </div>
              </div>

              <Link
                to="/triage"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emergency-600 px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:bg-emergency-700"
              >
                <Activity className="h-4 w-4" />
                <span>Non-Emergency Wound Triage</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
      <WhatsAppFloatButton />
    </div>
  );
}
