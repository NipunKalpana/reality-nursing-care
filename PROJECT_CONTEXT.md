---

# Technical Handoff Summary — Reality Nursing Care Platform

## 1. Project Overview & Key Architectural Decisions
The MERN platform is implemented with MVC separation on the backend, JSDoc-documented controllers/middleware, centralized HTTP error handling, Role-Based Access Control (RBAC), and a Deep Teal (`#0D9488`) / Emergency Crimson (`#DC2626`) clinical UI with zero internal `SRS`/`REQ-` tags in `frontend/src/`.

1. **Authentication, Portal Isolation, 2FA OTP & Password Reset:**
   - **Three isolated portals** on `/login` (`Patient`, `Nurse`, `Admin`) in [Login.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/pages/Login.jsx). Login and Forgot Password enforce `expectedRole`, rejecting cross-portal attempts with HTTP `403`.
   - **Email OTP 2FA & Registration Verification:**
     - Registration uses `POST /api/auth/register/send-otp` → `POST /api/auth/register/verify-otp` (`OtpVerification` 10-minute TTL, SHA-256 hashed 6-digit OTP, deferred `pendingPayload`). Patient registration auto-links prior `TriageTicket` and `Appointment` records matching `mobileNumber`. Direct `POST /api/auth/register` also remains intact.
     - Login uses `POST /api/auth/login` (verifies password, `isActive`, and `expectedRole`, returns `{ requiresOtp: true, email, role }`) → `POST /api/auth/login/verify-otp` (issues JWT).
     - Forgot Password uses `POST /api/auth/forgot-password/send-otp` → `POST /api/auth/forgot-password/reset` (hashes `newPassword` via `User` model `bcryptjs` 12-round hook and invalidates OTPs).
   - **Onboarding Access Controls:**
     - **Admin registration** requires `ADMIN_ACCESS_CODE` (`backend/.env`).
     - **Nurse registration** requires an active one-time `NurseInviteCode` (`NRS-XXXX-XX`, atomically marked `Used` on redemption) plus `registrationNumber` (SLNC ID) and `currentRegion`.
   - **Nurse Lifecycle Management:** Admins can view all `Nurse` accounts, toggle `isActive` (`Active` ↔ `Suspended`, blocking login with `403`), and delete Nurse accounts (resetting uncompleted appointments to `Unassigned`).
   - **Frontend Session Security:** JWT Bearer interceptor with `401` auto-logout in [axiosClient.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/api/axiosClient.js) and a 10-minute (`600,000 ms`) inactivity auto-logout timer in [AuthContext.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/context/AuthContext.jsx).

2. **Transactional Email Service (`.tech` Custom Domain SMTP):**
   - Implemented in [emailService.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/utils/emailService.js) using `nodemailer` and `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` (`"Reality Nursing Care Center"` default sender name).
   - Exports `sendNurseInviteEmail(toEmail, nurseName, inviteCode)` and `sendOtpEmail(toEmail, userName, otpCode, purpose)` with Deep Teal HTML templates and safe console-logging fallback if SMTP credentials are unconfigured or unreachable.

3. **Public Nurse Recruitment Application & Automated Approval Email Flow:**
   - Landing page ([Login.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/pages/Login.jsx)) displays an **"Apply as a Registered Nursing Officer"** card between the trust badges and the **Urgent Wound Intake** CTA, opening an application modal with certificate upload (`.pdf`, `.jpg`, `.jpeg`, `.png`, max `5MB`).
   - Admin **Nurse Codes** tab ([NurseInviteCodesPanel.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/components/NurseInviteCodesPanel.jsx)) includes a **Nurse Applications** review table, **View Certificate** modal ([DocumentPreviewModal.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/components/DocumentPreviewModal.jsx)), **Approve & Email Invite Code** (auto-generates `NRS-XXXX-XX` via [nurseInviteHelper.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/utils/nurseInviteHelper.js) and emails it), and **Reject**.

