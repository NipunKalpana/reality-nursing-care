# Reality Nursing Care Center — Authoritative API, Content & Architecture Reference

> **Purpose:** Single, self-contained technical specification for external collaborators and maintainers working on `reality-nursing-care-live` without breaking existing backend APIs, authentication/RBAC security, or SEO configuration.
> **Source of Truth:** Every endpoint, payload, field name, status code, component, and security rule in this document is verified directly against `backend/server.js`, `backend/routes/`, `backend/controllers/`, `backend/models/`, `backend/middleware/`, `backend/utils/`, and `frontend/src/` (as of `v2.0.0`).

---

## 1. System Overview, Base URLs & Security Rules

### 1.1 Environment URLs & Domains
| Environment | Service | URL |
| --- | --- | --- |
| **Production Frontend** | Vercel (`.live` domain) | `https://realitynursingcare.live` (and `https://www.realitynursingcare.live`) |
| **Production Backend API** | Render | `https://reality-nursing-api.onrender.com/api` |
| **Local Dev Frontend** | Vite (`frontend/vite.config.js`) | `http://localhost:5173` |
| **Local Dev Backend API** | Express (`backend/server.js`) | `http://localhost:5000/api` |
| **Static Uploads Origin** | Express `/uploads` (local fallback when Cloudinary is unset) | `https://reality-nursing-api.onrender.com/uploads` / `http://localhost:5000/uploads` |

### 1.2 Frontend Axios Client (`frontend/src/api/axiosClient.js`)
- **Env Resolution:** Reads `import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || 'http://localhost:5000/api'`, strips trailing slashes and duplicate `/api` suffixes to derive `API_ORIGIN`, and exports `API_BASE_URL = "${API_ORIGIN}/api"`.
- **Timeout:** `45000` ms (45 seconds) to accommodate Render Free Tier cold starts.
- **Default Headers:** `'Content-Type': 'application/json'`. Automatically deletes `Content-Type` when `config.data instanceof FormData` so the browser sets the `multipart/form-data` boundary.
- **JWT Request Interceptor:** Reads `localStorage.getItem('rnc_token')` (`STORAGE_KEYS.TOKEN`) and attaches `Authorization: Bearer <token>`.
- **401 Auto-Logout Response Interceptor:** On HTTP `401` from any non-credential endpoint (excluding `/auth/login`, `/auth/register`, `/auth/forgot-password`), clears `rnc_token` and `rnc_user`, dispatches `rnc:unauthorized` (`AUTH_UNAUTHORIZED_EVENT`), and redirects to `/login`.
- **Error Formatting Helper (`getApiErrorMessage(error, fallbackMessage)`):** Surfaces timeouts (`ECONNABORTED`), network/CORS failures (`!error.response`), backend `error.response.data.message`, and `404` API URL mismatches clearly.

### 1.3 Authentication, Portal Isolation & Session Rules
- **JWT Algorithm Pinning:** Tokens are signed with `HS256` (`expiresIn: process.env.JWT_EXPIRE || '1d'`) and verified strictly with `{ algorithms: ['HS256'] }`. Payload contains `{ id, role }`.
- **Portal Isolation (`expectedRole`):** The `/login` UI exposes three portals (`patient`, `nurse`, `admin`). Login (`POST /api/auth/login`, `POST /api/auth/login/verify-otp`) and password reset (`POST /api/auth/forgot-password/*`) validate `expectedRole` (`'Patient' | 'Nurse' | 'Admin'`, case-insensitive). Cross-portal login attempts return `403 Forbidden`.
- **Account Active Status (`isActive`):** Suspended/deactivated accounts (`isActive: false`) are blocked at both login (`403`) and `protect` middleware (`403`).
- **Triage-Provisioned Password Guard (`mustResetPassword`):** Patients auto-provisioned during triage approval receive a cryptographically random temporary password and `mustResetPassword: true`; password login is blocked (`403`) until they set a password via Email OTP (`POST /api/auth/forgot-password/reset`).
- **10-Minute Clinical Idle Session Guard (`frontend/src/context/AuthContext.jsx`):** Automatically signs out authenticated users after `600000` ms (`10 * 60 * 1000`) of inactivity (`mousemove`, `mousedown`, `keydown`, `scroll`, `touchstart`, `click`, or `visibilitychange` when visible).
- **OTP Security (`backend/utils/otpHelper.js` & `backend/models/OtpVerification.js`):**
  - 6-digit codes generated via `crypto.randomInt(0, 1000000).toString().padStart(6, '0')` (CSPRNG).
  - Stored as SHA-256 hex digest (`otpHash`) with a 10-minute MongoDB TTL (`expiresAt`).
  - **60-Second Resend Cooldown:** Per-email `429` cooldown if requested within 60s of the last OTP.
  - **5-Attempt Lockout:** OTP record is deleted/invalidated after `5` failed verification attempts (`429`).
