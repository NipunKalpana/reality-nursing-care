import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Activity, LogIn, Menu, Moon, Sun, UserPlus, X } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getRoleDashboardPath, useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export const PUBLIC_NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'About Us', to: '/about' },
  { label: 'Services', to: '/services' },
  { label: 'Contact', to: '/contact' },
];

const MOBILE_DRAWER_LINKS = [
  ...PUBLIC_NAV_LINKS,
  { label: 'Public Triage', to: '/triage', isUrgent: true },
];

const isLinkActive = (pathname, targetPath) => {
  if (targetPath === '/') {
    return pathname === '/';
  }
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
};

/**
 * Mobile-only hamburger navigation control designed to sit inside the emerald/teal
 * hero background, directly below the white top bar and above the brand pill badge.
 */
export function MobileHeroMenuToggle({ className = '' }) {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  return (
    <div className={`md:hidden ${className}`.trim()}>
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-controls="mobile-hero-nav-drawer"
        aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        className="inline-flex items-center justify-center rounded-xl border border-white/25 bg-white/15 p-2.5 text-white shadow-sm backdrop-blur-sm transition hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white/60"
      >
        {menuOpen ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}
      </button>

      {menuOpen && (
        <nav
          id="mobile-hero-nav-drawer"
          aria-label="Mobile Public Navigation"
          className="mt-2.5 w-full max-w-xs rounded-2xl border border-white/20 bg-white dark:border-slate-700 dark:bg-slate-900 p-2 text-slate-800 dark:text-slate-100 shadow-xl transition-all"
        >
          <ul className="space-y-1">
            {MOBILE_DRAWER_LINKS.map((item) => {
              const active = isLinkActive(pathname, item.to);
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      item.isUrgent
                        ? active
                          ? 'bg-emergency-600 text-white'
                          : 'bg-emergency-50 text-emergency-700 hover:bg-emergency-100 dark:bg-emergency-950/60 dark:text-emergency-300 dark:hover:bg-emergency-900/60'
                        : active
                          ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-primary-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-primary-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {item.isUrgent && <Activity className="h-4 w-4 shrink-0" />}
                      {item.label}
                    </span>
                    {active && !item.isUrgent && (
                      <span className="h-2 w-2 rounded-full bg-primary-600 dark:bg-primary-400" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

export default function PublicNavbar() {
  const { pathname } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-3 px-4 py-3 sm:px-8">
        {/* Left: Brand Logo & Name */}
        <Link to="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <BrandLogo sizeClass="h-8 w-8 sm:h-10 sm:w-10" />
          <div className="hidden sm:block min-w-0">
            <p className="truncate text-xs sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              Reality Nursing Care Center
            </p>
            <p className="text-xs font-medium text-primary-700 dark:text-primary-400">
              Clinical Home &amp; Center Wound Care
            </p>
          </div>
        </Link>

        {/* Center (Desktop md+): Navigation Links */}
        <nav
          aria-label="Primary Public Navigation"
          className="hidden md:flex items-center gap-1 lg:gap-2"
        >
          {PUBLIC_NAV_LINKS.map((link) => {
            const active = isLinkActive(pathname, link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                aria-current={active ? 'page' : undefined}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-primary-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-primary-300'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Theme Toggle + Separate Sign In & Create Account Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 sm:p-2 text-slate-600 transition hover:border-primary-500 hover:text-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-primary-400 dark:hover:text-primary-300 dark:focus:ring-offset-slate-900"
          >
            {isDark ? (
              <Sun className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            )}
          </button>

          {isAuthenticated && user?.role ? (
            <Link
              to={getRoleDashboardPath(user.role)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-2 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
            >
              <LogIn className="h-3.5 w-3.5 md:hidden shrink-0" />
              <span>Open {user.role} Portal</span>
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 transition hover:border-primary-600 hover:text-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-primary-400 dark:hover:text-primary-300 dark:focus:ring-offset-slate-900"
              >
                <LogIn className="hidden sm:inline md:hidden h-4 w-4 shrink-0" />
                <span>Sign In</span>
              </Link>
              <Link
                to="/login?mode=register"
                className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-2.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
              >
                <UserPlus className="hidden sm:inline md:hidden h-4 w-4 shrink-0" />
                <span>Create Account</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