4. **Public Triage, Nested Follow-Ups, Booking Grid & Nurse Wound Tracking:**
   - Public triage (`/triage`, [PublicTriage.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/pages/PublicTriage.jsx)) supports optional wound photos (`.jpg`/`.jpeg`/`.png`, max `5MB`), photo preview, status lookup by Ticket ID or Mobile Number, and `>15 min` `isOverdue` SLA alerts.
   - Follow-up cases link `parentCaseId` / `rootCaseId`, inherit `woundLabel`, and auto-suggest the previous nurse on approval.
   - Nurse assignment enforces a ±60-minute double-booking guard (`409 Conflict`).
   - Nurse mobile view (`/nurse`, [NurseMobileView.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/pages/NurseMobileView.jsx)) computes `Surface Area = Length × Width`, decrements `InventoryItem` stock, plots Recharts healing charts ([WoundHealingChart.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/components/WoundHealingChart.jsx)), and queues offline submissions in `localStorage` (`reality_offline_wound_queue`).

5. **Dynamic Billing, 80mm POS Slip & Bank Transfer Slip Workflow:**
   - Admin configures `baseServiceCharge` (`BillingSettings`) and **Clinic Bank Details** (`ClinicSettings` singleton: `bankName`, `accountName`, `accountNumber`, `branchName`, `paymentInstructions`) in [BillingPosPanel.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/components/BillingPosPanel.jsx).
   - Invoices compute `clinicServiceFee = baseServiceCharge + consumablesTotal` and `totalAmount = clinicServiceFee + nurseRouteCharge`, and track `paymentMethod` (`'Cash' | 'Bank Transfer'`), `paymentStatus` (`'Unpaid' | 'Slip Uploaded' | 'Paid'`), `paymentSlipUrl`, `transferReference`, `slipUploadedAt`, and `isPaidLock`.
   - Both logged-in patients ([PatientPortal.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/pages/PatientPortal.jsx)) and unauthenticated triage callers ([PublicTriage.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/pages/PublicTriage.jsx) status lookup) can open [BankTransferModal.jsx](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/src/components/BankTransferModal.jsx), copy the account number, and upload a bank slip (`.pdf/.jpg/.jpeg/.png`).
   - Admin POS Ledger displays `"Slip Uploaded"` badges, a **"View Slip"** preview modal, **"Verify & Mark Paid"** settlement locking, and an `@media print` `80mm` thermal POS receipt.

---

## 2. Folder Structure

```text
reality-nursing-care-platform/
├── PROJECT_CONTEXT.md
├── backend/
│   ├── .env                         # Active environment config (MONGO_URI + Zoho .tech SMTP)
│   ├── .env.example                 # Template env vars (PORT, MONGO_URI, JWT, access codes)
│   ├── package.json
│   ├── server.js                    # Express app & startServer()
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── appointmentController.js
│   │   ├── authController.js
│   │   ├── billingSettingsController.js
│   │   ├── clinicSettingsController.js
│   │   ├── inventoryController.js
│   │   ├── invoiceController.js
│   │   ├── nurseApplicationController.js
│   │   ├── triageController.js
│   │   └── woundController.js
│   ├── middleware/
│   │   ├── authMiddleware.js        # protect + authorizeRoles(...roles)
│   │   ├── errorMiddleware.js       # notFound + errorHandler
│   │   └── uploadMiddleware.js      # uploadWoundPhoto, uploadNurseCertificate, uploadPaymentSlip
│   ├── models/
│   │   ├── Appointment.js
│   │   ├── BillingSettings.js
│   │   ├── ClinicSettings.js
│   │   ├── InventoryItem.js
│   │   ├── Invoice.js
│   │   ├── NurseApplication.js
│   │   ├── NurseInviteCode.js
│   │   ├── OtpVerification.js
│   │   ├── TriageTicket.js
│   │   ├── User.js
│   │   └── WoundAssessment.js
│   ├── routes/
│   │   ├── appointmentRoutes.js
│   │   ├── authRoutes.js
│   │   ├── billingRoutes.js
│   │   ├── inventoryRoutes.js
│   │   ├── invoiceRoutes.js
│   │   ├── nurseApplicationRoutes.js
│   │   ├── settingsRoutes.js
│   │   ├── triageRoutes.js
│   │   └── woundRoutes.js
│   ├── utils/
│   │   ├── emailService.js
│   │   └── nurseInviteHelper.js
│   └── uploads/                     # Served statically at /uploads
└── frontend/
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── index.css
        ├── main.jsx
        ├── api/
        │   └── axiosClient.js
        ├── components/
        │   ├── BankTransferModal.jsx
        │   ├── BillingPosPanel.jsx
        │   ├── BookingNurseGrid.jsx
        │   ├── DocumentPreviewModal.jsx
        │   ├── InventoryManagement.jsx
        │   ├── NurseInviteCodesPanel.jsx
        │   ├── ProtectedRoute.jsx
        │   └── WoundHealingChart.jsx
        ├── context/
        │   └── AuthContext.jsx
        ├── layouts/
        │   └── AdminLayout.jsx
        └── pages/
            ├── AdminDashboard.jsx
            ├── Login.jsx
            ├── NurseMobileView.jsx
            ├── PatientPortal.jsx
            └── PublicTriage.jsx
```