- **Email Delivery (`backend/utils/emailService.js`):** Uses HTTPS Port 443 APIs (`RESEND_API_KEY` or `BREVO_API_KEY`) when configured, falling back to Nodemailer SMTP (`5500` ms guard) and server console logging so email transport failures never block auth/onboarding API responses.

### 1.4 CORS, Server Hardening & Rate Limits (`backend/server.js`, `backend/middleware/rateLimitMiddleware.js`)
- **HTTP Hardening:** `app.disable('x-powered-by')`, `app.set('trust proxy', 1)`, `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })`, `express.json({ limit: '1mb' })`, `express.urlencoded({ extended: false, limit: '1mb' })`, and `express-mongo-sanitize` (`mongoSanitize()`).
- **CORS Cache-Poisoning Guard:** `res.vary('Origin')` runs before `cors(corsOptions)`.
- **CORS Allowlist (`credentials: true`, methods `GET,POST,PUT,PATCH,DELETE,OPTIONS`, headers `Content-Type,Authorization`):**
  - Explicit defaults: `https://realitynursingcare.live`, `https://www.realitynursingcare.live`
  - Env-configured: comma-separated `CLIENT_URL` and `CORS_ORIGINS` (plus automatic `www.` expansion for `https://` apex domains)
  - Regex patterns: `/^http:\/\/localhost:\d+$/i`, `/^http:\/\/127\.0\.0\.1:\d+$/i`, `/^https:\/\/[a-z0-9-]+\.vercel\.app$/i`
  - Non-browser requests without an `Origin` header are permitted.
- **Rate Limiters (per IP per 15-minute window, returning `429` `{ success: false, message }`):**
  - `authCredentialLimiter`: max `10` requests / 15 min (login, register, send-otp endpoints)
  - `otpVerificationLimiter`: max `8` requests / 15 min (OTP verify, forgot-password reset, nurse application submit)
  - `publicTriageLookupLimiter`: max `15` requests / 15 min (`GET /api/triage/status`, `POST /api/triage/public-payment-slip`)

