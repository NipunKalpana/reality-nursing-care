# Reality Nursing Care Center — Integrated Digital Clinical & Home Care Platform

An integrated MERN-stack clinical operations, wound-care tracking, and home-visit nursing platform built for **Reality Nursing Care Center** (Boralesgamuwa & Colombo District, Sri Lanka).

- **Live Production Website:** [https://realitynursingcare.live](https://realitynursingcare.live)
- **Production Backend API:** `https://reality-nursing-api.onrender.com/api`
- **API & Collaborator Specification:** [api_structure.md](./api_structure.md)

---

## Overview & Problem Solved

Home-visit wound care and community nursing services traditionally rely on fragmented phone calls, paper dressing logs, and manual payment tracking—making it difficult to triage urgent wounds within clinical SLAs, prevent nurse double-bookings, track longitudinal wound healing, or reconcile medical consumables and invoices.

**Reality Nursing Care Center** unifies patients, SLNC-registered nursing officers, and clinic administrators on a single role-secured platform supporting urgent public triage, automated nurse dispatch, mobile bedside wound measurements with offline caching, inventory auto-deduction, and bank-transfer/POS settlement.

---

## Core Features & Modules

1. **Public Wound Triage Gateway & Nested Follow-Ups (`/triage`)**
   - Unauthenticated emergency/home-care intake with optional wound photo upload (`.jpg`, `.jpeg`, `.png`, `.webp`, max `5MB`) and 15-minute SLA overdue flagging (`isOverdue`).
   - Nested follow-up wound cases (`parentCaseId` / `rootCaseId`) with automatic continuity-nurse suggestion on approval.
   - Secure public status lookup requiring both Triage Ticket ID and registered 10-digit Sri Lankan mobile number, plus public bank transfer slip upload.

2. **Public Nurse Recruitment & Onboarding**
   - Two-step Email OTP verification and multi-certificate upload (up to `5` `.pdf`/`.jpg`/`.png`/`.webp` files) directly from the public landing page (`/`).
   - Admin review table with certificate preview, one-click approval that generates a single-use `NRS-XXXX-XX` invite code and emails it to the applicant, and full nurse roster management (activate/suspend/delete).

3. **Authentication, Portal Isolation & Hardened Security**
   - Isolated **Patient**, **Nursing Officer**, and **Administrator** portals on `/login` enforcing `expectedRole` (`403` on cross-portal attempts) and `isActive` status checks.
   - Mandatory 2FA Email OTP for registration, login, and password reset (`OtpVerification` 10-minute TTL, CSPRNG `crypto.randomInt`, SHA-256 hashing, 60-second resend cooldown, and 5-attempt lockout).
   - `HS256` JWT algorithm pinning, `helmet`, `express-rate-limit`, `express-mongo-sanitize`, `Vary: Origin` CORS allowlisting, `1MB` JSON/URL-encoded body caps, strict extension + MIME validation (blocking `.svg`/`.html`), and a 10-minute frontend inactivity session guard.

4. **Booking & Nurse Assignment Grid**
   - Admin dispatch grid with workload counts, continuity-nurse pre-selection, and strict **±60-minute double-booking prevention** (`409 Conflict`).

5. **Clinical Wound Progress Tracker, Nurse Mobile View & Offline Sync**
   - Mobile-first (`393x852`) Nurse Field Portal (`/nurse`) for recording wound dimensions (`Surface Area = Length × Width`), clinical notes, wound photos, digital signatures, and consumables used.
   - `localStorage` offline queue (`reality_offline_wound_queue`) for areas with weak cellular connectivity, plus per-wound longitudinal Recharts healing charts and baseline reduction delta percentages.

6. **Dynamic Billing, Inventory Auto-Deduction & 80mm POS Settlement**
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
    ├── index.html                # SEO meta, OG tags, verification, <noscript> fallback
    ├── vercel.json               # SPA rewrite rules for Vercel
    ├── public/                   # favicon.png, robots.txt, sitemap.xml
    └── src/
        ├── App.jsx               # Public & ProtectedRoute routing
        ├── api/axiosClient.js    # Base URL normalization, JWT & 401 interceptors
        ├── context/AuthContext.jsx
        ├── layouts/AdminLayout.jsx
        ├── components/           # BrandLogo, NurseRecruitmentModal, BillingPosPanel, etc.
        └── pages/                # LandingPage, Login, PublicTriage, PatientPortal, NurseMobileView, AdminDashboard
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
- **WhatsApp / Phone Placeholder:** `https://wa.me/947XXXXXXXX` *(configured via constant/env before production release)*

> **Emergency Notice:** *For life-threatening medical emergencies, please call 1990 Suwa Seriya ambulance services immediately rather than waiting for an online triage response.*

---

## Collaboration & Git Workflow

1. **Never push directly to `main`.** Always create a feature branch (e.g., `git checkout -b feat/public-pages`) and open a Pull Request (PR) for review.
2. **Protect Critical Configuration & Routes:**
   - Do not modify existing backend APIs (`backend/`) or existing routes (`/`, `/triage`, `/login`, `/patient`, `/nurse`, `/admin`) in `frontend/src/App.jsx`.
   - Do not remove or alter `google-site-verification`, `<link rel="canonical" href="https://realitynursingcare.live/" />`, or `<noscript>` content in `frontend/index.html`.
   - Preserve `frontend/vercel.json` SPA rewrites and keep `/` and `/triage` in `frontend/public/sitemap.xml` (appending `/about`, `/services`, `/contact` when added).
3. **Verify Before Opening a PR:** Run `npm.cmd run build` inside `frontend/` and ensure zero build errors.

---

## Team & Credits

**Saegis Campus — Semester 03 Group Project**
- R.A.I. Rajapaksha
- Nipun Kalpana Dissanayake
- M.M.D.T. Bandara
- V.R.A. Samaranayake
