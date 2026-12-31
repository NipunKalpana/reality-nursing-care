# Reality Nursing Care Center — Integrated Digital Clinical & Home Care Platform (v2.0.0)

An integrated MERN-stack clinical operations, wound-care tracking, and home-visit nursing platform built for **Reality Nursing Care Center** (Boralesgamuwa & Colombo District, Sri Lanka).

- **Live Production Website:** [https://realitynursingcare.live](https://realitynursingcare.live)
- **Production Backend API:** `https://reality-nursing-api.onrender.com/api`
- **API & Collaborator Specification:** [api_structure.md](./api_structure.md)
- **Project Architecture & History:** [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md)

---

## Overview & Problem Solved

Home-visit wound care and community nursing services traditionally rely on fragmented phone calls, paper dressing logs, and manual payment tracking—making it difficult to triage urgent wounds within clinical SLAs, prevent nurse double-bookings, track longitudinal wound healing, or reconcile medical consumables and invoices.

**Reality Nursing Care Center** unifies patients, SLNC-registered nursing officers, and clinic administrators on a single role-secured platform supporting urgent public triage, automated nurse dispatch, mobile bedside wound measurements with offline caching, inventory auto-deduction, and bank-transfer/POS settlement.

---

## Core Features & Modules

1. **Public Website Pages, Navigation & Theme System (v2.0.0)**
   - Dedicated public pages for **Home** (`/` → `LandingPage.jsx`), **About Us** (`/about` → `AboutPage.jsx`), **Services** (`/services` → `ServicesPage.jsx`), **Contact** (`/contact` → `ContactPage.jsx`), **Public Triage** (`/triage` → `PublicTriage.jsx`), and isolated **Sign In / Registration** (`/login` → `Login.jsx`).
   - Shared `PublicNavbar.jsx` (logo-only on phones `< 640px` to prevent truncated brand text, desktop text-only `Sign In` / `Create Account` buttons, and `MobileHeroMenuToggle` hamburger menu inside the hero), `PublicFooter.jsx` (`v2.0.0`, 3-column layout, 4-member credits, Araliya Mawatha Boralesgamuwa Google Maps `<iframe>` embed + direct map link), `WhatsAppFloatButton.jsx` (`+94716694497`), `ThemeContext.jsx` (`darkMode: 'class'` Light/Dark toggle persisted in `localStorage`), and `clinicInfo.js` (`SERVICE_AREAS`).
   - Six optimized clinical images in `frontend/public/images/` (`home-visit-hero.jpg`, `about-clinic.jpg`, `wound-care.jpg`, `post-op-care.jpg`, `triage-support.jpg`, `sterile-supplies.jpg`) with descriptive `alt` text, `loading="lazy"` below the fold, `decoding="async"`, and light/dark fallback contrast; zero em-dashes or en-dashes in `frontend/src/`.

2. **Public Wound Triage Gateway & Nested Follow-Ups (`/triage`)**
   - Unauthenticated emergency/home-care intake with optional wound photo upload (`.jpg`, `.jpeg`, `.png`, `.webp`, max `5MB`) and 15-minute SLA overdue flagging (`isOverdue`).
   - Nested follow-up wound cases (`parentCaseId` / `rootCaseId`) with automatic continuity-nurse suggestion on approval.
   - Secure public status lookup requiring both Triage Ticket ID and registered 10-digit Sri Lankan mobile number, plus public bank transfer slip upload.

3. **Public Nurse Recruitment & Onboarding**
   - Two-step Email OTP verification and multi-certificate upload (up to `5` `.pdf`/`.jpg`/`.png`/`.webp` files) directly from the public landing page (`/`).
   - Admin review table with certificate preview, one-click approval that generates a single-use `NRS-XXXX-XX` invite code and emails it to the applicant, and full nurse roster management (activate/suspend/delete).

4. **Authentication, Portal Isolation & Hardened Security**
   - Isolated **Patient**, **Nursing Officer**, and **Administrator** portals on `/login` enforcing `expectedRole` (`403` on cross-portal attempts) and `isActive` status checks.
   - Mandatory 2FA Email OTP for registration, login, and password reset (`OtpVerification` 10-minute TTL, CSPRNG `crypto.randomInt`, SHA-256 hashing, 60-second resend cooldown, and 5-attempt OTP lockout).
   - `HS256` JWT algorithm pinning, `helmet` security headers, `express-rate-limit`, `express-mongo-sanitize`, `Vary: Origin` CORS allowlisting, `1MB` JSON/URL-encoded body caps, strict extension + MIME validation (blocking `.svg`/`.html`), `VITE_API_BASE_URL` / `VITE_API_URL` fallback, `frontend/vercel.json` SPA rewrites, and a 10-minute frontend inactivity session guard.

5. **Booking & Nurse Assignment Grid**
   - Admin dispatch grid with workload counts, continuity-nurse pre-selection, and strict **±60-minute double-booking prevention** (`409 Conflict`).

6. **Clinical Wound Progress Tracker, Nurse Mobile View & Offline Sync**
   - Mobile-first (`393x852`) Nurse Field Portal (`/nurse`) for recording wound dimensions (`Surface Area = Length × Width`), clinical notes, wound photos, digital signatures, and consumables used.
   - `localStorage` offline queue (`reality_offline_wound_queue`) for areas with weak cellular connectivity, plus per-wound longitudinal Recharts healing charts and baseline reduction delta percentages.

7. **Dynamic Billing, Inventory Auto-Deduction & 80mm POS Settlement**
   - Atomic `InventoryItem` stock decrement (with rollback on error) and automated itemized `Invoice` generation (`clinicServiceFee = baseServiceCharge + consumablesTotal`, `totalAmount = clinicServiceFee + nurseRouteCharge`).
   - Configurable clinic bank details, patient/public bank transfer slip upload, Admin `"Verify & Mark Paid"` locking (`isPaidLock`), and `@media print` `80mm` thermal POS receipts.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 7, React Router 7, Tailwind CSS (`#0D9488` Deep Teal, `#DC2626` Crimson), Axios, Lucide React, Recharts |
| **Backend** | Node.js, Express 4, Mongoose 8, `jsonwebtoken` (`HS256`), `bcryptjs`, `helmet`, `express-rate-limit`, `express-mongo-sanitize`, `multer` |
| **Database & Storage** | MongoDB Atlas, Cloudinary (`multer-storage-cloudinary` with local `/uploads` fallback) |
| **Email Transport** | Resend / Brevo HTTPS Email APIs (port `443`) + Nodemailer SMTP (`smtp.zoho.com`) + console fallback |
| **Deployment** | Vercel (`realitynursingcare.live` with SPA rewrites) & Render (`reality-nursing-api.onrender.com`) |

---

## Local Setup Guide

### Prerequisites
- Node.js `v18+` (or `v20+`) and `npm`
- MongoDB Atlas connection string (`MONGO_URI`)

### 1. Clone the Repository
```bash
git clone <your-repo-url>
cd reality-nursing-care-live
```

### 2. Backend Setup (`backend/`)
```bash
cd backend
npm install
```

Create `backend/.env` (never commit `.env` to Git) using the variable names below:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=<your-mongodb-atlas-connection-string>
JWT_SECRET=<your-jwt-signing-secret>
JWT_EXPIRE=1d
CLIENT_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173

ADMIN_ACCESS_CODE=<your-admin-registration-code>
NURSE_ACCESS_CODE=<your-nurse-fallback-code>

# Optional Cloudinary (falls back to backend/uploads/ if omitted)
CLOUDINARY_CLOUD_NAME=<your-cloudinary-cloud-name>
CLOUDINARY_API_KEY=<your-cloudinary-api-key>
CLOUDINARY_API_SECRET=<your-cloudinary-api-secret>

# Preferred HTTPS Email API (port 443; falls back to console logs if unset)
RESEND_API_KEY=<your-resend-api-key>
BREVO_API_KEY=<your-brevo-api-key>
EMAIL_FROM="Reality Nursing Care Center <noreply@realitynursingcare.tech>"

# Optional SMTP fallback (blocked on Render Free Tier ports 465/587)
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Reality Nursing Care Center <noreply@realitynursingcare.tech>"
```

Start the backend server:
```bash
npm run dev
# Health check: http://localhost:5000/api/health
```

### 3. Frontend Setup (`frontend/`)
Open a new terminal:
```bash
cd frontend
npm install
```

Create `frontend/.env` (or copy `frontend/.env.example`):
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_API_URL=http://localhost:5000/api
```

Start the Vite dev server or verify a production build:
```bash
# Development server (http://localhost:5173)
npm run dev

# Production build check (Windows PowerShell)
npm.cmd run build
```

---

## Project Structure & API Reference

```text
reality-nursing-care-live/
├── README.md
├── api_structure.md              # Full API endpoint matrix, payloads, auth & SEO specs
├── PROJECT_CONTEXT.md            # Historical architecture log & final production state
├── backend/
│   ├── server.js                 # Express app, Helmet, CORS, sanitization & routes
│   ├── config/db.js              # MongoDB Atlas connection handler
│   ├── controllers/              # Auth, Triage, Appointments, Wounds, Inventory, Invoices, Settings
│   ├── middleware/               # JWT auth/RBAC, error normalization, rate limits, Multer/Cloudinary
│   ├── models/                   # 11 Mongoose schemas
│   ├── routes/                   # Express route modules under /api/*
│   └── utils/                    # emailService.js, otpHelper.js, nurseInviteHelper.js
└── frontend/
    ├── index.html                # SEO meta, OG tags, google-site-verification, <noscript> fallback
    ├── tailwind.config.js        # darkMode: 'class', primary (#0D9488) & emergency (#DC2626) palette
    ├── vercel.json               # SPA rewrite rules for Vercel
    ├── public/
    │   ├── favicon.png
    │   ├── robots.txt
    │   ├── sitemap.xml           # Lists /, /triage, /about, /services, /contact
    │   └── images/               # home-visit-hero, about-clinic, wound-care, post-op-care, triage-support, sterile-supplies
    └── src/
        ├── App.jsx               # ThemeProvider, AuthProvider, Public & ProtectedRoute routing
        ├── api/axiosClient.js    # VITE_API_BASE_URL / VITE_API_URL normalization, JWT & 401 interceptors
        ├── constants/clinicInfo.js
        ├── context/              # AuthContext.jsx, ThemeContext.jsx
        ├── layouts/AdminLayout.jsx
        ├── components/           # PublicNavbar, PublicFooter, WhatsAppFloatButton, BrandLogo, NurseRecruitmentModal, BillingPosPanel, etc.
        └── pages/                # LandingPage, AboutPage, ServicesPage, ContactPage, Login, PublicTriage, PatientPortal, NurseMobileView, AdminDashboard
```

For full request/response schemas, query parameters, multipart field names, and HTTP error codes, see **[api_structure.md](./api_structure.md)**.

---

## Clinic Details & Emergency Notice

- **Clinic Name:** Reality Nursing Care Center
- **Primary Base:** Boralesgamuwa, Sri Lanka
- **Service Areas (Colombo District & Suburbs):** Boralesgamuwa, Maharagama, Nugegoda, Dehiwala-Mount Lavinia, Piliyandala, Ratmalana, Pannipitiya, Colombo 01–15, Rajagiriya, Battaramulla, Nawala, Kotte (Sri Jayawardenepura Kotte), Kohuwala, Kottawa, Homagama, Malabe, Moratuwa, Kesbewa.
- **Core Clinical Services:**
  - Diabetic Wound Care & Dressing
  - Post-Operative Nursing Care
  - Home Visit Nursing
  - Suture Removal
  - Vascular Ulcer Management & Wound Assessment
  - Digital Patient Triage & Pre-Visit Assessment (`/triage`)
- **Operating Hours:** 24-Hour Listing / Mon–Sun Home Visit & In-Center Support
- **Official Email:** `noreply@realitynursingcare.tech`
- **WhatsApp Direct Chat:** `+94716694497` (`https://wa.me/94716694497`)
- **Location Map:** Boralesgamuwa (Araliya Mawatha embed in footer & [Google Maps](https://maps.app.goo.gl/VSF2PNc7Gn1oFsTk6))

> **Emergency Notice:** *For life-threatening medical emergencies, please call 1990 Suwa Seriya ambulance services immediately rather than waiting for an online triage response.*

---

## Git Branches, Deployment & Collaboration Workflow

- **Branch Structure:**
  - `main`: Production branch auto-deployed to Vercel (`https://realitynursingcare.live`) and Render (`https://reality-nursing-api.onrender.com/api`).
  - `feat/public-pages`: Feature branch for v2.0.0 public pages (`/about`, `/services`, `/contact`), light/dark theme, WhatsApp widget, and accessibility/responsive polish.
  - `v1.0.0-backup-main`: Pre-v2.0.0 backup snapshot of `main`.
- **Collaboration Rules:**
  1. **Never push directly to `main`.** Create or work on a feature branch and open a Pull Request (PR) for review.
  2. **Protect Critical Configuration & Routes:**
     - Do not modify existing backend APIs (`backend/`) or existing routes (`/`, `/triage`, `/login`, `/patient`, `/nurse`, `/admin`) in `frontend/src/App.jsx`.
     - Do not remove or alter `google-site-verification`, `<link rel="canonical" href="https://realitynursingcare.live/" />`, or `<noscript>` content in `frontend/index.html`.
     - Preserve `frontend/vercel.json` SPA rewrites and keep `/`, `/triage`, `/about`, `/services`, and `/contact` in `frontend/public/sitemap.xml`.
  3. **Verify Before Opening a PR:** Run `npm.cmd run build` inside `frontend/` and ensure zero build errors.

---

## Team & Credits

**Saegis Campus — Semester 03 Group Project**
- R.A.I. Rajapaksha
- Nipun Kalpana Dissanayake
- M.M.D.T. Bandara
- V.R.A. Samaranayake