---

## 3. Tech Stack & Environment Notes
- **OS & Shell:** Windows (PowerShell 5.1 — use `npm.cmd` / `npx.cmd` instead of `npm` if execution policy blocks `.ps1` shims; use `;` instead of `&&`).
- **Backend ([backend/package.json](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/package.json)):**
  - `express` `^4.21.2`, `mongoose` `^8.9.5`, `dotenv` `^16.4.7`, `cors` `^2.8.5`, `bcryptjs` `^2.4.3`, `jsonwebtoken` `^9.0.2`, `multer` `^2.5.0`, `nodemailer` `^10.6.7`, `nodemon` `^3.1.9` (`dev`).
  - Scripts: `npm.cmd start` (`node server.js`), `npm.cmd run dev` (`nodemon server.js`).
- **Frontend ([frontend/package.json](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/frontend/package.json)):**
  - `react` `^18.3.1`, `react-dom` `^18.3.1`, `react-router-dom` `^7.1.1`, `axios` `^1.7.9`, `lucide-react` `^0.469.0`, `recharts` `^3.11.3`.
  - Tooling: `vite` `^7.3.8`, `@vitejs/plugin-react` `^4.3.4`, `tailwindcss` `^3.4.17`, `autoprefixer` `^10.4.20`, `postcss` `^8.4.49`, `rollup` `npm:@rollup/wasm-node@^4.71.0` (Windows WASM workaround).
- **Tailwind Theme:** `primary` (`#0D9488`, shades `50`–`900`), `emergency` (`#DC2626`, shades `50`–`700`), `fontFamily.sans` (`Inter`).

---

## 4. Database Setup & Mongoose Models
- **MongoDB:** Mongoose 8 via [db.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/config/db.js) (`serverSelectionTimeoutMS: 5000`; returns `503` from controllers if disconnected).
- **Configured `backend/.env` Keys:**
  - `PORT=5000`
  - `MONGO_URI` (MongoDB Atlas replica set for `reality_nursing_db`)
  - `JWT_SECRET`, `JWT_EXPIRE=1d`
  - `ADMIN_ACCESS_CODE`, `NURSE_ACCESS_CODE` (legacy env key; live Nurse onboarding uses DB `NurseInviteCode`)
  - `SMTP_HOST=smtp.zoho.com`, `SMTP_PORT=465`, `SMTP_USER=noreply@realitynursingcare.tech`, `SMTP_PASS`, `SMTP_FROM="Reality Nursing Care Center <noreply@realitynursingcare.tech>"`
