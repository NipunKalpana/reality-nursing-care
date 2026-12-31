import { Link } from 'react-router-dom';
import { ExternalLink, Mail, MapPin, MessageCircle, PhoneCall } from 'lucide-react';
import BrandLogo from './BrandLogo';

const WHATSAPP_URL = 'https://wa.me/94716694497';
const WHATSAPP_DISPLAY = '+94716694497';
const OFFICIAL_EMAIL = 'noreply@realitynursingcare.tech';
const GOOGLE_MAPS_EMBED_URL =
  'https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d3961.4151876639207!2d79.9130679!3d6.8407256!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3ae25a9bf550d16b%3A0x89d2319cabc99087!2sAraliya%20Mawatha%2C%20Boralesgamuwa!5e0!3m2!1sen!2slk!4v1798735645969!5m2!1sen!2slk';
const GOOGLE_MAPS_DIRECT_URL = 'https://maps.app.goo.gl/VSF2PNc7Gn1oFsTk6';

const QUICK_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'About Us', to: '/about' },
  { label: 'Services', to: '/services' },
  { label: 'Contact', to: '/contact' },
  { label: 'Public Triage', to: '/triage', isUrgent: true },
  { label: 'Sign In', to: '/login' },
  { label: 'Create Account', to: '/login?mode=register' },
];

export default function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
        {/* 3-Column Footer Grid */}
        <div className="grid gap-10 md:grid-cols-3">
          {/* Column 1: Brand & Location */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <BrandLogo sizeClass="h-10 w-10" />
              <div>
                <p className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  Reality Nursing Care Center
                </p>
                <p className="text-xs font-semibold text-primary-700 dark:text-primary-400">
                  Home Visit &amp; Clinical Wound Care
                </p>
              </div>
            </Link>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Specialized home-visit wound care, diabetic wound dressing, post-operative
              nursing, and rapid digital patient triage delivered by registered nursing
              officers.
            </p>

            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <MapPin className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" />
              <span>Boralesgamuwa &amp; Colombo Suburbs, Sri Lanka</span>
            </div>

            <div className="space-y-2 pt-1">
              <iframe
                title="Reality Nursing Care Center - Boralesgamuwa Location Map"
                src={GOOGLE_MAPS_EMBED_URL}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-32 w-full rounded-xl border border-slate-200 dark:border-slate-700"
              />
              <a
                href={GOOGLE_MAPS_DIRECT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 transition hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span>Open in Google Maps</span>
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Quick Links
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
              {QUICK_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className={`font-medium transition ${
                      item.isUrgent
                        ? 'text-emergency-600 hover:text-emergency-700 dark:text-emergency-400 dark:hover:text-emergency-300 font-semibold'
                        : 'text-slate-600 hover:text-primary-700 dark:text-slate-300 dark:hover:text-primary-300'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Contact & Emergency Notice */}
          <div className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Contact &amp; Emergency Support
            </h2>

            <div className="space-y-2.5 text-sm">
              <a
                href={`mailto:${OFFICIAL_EMAIL}`}
                className="flex items-center gap-2.5 font-medium text-slate-700 transition hover:text-primary-700 dark:text-slate-200 dark:hover:text-primary-300"
              >
                <Mail className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" />
                <span className="truncate">{OFFICIAL_EMAIL}</span>
              </a>

              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 font-medium text-slate-700 transition hover:text-primary-700 dark:text-slate-200 dark:hover:text-primary-300"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>WhatsApp: {WHATSAPP_DISPLAY}</span>
              </a>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-900 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-100">
              <div className="flex items-start gap-2">
                <PhoneCall className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
                <p>
                  For life-threatening medical emergencies, please call{' '}
                  <strong className="font-bold dark:text-red-200">1990 Suwa Seriya</strong>{' '}
                  ambulance services immediately rather than waiting for an online triage
                  response.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Horizontal Strip */}
        <div className="mt-10 border-t border-slate-200 pt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              v2.0.0
            </span>
            <span>|</span>
            <span>&copy; 2026 Reality Nursing Care Center. All rights reserved.</span>
          </div>

          <p className="text-slate-500 dark:text-slate-400">
            Created by: R.A.I. Rajapaksha &bull; Nipun Kalpana Dissanayake &bull;
            M.M.D.T. Bandara &bull; V.R.A. Samaranayake
          </p>
        </div>
      </div>
    </footer>
  );
}