### 1.5 File Upload Constraints (`backend/middleware/uploadMiddleware.js`)
- **Storage Backend:** Cloudinary (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` → folder `reality-nursing-care`, returning `https://...` URLs) with automatic fallback to local `backend/uploads/` (`/uploads/<filename>`).
- **Max File Size:** Strict `5MB` (`5 * 1024 * 1024` bytes) per file.
- **Strict Extension + Paired MIME Validation:**
  - **Wound Photos (`uploadWoundPhoto`, field `woundPhoto`, max 1 file):** `.jpg`, `.jpeg`, `.png`, `.webp` (`image/jpeg`, `image/jpg`, `image/png`, `image/webp`).
  - **Certificates & Payment Slips (`uploadNurseCertificates`, field `certificates`, max 5 files; `uploadPaymentSlip`, field `paymentSlip`, max 1 file):** `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf` (`image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `application/pdf`).
  - **Explicitly Blocked:** `.svg`, `.html`, `.htm`, `.xhtml`, `.xml` (`image/svg+xml`, `text/html`, `application/xhtml+xml`, `application/xml`, `text/xml`) return HTTP `400`.

### 1.6 Global Error Response Envelope (`backend/middleware/errorMiddleware.js`)
All errors normalize to:
```json
{
  "success": false,
  "message": "Human-readable error description"
}
```
Database disconnection (`mongoose.connection.readyState !== 1`) returns `503`.

---

## 2. Complete API Endpoint Matrix

> All paths below are relative to the API origin (mounted under `/api` unless noted, e.g., `GET /` and `GET /api/health`).

### 2.1 System Health (`backend/server.js`)

| Method & Path | Auth / Role | Content-Type | Request / Query | Response Shape & Error Codes |
| --- | --- | --- | --- | --- |
| `GET /` | Public | — | None | `200`: `{ success: true, message, healthCheck: "/api/health" }` |
| `GET /api/health` | Public | — | None | **Production (`NODE_ENV=production`):** `200`: `{ status: "ok" }`<br>**Non-production:** `200`: `{ status: "ok", success: true, message, database, emailProvider, timestamp }` |

### 2.2 Authentication, OTP 2FA, Password Reset & Staff Management (`backend/routes/authRoutes.js`)

| Method & Path | Auth / Role | Content-Type | Request Payload / Query Params | Response Shape & Critical Error Codes |
| --- | --- | --- | --- | --- |
| `POST /api/auth/register` | Public (`authCredentialLimiter`) | `application/json` | `{ name, email, password, mobileNumber?, homeAddress?, currentRegion?, role?: "Patient" }` *(Forces `Patient` role; blocks non-Patient `role`)* | `201`: `{ success: true, message, data: { user, token, linkedTriageCount } }`<br>**Errors:** `400` validation, `403` role escalation attempt, `409` duplicate email, `429` rate limit, `503` DB down |
| `POST /api/auth/register/send-otp` | Public (`authCredentialLimiter`) | `application/json` | `{ name, email, password, role?: "Patient"\|"Nurse"\|"Admin", mobileNumber?, homeAddress?, registrationNumber?, currentRegion?, staffAccessCode?, nurseAccessCode?, adminAccessCode? }` | `200`: `{ success: true, message, data: { requiresOtp: true, email, role, emailSent } }`<br>**Errors:** `400` invalid input/phone (`^0\d{9}$`)/password (`<8` chars), `401` invalid/used Nurse invite code, `403` invalid `ADMIN_ACCESS_CODE`, `409` duplicate email, `429` cooldown/rate limit, `503` |
| `POST /api/auth/register/verify-otp` | Public (`otpVerificationLimiter`) | `application/json` | `{ email, otp, role?, expectedRole? }` | `201`: `{ success: true, message, data: { user, token, linkedTriageCount } }`<br>**Errors:** `400` missing/expired/invalid OTP format, `401` wrong OTP or invalid Nurse code, `409` email exists, `429` 5-attempt lockout/rate limit, `503` |
| `POST /api/auth/login` | Public (`authCredentialLimiter`) | `application/json` | `{ email, password, expectedRole?: "patient"\|"nurse"\|"admin" }` | `200`: `{ success: true, message, data: { requiresOtp: true, email, role, emailSent } }`<br>**Errors:** `400` missing fields/invalid role, `401` `"Invalid email or password"`, `403` deactivated / cross-portal / `mustResetPassword`, `429` cooldown/rate limit, `503` |
| `POST /api/auth/login/verify-otp` | Public (`otpVerificationLimiter`) | `application/json` | `{ email, otp, expectedRole? }` | `200`: `{ success: true, message: "Login successful", data: { user, token } }`<br>**Errors:** `400` missing/expired/unknown account OTP, `401` wrong OTP, `403` deactivated / cross-portal, `429` lockout/rate limit, `503` |
| `POST /api/auth/forgot-password/send-otp` | Public (`authCredentialLimiter`) | `application/json` | `{ email, expectedRole? }` | `200` *(non-enumerating)*: `{ success: true, message: "If an account with that email exists for this portal, a 6-digit password reset code has been sent.", data: { email, emailSent } }`<br>**Errors:** `400` missing email / invalid `expectedRole`, `429` rate limit, `503` |
| `POST /api/auth/forgot-password/reset` | Public (`otpVerificationLimiter`) | `application/json` | `{ email, otp, newPassword, expectedRole? }` | `200`: `{ success: true, message }`<br>**Errors:** `400` missing/short password (`<8`)/unknown or mismatched user/expired OTP, `401` wrong OTP, `429` lockout/rate limit, `503` |
| `GET /api/auth/me` | Private (Any active role) | — | Header: `Authorization: Bearer <token>` | `200`: `{ success: true, data: { user } }`<br>**Errors:** `401` missing/invalid/expired JWT, `403` deactivated user, `503` |
| `POST /api/auth/seed` | Public *(Non-Production Only)* | — | Disabled completely when `NODE_ENV === 'production'` | `200`/`201` (dev only): `{ success: true, message, data: { createdCount, existingCount, seededInventoryCount, users } }`<br>**Errors:** `404` in production, `503` |
| `POST /api/auth/nurse-codes` | Private (`Admin`) | `application/json` | `{ assignedNote? }` | `201`: `{ success: true, message, data: { inviteCode } }` (`NRS-XXXX-XX`)<br>**Errors:** `401`, `403`, `503` |
| `GET /api/auth/nurse-codes` | Private (`Admin`) | — | None | `200`: `{ success: true, count, data: { inviteCodes } }`<br>**Errors:** `401`, `403`, `503` |
| `PATCH /api/auth/nurse-codes/:id/revoke` | Private (`Admin`) | — | Param `:id` (NurseInviteCode ObjectId) | `200`: `{ success: true, message, data: { inviteCode } }`<br>**Errors:** `400` not `Active`, `401`, `403`, `404` not found, `503` |
| `GET /api/auth/nurses` | Private (`Admin`) | — | None | `200`: `{ success: true, count, data: { nurses } }`<br>**Errors:** `401`, `403`, `503` |
| `PATCH /api/auth/nurses/:id/toggle-status` | Private (`Admin`) | — | Param `:id` (Nurse User ObjectId) | `200`: `{ success: true, message, data: { nurse } }`<br>**Errors:** `400` invalid ObjectId, `401`, `403` non-Nurse target, `404`, `503` |
| `DELETE /api/auth/nurses/:id` | Private (`Admin`) | — | Param `:id` (Nurse User ObjectId) | `200`: `{ success: true, message, data: { deletedNurseId, unassignedAppointmentsCount } }` *(Resets uncompleted appts to `Unassigned`)*<br>**Errors:** `400` invalid ObjectId, `401`, `403` non-Nurse target, `404`, `503` |

### 2.3 Public Nurse Recruitment (`backend/routes/nurseApplicationRoutes.js`)

| Method & Path | Auth / Role | Content-Type | Request Payload / Query Params | Response Shape & Critical Error Codes |
| --- | --- | --- | --- | --- |
| `POST /api/nurse-applications/send-otp` | Public (`authCredentialLimiter`) | `application/json` | `{ fullName, email, mobileNumber }` (`mobileNumber` matches `^0\d{9}$`) | `200`: `{ success: true, message, data: { requiresOtp: true, email, emailSent } }`<br>**Errors:** `400` validation, `409` active pending/approved application or existing user, `429` cooldown/rate limit, `503` |
| `POST /api/nurse-applications` | Public (`otpVerificationLimiter`) | `multipart/form-data` | Fields: `fullName`, `email`, `mobileNumber`, `slmcNumber?`, `qualifications`, `otp`<br>File field: **`certificates`** (1–5 files, `.pdf/.jpg/.jpeg/.png/.webp`, max 5MB each) | `201`: `{ success: true, message, data: { application } }`<br>**Errors:** `400` missing/invalid file/blocked SVG/HTML/validation, `401` wrong OTP, `409` duplicate email, `429`, `503` |
| `GET /api/nurse-applications` | Private (`Admin`) | — | None | `200`: `{ success: true, count, data: { applications } }`<br>**Errors:** `401`, `403`, `503` |
| `PATCH /api/nurse-applications/:id/approve` | Private (`Admin`) | — | Param `:id` (NurseApplication ObjectId) | `200`: `{ success: true, message, data: { application, inviteCode, emailSent } }` *(Generates `NRS-XXXX-XX` & emails applicant)*<br>**Errors:** `400` invalid ID / not `Pending`, `401`, `403`, `404`, `503` |
| `PATCH /api/nurse-applications/:id/reject` | Private (`Admin`) | — | Param `:id` (NurseApplication ObjectId) | `200`: `{ success: true, message, data: { application } }`<br>**Errors:** `400` invalid ID / not `Pending`, `401`, `403`, `404`, `503` |

### 2.4 Public Triage & Follow-Ups (`backend/routes/triageRoutes.js`)

| Method & Path | Auth / Role | Content-Type | Request Payload / Query Params | Response Shape & Critical Error Codes |
| --- | --- | --- | --- | --- |
| `GET /api/triage/status` | Public (`publicTriageLookupLimiter`) | — | **Query (both required):** `?ticketId=<ObjectId>&mobileNumber=<0\d{9}>` | `200`: `{ success: true, data: { ticket, tickets } }` *(Non-sensitive status only: `_id, woundLabel, isFollowUp, status, isOverdue, createdAt, updatedAt, appointment: { status, visitType, appointmentDateTime }, invoice: { _id, invoiceNumber, totalAmount, paymentStatus, slipUploadedAt, isPaidLock, paidAt }`; omits PII/slip URL)*<br>**Errors:** `400` missing/invalid params, `404` no match, `429`, `503` |
| `POST /api/triage/public-payment-slip` | Public (`publicTriageLookupLimiter`) | `multipart/form-data` | Fields: `ticketId`, `mobileNumber`, `invoiceId?`, `transferReference?`<br>File field: **`paymentSlip`** (`.pdf/.jpg/.jpeg/.png/.webp`, max 5MB) | `200`: `{ success: true, message, data: { invoice: { _id, invoiceNumber, totalAmount, paymentMethod, paymentStatus, paymentSlipUrl, transferReference, slipUploadedAt, isPaidLock, paidAt } } }`<br>**Errors:** `400` missing/invalid file/params, `403` invoice already `isPaidLock`, `404` ticket/appointment/invoice not found, `429`, `503` |
| `GET /api/triage/my` | Private (`Patient`) | — | None | `200`: `{ success: true, count, data: { tickets } }` *(Own `convertedPatientId` or unclaimed matching `mobileNumber`)*<br>**Errors:** `401`, `403`, `503` |
| `POST /api/triage` | Public (Optional Bearer for follow-ups) | `multipart/form-data` or `application/json` | Fields: `patientName`, `mobileNumber`, `homeAddress`, `description`, `parentCaseId?` *(requires authenticated Patient owner or Admin)*, `woundLabel?`<br>Optional file field: **`woundPhoto`** (`.jpg/.jpeg/.png/.webp`, max 5MB) | `201`: `{ success: true, message, data: { ticket } }`<br>**Errors:** `400` validation/invalid file/blocked SVG/HTML, `401` unauthenticated follow-up, `403` follow-up IDOR violation, `404` parent case not found, `503` |
| `GET /api/triage` | Private (`Admin`) | — | None | `200`: `{ success: true, count, data: { tickets } }` *(Includes `isOverdue` SLA > 15 min)*<br>**Errors:** `401`, `403`, `503` |
| `PATCH /api/triage/:id/approve` | Private (`Admin`) | — | Param `:id` (TriageTicket ObjectId) | `200`: `{ success: true, message, data: { ticket, patient, appointment, suggestedNurse, accountCreated } }` *(Provisions patient with `crypto.randomBytes` temp password + `mustResetPassword: true`, queues `Unassigned` Home Visit)*<br>**Errors:** `400` invalid ID / not `Pending`, `401`, `403`, `404`, `503` |
| `PATCH /api/triage/:id/reject` | Private (`Admin`) | — | Param `:id` (TriageTicket ObjectId) | `200`: `{ success: true, message, data: { ticket } }`<br>**Errors:** `400` invalid ID / not `Pending`, `401`, `403`, `404`, `503` |

### 2.5 Appointments & Nurse Routing (`backend/routes/appointmentRoutes.js`)

| Method & Path | Auth / Role | Content-Type | Request Payload / Query Params | Response Shape & Critical Error Codes |
| --- | --- | --- | --- | --- |
| `GET /api/appointments` | Private (`Admin`, `Nurse`, `Patient`) | — | None *(Scoped: Admin = all; Nurse = own non-`Unassigned`; Patient = own `patientId`)* | `200`: `{ success: true, count, data: { appointments } }`<br>**Errors:** `401`, `403`, `503` |
| `GET /api/appointments/nurses` | Private (`Admin`) | — | None | `200`: `{ success: true, count, data: { nurses } }` *(Includes `assignedCount` workload)*<br>**Errors:** `401`, `403`, `503` |
| `GET /api/appointments/patients` | Private (`Admin`) | — | None | `200`: `{ success: true, count, data: { patients } }`<br>**Errors:** `401`, `403`, `503` |
| `POST /api/appointments` | Private (`Admin`) | `application/json` | `{ patientId, assignedNurseId?, appointmentDateTime, visitType?: "Home Visit"\|"In-Center", routeRegion?, notes? }` | `201`: `{ success: true, message, data: { appointment } }`<br>**Errors:** `400` validation, `401`, `403`, `404` patient not found, `409` ±60-minute nurse double-booking conflict, `503` |
| `PATCH /api/appointments/:id/assign` | Private (`Admin`) | `application/json` | Param `:id`<br>Body: `{ assignedNurseId, appointmentDateTime?, routeRegion? }` | `200`: `{ success: true, message, data: { appointment } }` *(Enforces ±60-min conflict check)*<br>**Errors:** `400` invalid ID/cancelled/completed/inactive nurse, `401`, `403`, `404`, `409` ±60-minute scheduling conflict, `503` |
| `PATCH /api/appointments/:id/status` | Private (`Admin`, `Nurse`) | `application/json` | Param `:id`<br>Body: `{ status: "Scheduled"\|"Active"\|"Cancelled"\|"Completed" }` *(Nurses restricted to own assigned appointments)* | `200`: `{ success: true, message, data: { appointment } }`<br>**Errors:** `400` invalid ID/status, `401`, `403` unassigned nurse, `404`, `503` |

### 2.6 Clinical Wound Assessments (`backend/routes/woundRoutes.js`)

| Method & Path | Auth / Role | Content-Type | Request Payload / Query Params | Response Shape & Critical Error Codes |
| --- | --- | --- | --- | --- |
| `POST /api/wounds` | Private (`Nurse`, `Admin`) | `multipart/form-data` | Fields: `appointmentId`, `length` (≥0.1), `width` (≥0.1), `digitalSignature`, `clinicalNotes?`, `recordedAt?`, `routeCharge?` (LKR ≥0), `consumablesUsed?` (JSON string or array of `{ itemId, quantity }`)<br>Optional file field: **`woundPhoto`** (`.jpg/.jpeg/.png/.webp`, max 5MB) | `201`: `{ success: true, message, data: { assessment, appointment, invoice } }` *(Computes `surfaceArea = length * width`, atomically decrements `InventoryItem` stock with rollback on error, sets appointment `Completed`, generates itemized `Invoice`)*<br>**Errors:** `400` validation/insufficient stock/cancelled appt/invalid file, `401`, `403` nurse not assigned to appt, `404` appt/inventory item missing, `503` |
| `GET /api/wounds/patient/:patientId` | Private (`Admin`, assigned `Nurse`, self `Patient`) | — | Param `:patientId`<br>Query: `?rootCaseId=<ObjectId>` | `200`: `{ success: true, count, data: { assessments, metrics } }` *(Chronological assessments + baseline healing delta %)*<br>**Errors:** `400` invalid ID, `401`, `403` IDOR block (Patient != self; Nurse not assigned/no prior assessment), `503` |

### 2.7 Inventory, Invoices, Billing & Clinic Bank Settings (`inventoryRoutes.js`, `invoiceRoutes.js`, `billingRoutes.js`, `settingsRoutes.js`)

| Method & Path | Auth / Role | Content-Type | Request Payload / Query Params | Response Shape & Critical Error Codes |
| --- | --- | --- | --- | --- |
| `GET /api/inventory` | Private (`Nurse`, `Admin`) | — | None | `200`: `{ success: true, count, data: { items } }` *(Sorted low-stock first, includes `isLowStock` virtual)*<br>**Errors:** `401`, `403`, `503` |
| `POST /api/inventory` | Private (`Admin`) | `application/json` | `{ itemName, sku?, unit?, globalStockCount, safetyThresholdLimit, unitPrice }` | `201`: `{ success: true, message, data: { item } }`<br>**Errors:** `400`, `401`, `403`, `409` duplicate `itemName`, `503` |
| `PATCH /api/inventory/:id/adjust` | Private (`Admin`) | `application/json` | Param `:id`<br>Body: `{ adjustment? \| globalStockCount?, safetyThresholdLimit?, unitPrice? }` | `200`: `{ success: true, message, data: { item } }`<br>**Errors:** `400` negative stock/invalid numbers, `401`, `403`, `404`, `503` |
| `GET /api/invoices/my` | Private (`Patient`) | — | None | `200`: `{ success: true, count, data: { invoices } }`<br>**Errors:** `401`, `403`, `503` |
| `GET /api/invoices` | Private (`Admin`) | — | None | `200`: `{ success: true, count, data: { invoices, metrics } }` *(Includes revenue KPIs)*<br>**Errors:** `401`, `403`, `503` |
| `POST /api/invoices/:id/upload-slip` | Private (`Patient` owner or `Admin`) | `multipart/form-data` | Param `:id` (Invoice ObjectId)<br>Field: `transferReference?`<br>File field: **`paymentSlip`** (`.pdf/.jpg/.jpeg/.png/.webp`, max 5MB) | `200`: `{ success: true, message, data: { invoice } }` *(Sets `paymentMethod: 'Bank Transfer'`, `paymentStatus: 'Slip Uploaded'`)*<br>**Errors:** `400` invalid ID/file, `401`, `403` non-owner patient or `isPaidLock`, `404`, `503` |
| `PATCH /api/invoices/:id/pay` | Private (`Admin`) | — | Param `:id` (Invoice ObjectId) | `200`: `{ success: true, message, data: { invoice } }` *(Sets `isPaidLock: true`, `paymentStatus: 'Paid'`, `paidAt`)*<br>**Errors:** `400` invalid ID, `401`, `403` already locked, `404`, `503` |
| `GET /api/billing/settings` | Private (`Admin`, `Nurse`) | — | None | `200`: `{ success: true, data: { settings } }` (`baseServiceCharge` default `1500`)<br>**Errors:** `401`, `403`, `503` |
| `PUT /api/billing/settings` | Private (`Admin`) | `application/json` | `{ baseServiceCharge }` (number ≥ 0) | `200`: `{ success: true, message, data: { settings } }`<br>**Errors:** `400`, `401`, `403`, `503` |
| `GET /api/settings/bank` | Public | — | None | `200`: `{ success: true, data: { settings: { bankName, accountName, accountNumber, branchName, paymentInstructions } } }`<br>**Errors:** `503` |
| `PUT /api/settings/bank` | Private (`Admin`) | `application/json` | `{ bankName, accountName, accountNumber, branchName?, paymentInstructions? }` | `200`: `{ success: true, message, data: { settings } }`<br>**Errors:** `400` missing required fields, `401`, `403`, `503` |

---

## 3. Official Clinic Content for Public Pages (Home, About Us, Services, Contact & Footer)

Collaborators should embed the exact verified business copy below when building `/about`, `/services`, `/contact`, and upgrading the public navigation and footer:

- **Brand Name:** `Reality Nursing Care Center`
- **Primary Base:** `Boralesgamuwa, Sri Lanka`
- **Service Areas (Colombo District & Suburbs):**
  Boralesgamuwa, Maharagama, Nugegoda, Dehiwala-Mount Lavinia, Piliyandala, Ratmalana, Pannipitiya, Colombo 01–15, Rajagiriya, Battaramulla, Nawala, Kotte (Sri Jayawardenepura Kotte), Kohuwala, Kottawa, Homagama, Malabe, Moratuwa, Kesbewa.
- **Core Services List:**
  1. Diabetic Wound Care & Dressing
  2. Post-Operative Nursing Care
  3. Home Visit Nursing
  4. Suture Removal
  5. Vascular Ulcer Management & Wound Assessment
  6. Digital Patient Triage & Pre-Visit Assessment (`/triage`)
- **Contact & Operating Hours:**
  - **Operating Hours:** 24-Hour Listing / Mon–Sun Home Visit & In-Center Support
  - **Email:** `noreply@realitynursingcare.tech`
  - **WhatsApp Direct Chat:** `+94716694497` (`https://wa.me/94716694497`)
  - **Location Map:** Boralesgamuwa (Araliya Mawatha embed in `PublicFooter.jsx` & [Google Maps](https://maps.app.goo.gl/VSF2PNc7Gn1oFsTk6))
  - **Mandatory Emergency Notice:**
    > *"For life-threatening medical emergencies, please call 1990 Suwa Seriya ambulance services immediately rather than waiting for an online triage response."*

---

## 4. Frontend Design System, v2.0.0 Public Pages & SEO Preservation Guidelines

### 4.1 Design System (`frontend/tailwind.config.js`, `ThemeContext.jsx`) & Shared Components
- **Theme Mode:** Tailwind `darkMode: 'class'` managed by `frontend/src/context/ThemeContext.jsx` (`localStorage` key `'theme'`, defaulting to `'light'`).
- **Colors:**
  - **Primary (Deep Teal):** `#0D9488` (`primary-600`, shades `50`–`900`: `#F0FDFA` to `#134E4A`)
  - **Emergency / Urgent CTAs:** `#DC2626` (`emergency-600`, shades `50`–`700`: `#FEF2F2` to `#B91C1C`)
  - **Secondary / Neutral Text:** Slate Gray `#475569` (`slate-600`), `#0F172A` (`slate-900`), `#F8FAFC` (`slate-50`), plus crisp `dark:bg-slate-950` / `dark:bg-slate-900` / `dark:text-slate-100` surfaces
  - **Font Family:** `Inter` (`font-sans`)
- **Brand Logo (`BrandLogo.jsx`):** Always use `<BrandLogo />` (rendering `/favicon.png` with `alt="Reality Nursing Care Center Logo"`, `decoding="async"`, and light/dark fallback contrast). Never re-introduce generic heart icons for the brand mark.
- **Public Navigation, Footer & WhatsApp Components (v2.0.0):**
  - `frontend/src/components/PublicNavbar.jsx`: Sticky white/slate-900 top bar with `<BrandLogo />` (logo-only below `640px` via `hidden sm:block` on brand text to avoid ellipsis truncation), desktop navigation (`Home`, `About Us`, `Services`, `Contact`), Light/Dark theme toggle, desktop text-only `Sign In` / `Create Account` buttons, and `MobileHeroMenuToggle` (`☰` inside the emerald/teal hero on mobile).
  - `frontend/src/components/PublicFooter.jsx`: 3-column `v2.0.0` footer with Boralesgamuwa location badge + Araliya Mawatha Google Maps `<iframe>` embed + direct Google Maps link (`https://maps.app.goo.gl/VSF2PNc7Gn1oFsTk6`), Quick Links, Contact + dark-mode readable `1990 Suwa Seriya` emergency box, and 4 team credits (`R.A.I. Rajapaksha`, `Nipun Kalpana Dissanayake`, `M.M.D.T. Bandara`, `V.R.A. Samaranayake`).
  - `frontend/src/components/WhatsAppFloatButton.jsx`: Fixed bottom-right WhatsApp chat widget (`https://wa.me/94716694497`).
  - `frontend/src/constants/clinicInfo.js`: Shared `SERVICE_AREAS` constant.
- **Public Image Optimization & Copy Rules:**
  - Local photos in `frontend/public/images/`: `home-visit-hero.jpg` (hero, eager loading), `about-clinic.jpg`, `wound-care.jpg`, `post-op-care.jpg`, `triage-support.jpg`, `sterile-supplies.jpg`.
  - Every `<img>` uses descriptive natural English `alt` text and fallback contrast styling (`bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-sm`); all non-hero below-the-fold images include `loading="lazy"` and `decoding="async"`.
- **Zero Internal Labels or Em/En-Dashes:** Never render internal tags (`SRS`, `REQ-`, `Section <number>`) or `—` / `–` characters anywhere in `frontend/src/`.

### 4.2 Routing & Auth Integrity (`frontend/src/App.jsx`)
- **Public Routes (Unauthenticated):**
  - `/` (`LandingPage`)
  - `/about` (`AboutPage`)
  - `/services` (`ServicesPage`)
  - `/contact` (`ContactPage`)
  - `/triage` (`PublicTriage`)
  - `/login` (`Login`)
- **Protected Role Routes (`ProtectedRoute`):**
  - `/patient` (`['Patient']` → `PatientPortal`)
  - `/nurse` (`['Nurse']` → `NurseMobileView`)
  - `/admin` (`['Admin']` → `AdminDashboard`)
- Unknown paths (`*`) redirect to `/`.

### 4.3 SEO & Deployment Files Protection
- **`frontend/index.html`:** Do **NOT** remove or alter:
  - `<meta name="google-site-verification" content="dhZaZNPRpWPVJpSHbXdGkZDxmTEVH0vnZcSroamPeW0" />`
  - `<link rel="canonical" href="https://realitynursingcare.live/" />`
  - `<meta name="description">`, `<meta name="keywords">`, Open Graph (`og:*`) tags, and `/favicon.png` icon `<link>` tags
  - The `<noscript>` semantic HTML fallback block for non-JavaScript crawlers
- **`frontend/vercel.json`:** Do **NOT** remove or alter the SPA rewrite rule (`"source": "/(.*)"` → `"destination": "/index.html"`).
- **`frontend/public/robots.txt`:** Keep `User-agent: *` allowing public routes while disallowing `/admin`, `/nurse`, `/patient`.
- **`frontend/public/sitemap.xml`:** Keep all 5 public URLs (`https://realitynursingcare.live/`, `/triage`, `/about`, `/services`, `/contact`).

### 4.4 Git Branches & Build Workflow
1. **Branch Topology:**
   - `main`: Production branch (auto-deployed via Vercel frontend & Render backend).
   - `feat/public-pages`: Feature branch containing v2.0.0 public pages, theme toggle, WhatsApp widget, and accessibility updates.
   - `v1.0.0-backup-main`: Pre-v2.0.0 backup branch of `main`.
2. **Never push directly to `main`.** Branch off `main` and open a Pull Request (PR).
3. Keep all API calls routed through `frontend/src/api/axiosClient.js` and `getApiErrorMessage()`.
4. Before opening a PR, run a clean production build inside `frontend/`:
   ```powershell
   cd frontend
   npm.cmd run build
   ```
   Confirm zero Vite/Rollup errors before committing and opening the PR against `main`.