- **Models (`backend/models/`):**
  - `User` (`name`, `email`, `password` [12-round bcryptjs], `role`: `'Admin' | 'Nurse' | 'Patient'`, `registrationNumber`, `currentRegion`, `mobileNumber`, `homeAddress`, `isActive`)
  - `OtpVerification` (`email`, `otpHash`, `purpose`: `'register' | 'login' | 'reset'`, `role`, `pendingPayload`, `expiresAt` TTL 10 min)
  - `NurseApplication` (`fullName`, `email`, `mobileNumber`, `slmcNumber`, `qualifications`, `certificateUrl`, `status`: `'Pending' | 'Approved' | 'Rejected'`, `generatedInviteCode`, `reviewedBy`, `reviewedAt`)
  - `NurseInviteCode` (`code` `NRS-XXXX-XX`, `assignedNote`, `status`: `'Active' | 'Used' | 'Revoked'`, `createdBy`, `usedBy`, `usedAt`)
  - `TriageTicket` (`patientName`, `mobileNumber`, `homeAddress`, `description`, `initialWoundPhotoUrl`, `status`, `convertedPatientId`, `parentCaseId`, `woundLabel`, `isFollowUp`, virtual `isOverdue`)
  - `Appointment` (`patientId`, `triageTicketId`, `rootCaseId`, `woundLabel`, `assignedNurseId`, `suggestedNurseId`, `appointmentDateTime`, `visitType`, `status`, `routeRegion`, `notes`)
  - `WoundAssessment` (`appointmentId`, `rootCaseId`, `woundLabel`, `patientId`, `nurseId`, `length`, `width`, `surfaceArea`, `woundPhotoUrl`, `clinicalNotes`, `digitalSignature`, `recordedAt`)
  - `InventoryItem` (`itemName`, `sku`, `unit`, `globalStockCount`, `safetyThresholdLimit`, `unitPrice`, virtual `isLowStock`)
  - `BillingSettings` (singleton `GLOBAL_BILLING`, `baseServiceCharge` default `1500`)
  - `ClinicSettings` (singleton `GLOBAL_CLINIC`, `bankName`, `accountName`, `accountNumber`, `branchName`, `paymentInstructions`)
  - `Invoice` (`invoiceNumber`, `appointmentId`, `patientId`, `baseServiceCharge`, `consumablesTotal`, `clinicServiceFee`, `nurseRouteCharge`, `consumablesUsed[]`, `totalAmount`, `paymentMethod`, `paymentStatus`, `paymentSlipUrl`, `transferReference`, `slipUploadedAt`, `isPaidLock`, `paidAt`)

---

## 5. Complete API Endpoint Reference
Base URL: `http://localhost:5000/api` (`VITE_API_BASE_URL` fallback). Static files: `/uploads/*`.

- **Health:** `GET /api/health`
- **Auth & Staff ([authRoutes.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/routes/authRoutes.js)):**
  - `POST /api/auth/register` (direct legacy/API registration)
  - `POST /api/auth/register/send-otp` & `POST /api/auth/register/verify-otp`
  - `POST /api/auth/login` (returns `{ requiresOtp: true, email, role }`) & `POST /api/auth/login/verify-otp`
  - `POST /api/auth/forgot-password/send-otp` & `POST /api/auth/forgot-password/reset`
  - `GET /api/auth/me` (`protect`)
  - `POST /api/auth/seed`
  - `POST /api/auth/nurse-codes`, `GET /api/auth/nurse-codes`, `PATCH /api/auth/nurse-codes/:id/revoke` (Admin)
  - `GET /api/auth/nurses`, `PATCH /api/auth/nurses/:id/toggle-status`, `DELETE /api/auth/nurses/:id` (Admin)
- **Nurse Recruitment ([nurseApplicationRoutes.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/routes/nurseApplicationRoutes.js)):**
  - `POST /api/nurse-applications` (Public, `multipart/form-data` `certificate`)
  - `GET /api/nurse-applications` (Admin)
  - `PATCH /api/nurse-applications/:id/approve` (Admin; creates invite code + sends `.tech` SMTP email)
  - `PATCH /api/nurse-applications/:id/reject` (Admin)
- **Triage ([triageRoutes.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/routes/triageRoutes.js)):**
  - `GET /api/triage/status` (Public; returns ticket + sanitized appointment & invoice status)
  - `POST /api/triage/public-payment-slip` (Public, `multipart/form-data` `paymentSlip`, matched by `ticketId` + `mobileNumber`)
  - `GET /api/triage/my` (Patient)
  - `POST /api/triage` (Public / optional Bearer, `multipart/form-data` `woundPhoto`)
  - `GET /api/triage`, `PATCH /api/triage/:id/approve`, `PATCH /api/triage/:id/reject` (Admin)
- **Appointments ([appointmentRoutes.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/routes/appointmentRoutes.js)):**
  - `GET /api/appointments/nurses`, `GET /api/appointments/patients`, `POST /api/appointments`, `PATCH /api/appointments/:id/assign` (Admin)
  - `GET /api/appointments` (Admin/Nurse/Patient), `PATCH /api/appointments/:id/status` (Admin/Nurse)
- **Wounds ([woundRoutes.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/routes/woundRoutes.js)):**
  - `POST /api/wounds` (Nurse/Admin, `uploadWoundPhoto`)
  - `GET /api/wounds/patient/:patientId` (`protect`)
- **Inventory ([inventoryRoutes.js](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/routes/inventoryRoutes.js)):**
  - `GET /api/inventory` (Nurse/Admin), `POST /api/inventory` & `PATCH /api/inventory/:id/adjust` (Admin)
- **Billing, Invoices & Clinic Settings:**
  - `GET /api/invoices/my` (Patient), `GET /api/invoices` (Admin), `POST /api/invoices/:id/upload-slip` (Patient owner or Admin, `uploadPaymentSlip`), `PATCH /api/invoices/:id/pay` (Admin)
  - `GET /api/billing/settings` (Admin/Nurse), `PUT /api/billing/settings` (Admin)
  - `GET /api/settings/bank` (Public), `PUT /api/settings/bank` (Admin)

---

## 6. Current Verification State & Exact Next Steps
**Verified in this session:**
- `frontend`: `npm.cmd run build` succeeded cleanly (`✓ 2277 modules transformed.`, `✓ built in 9.96s`). Zero `SRS` or `REQ-` matches in `frontend/src/`.
- `backend`: `nodemailer` installed; `require('./server')` and `require('./utils/emailService')` load cleanly without syntax/import errors.

**Exact Next Steps for the Next Session:**
1. **Live End-to-End Smoke Test (MongoDB Atlas + Zoho `.tech` SMTP + Browser Flows):**
   - Start backend (`cd backend; npm.cmd run dev`) and confirm `GET http://localhost:5000/api/health` returns `"database": "connected"`.
   - Start frontend (`cd frontend; npm.cmd run dev`) and test all new flows end-to-end in the browser:
     1. **Auth OTP & Password Reset:** Test `Login` 2FA OTP, `Register` OTP, Resend OTP, and `Forgot Password?` across `Patient`, `Nurse`, and `Admin` portals (verifying live email delivery from `noreply@realitynursingcare.tech` and `403` cross-portal rejection).
     2. **Nurse Recruitment Flow:** Submit an application with a `.pdf`/`.png` certificate on `/login` → inspect certificate in Admin **Nurse Codes** → click **Approve & Email Invite Code** → verify emailed `NRS-XXXX-XX` code works in Nurse OTP registration.
     3. **Bank Transfer & Slip Upload Flow:** Configure **Clinic Bank Details** in Admin **Billing & POS** → complete a visit so an invoice is generated → upload a payment slip both from **Patient Portal** and from **Public Triage** status lookup → verify **"View Slip"** and **"Verify & Mark Paid"** in Admin POS Ledger + `80mm` print receipt.
2. **Documentation & Production Hygiene:**
   - Update [PROJECT_CONTEXT.md](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/PROJECT_CONTEXT.md) and [backend/.env.example](file:///c:/Users/sayan/Downloads/SEM%2003%20GROUP%20PROJECT/SEM%2003%20GROUP%20PROJECT/reality-nursing-care-platform/backend/.env.example) (add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` placeholders) if committing to Git.
   - Clean up sample upload files in `backend/uploads/` (`cert-*.png`, `wound-*.jpg`) before final submission, and ensure `.env` is excluded via `.gitignore` (and rotate any exposed secrets before public repo hosting).


---

## Final Production State & Update (Dec 2026)

> **Non-Destructive Status Update:** Appended to preserve all historical architectural notes in Sections 1–6 above while documenting the live production configuration, completed modules, security hardening, SEO indexing, and collaborator handoff artifacts as of December 2026.

### Production Deployment & Infrastructure
- **Frontend Hosting (Vercel):** `https://realitynursingcare.live` (`www.realitynursingcare.live` and `*.vercel.app` previews supported; SPA routing handled via `frontend/vercel.json`).
- **Backend Hosting (Render):** `https://reality-nursing-api.onrender.com/api` (Node.js + Express API, `trust proxy = 1`, MongoDB Atlas connected).
- **Email Transport (`.tech` Domain):** `noreply@realitynursingcare.tech` configured for HTTPS Email APIs (`RESEND_API_KEY` / `BREVO_API_KEY` over port `443` to avoid Render Free Tier SMTP port `465`/`587` blocks) with Nodemailer SMTP (`5500` ms guard) and non-blocking console fallback.
- **Media & Document Storage:** Cloudinary (`reality-nursing-care` folder, `5MB` per-file limit, strict `.jpg/.jpeg/.png/.webp` and `.pdf` validation) with automatic local `/uploads` fallback.

### Completed Modules & Security Hardening Summary
- **All Core Modules Operational:** Public Wound Triage & Nested Follow-Ups (`/triage`), Nurse Recruitment Application (2-step OTP + up to 5 certificates + Admin approve/auto-email `NRS-XXXX-XX`), Automated Booking & Nurse Assignment Grid (±60-min `409 Conflict` guard), Nurse Mobile Field View (`393x852`) with `localStorage` offline queue & Recharts wound healing charts, Inventory auto-deduction, Dynamic Billing, Bank Transfer slip verification, and `80mm` thermal POS receipts.
- **Public UI & Branding Split:** Dedicated public landing page at `/` ([LandingPage.jsx](frontend/src/pages/LandingPage.jsx)) separated from the dedicated authentication portal at `/login` ([Login.jsx](frontend/src/pages/Login.jsx)), with custom `/favicon.png` branding via `<BrandLogo />` across all public and authenticated views.
- **Security Hardening Applied:**
  - Removed hardcoded default passwords and predictable patient email patterns; triage-approved patient profiles now generate `crypto.randomBytes` temporary passwords with `mustResetPassword: true`.
  - Restricted `GET /api/triage/status` to require both `ticketId` and `mobileNumber` and return non-sensitive status fields only.
  - Disabled `POST /api/auth/seed` when `NODE_ENV === 'production'`, simplified production `GET /api/health` to `{ status: "ok" }`, and enforced `HS256` JWT pinning.
  - Added `helmet`, `express-rate-limit`, `express-mongo-sanitize`, `app.disable('x-powered-by')`, `1MB` JSON/URL-encoded caps, `res.vary('Origin')` cache-poisoning protection, strict IDOR/ownership checks, OTP CSPRNG + 60s resend cooldown + 5-attempt lockout, mass-assignment block on `/api/auth/register`, user-enumeration suppression on login/forgot-password, and SVG/HTML upload blocking.

### Current SEO & Indexing Status
- `/` and `/triage` are verified and indexed on Google Search Console (`google-site-verification` meta tag in `frontend/index.html`).
- `frontend/public/robots.txt`, `frontend/public/sitemap.xml`, canonical link (`https://realitynursingcare.live/`), Open Graph tags, `/favicon.png` icons, and a semantic `<noscript>` crawler fallback block are active in production builds.

### Collaborator Handoff & Protected Files
- Created **[api_structure.md](./api_structure.md)** and **[README.md](./README.md)** at the repository root to guide collaborator work on `/about`, `/services`, `/contact`, responsive Header Toggle Menu, and 3-column Footer.
- **Critical Files to Protect During PR Reviews:** `backend/` (all routes, controllers, models, middleware), `frontend/index.html`, `frontend/public/sitemap.xml`, `frontend/vercel.json`, `frontend/src/App.jsx`, `frontend/src/api/axiosClient.js`, and `frontend/src/context/AuthContext.jsx`.

---

## v2.0.0 Public Website, Theme & Accessibility Release (Dec 2026)

### Public Frontend Pages & Shared UI
- **Public Routes (`frontend/src/App.jsx`):**
  - `/` → `frontend/src/pages/LandingPage.jsx` (upgraded hero, "Why Families Choose Us", 3-card service preview, triage showcase, service areas strip, nurse recruitment card/modal)
  - `/about` → `frontend/src/pages/AboutPage.jsx` (clinical story, 3-step care process, trust pillars, full Colombo/Boralesgamuwa service areas grid)
  - `/services` → `frontend/src/pages/ServicesPage.jsx` (visual banners + 6 clinical service cards linking to `/triage` and WhatsApp)
  - `/contact` → `frontend/src/pages/ContactPage.jsx` (WhatsApp `+94716694497`, `noreply@realitynursingcare.tech`, hours, coverage areas, dark-mode readable `1990 Suwa Seriya` emergency banner)
  - Existing routes preserved intact: `/triage` (`PublicTriage.jsx`), `/login` (`Login.jsx`), `/patient` (`PatientPortal.jsx`), `/nurse` (`NurseMobileView.jsx`), `/admin` (`AdminDashboard.jsx`).
- **Shared Components & Theme (`frontend/src/`):**
  - `components/PublicNavbar.jsx`: Sticky responsive navbar with `<BrandLogo />` (logo-only on phones `< 640px` via `hidden sm:block` on brand text to prevent ellipsis truncation, full brand text on `sm:` and up), desktop text-only `Sign In` / `Create Account` buttons, theme toggle button, and `MobileHeroMenuToggle` hamburger menu inside the emerald/teal hero.
  - `components/PublicFooter.jsx`: 3-column `v2.0.0` footer with 4-member attribution (`R.A.I. Rajapaksha`, `Nipun Kalpana Dissanayake`, `M.M.D.T. Bandara`, `V.R.A. Samaranayake`), compact Araliya Mawatha, Boralesgamuwa Google Maps `<iframe>` embed, direct `https://maps.app.goo.gl/VSF2PNc7Gn1oFsTk6` link, and dark-mode high-contrast `1990 Suwa Seriya` emergency box.
  - `components/WhatsAppFloatButton.jsx`: Fixed bottom-right WhatsApp chat widget (`https://wa.me/94716694497`).
  - `context/ThemeContext.jsx` & `frontend/tailwind.config.js`: Tailwind `darkMode: 'class'` toggle persisted in `localStorage` under `theme` (`'light'` | `'dark'`).
  - `constants/clinicInfo.js`: Shared `SERVICE_AREAS` list.
- **Public Image Assets & Copy Hygiene:**
  - Local images in `frontend/public/images/`: `home-visit-hero.jpg` (eager hero), `about-clinic.jpg`, `wound-care.jpg`, `post-op-care.jpg`, `triage-support.jpg`, and `sterile-supplies.jpg`.
  - All images carry descriptive natural English `alt` attributes and light/dark fallback text/background styling; all below-the-fold images include `loading="lazy"` and `decoding="async"`.
  - Zero em-dashes (`—`) or en-dashes (`–`) anywhere in `frontend/src/`.

### Sitemap, Security & Branch State
- **SEO (`frontend/public/sitemap.xml`):** Updated to include `/`, `/triage`, `/about`, `/services`, and `/contact` while preserving `frontend/index.html` (`google-site-verification`, canonical link, OG tags, `<noscript>` fallback) and `frontend/vercel.json` SPA rewrites.
- **Security Summary:** Confirmed `VITE_API_BASE_URL` / `VITE_API_URL` fallback, CORS `Vary: Origin`, `helmet`, `express-mongo-sanitize`, `express-rate-limit`, JWT `HS256` pinning, CSPRNG OTP with 60s resend cooldown and 5-attempt OTP lockout, and Resend/Brevo port 443 + SMTP/console email fallback.
- **Git Branches:** `main` (auto-deployed to Vercel frontend & Render backend), `feat/public-pages` (v2.0.0 public website branch), and `v1.0.0-backup-main` (pre-v2.0.0 backup).
