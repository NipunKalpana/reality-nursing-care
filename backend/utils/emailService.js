const nodemailer = require('nodemailer');

const DEFAULT_SENDER_NAME = 'Reality Nursing Care Center';
const DEFAULT_SENDER_EMAIL = 'noreply@realitynursingcare.tech';
const HTTPS_API_TIMEOUT_MS = 8000;
const SMTP_HARD_TIMEOUT_MS = 5500;

/**
 * Escapes HTML special characters for safe interpolation in transactional email templates.
 *
 * @param {string} value - Raw string input.
 * @returns {string} Escaped HTML-safe string.
 */
const escapeHtml = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Resolves the formatted From header, prioritizing EMAIL_FROM, then SMTP_FROM,
 * then SMTP_USER, defaulting sender name to "Reality Nursing Care Center".
 *
 * @returns {string} Formatted email From string.
 */
const resolveFromAddress = () => {
  const configuredFrom = (
    process.env.EMAIL_FROM ||
    process.env.SMTP_FROM ||
    ''
  ).trim();
  if (configuredFrom) {
    if (configuredFrom.includes('<') && configuredFrom.includes('>')) {
      return configuredFrom;
    }
    return `${DEFAULT_SENDER_NAME} <${configuredFrom}>`;
  }

  const smtpUser = (process.env.SMTP_USER || '').trim();
  if (smtpUser) {
    return `${DEFAULT_SENDER_NAME} <${smtpUser}>`;
  }

  return `${DEFAULT_SENDER_NAME} <${DEFAULT_SENDER_EMAIL}>`;
};

/**
 * Splits a formatted "Display Name <email@domain>" string into name and email parts.
 *
 * @param {string} formattedFrom - Formatted From header.
 * @returns {{ name: string, email: string }} Parsed sender object.
 */
const parseFromAddress = (formattedFrom) => {
  const match = String(formattedFrom || '').match(/^(.*)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^["']|["']$/g, '') || DEFAULT_SENDER_NAME,
      email: match[2].trim(),
    };
  }
  return {
    name: DEFAULT_SENDER_NAME,
    email: String(formattedFrom || DEFAULT_SENDER_EMAIL).trim(),
  };
};

/**
 * Checks whether an HTTPS email API (Resend or Brevo) is configured.
 *
 * @returns {'resend'|'brevo'|null} Active HTTPS email provider or null.
 */
const getHttpsEmailProvider = () => {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    return 'resend';
  }
  if (process.env.BREVO_API_KEY && process.env.BREVO_API_KEY.trim()) {
    return 'brevo';
  }
  return null;
};

/**
 * Checks whether required SMTP environment credentials are present.
 *
 * @returns {boolean} True when SMTP host, port, user, and pass are configured.
 */
const isSmtpConfigured = () =>
  Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_PORT &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );

/**
 * Checks whether any email delivery transport (HTTPS API or SMTP) is configured.
 *
 * @returns {boolean} True if at least one transport is configured.
 */
const isEmailConfigured = () =>
  Boolean(getHttpsEmailProvider() || isSmtpConfigured());

/**
 * Returns the active email transport mode without exposing secrets.
 *
 * @returns {'resend'|'brevo'|'smtp'|'console-fallback'} Active provider identifier.
 */
const getEmailProviderStatus = () =>
  getHttpsEmailProvider() || (isSmtpConfigured() ? 'smtp' : 'console-fallback');

/**
 * Creates a configured Nodemailer transporter using environment SMTP credentials
 * with short timeouts so blocked SMTP ports never stall API requests.
 *
 * @returns {import('nodemailer').Transporter|null} Configured transporter or null when unconfigured.
 */
const createTransporter = () => {
  if (!isSmtpConfigured()) {
    return null;
  }

  const port = Number(process.env.SMTP_PORT) || 465;
  const secure = port === 465;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS,
    },
    connectionTimeout: 4000,
    greetingTimeout: 4000,
    socketTimeout: 5000,
  });
};

/**
 * Wraps email body content in a responsive Deep Teal (#0D9488) Reality Nursing
 * Care Center branded HTML shell.
 *
 * @param {object} options - Layout template options.
 * @param {string} options.preheader - Short preview text.
 * @param {string} options.badge - Uppercase pill label.
 * @param {string} options.heading - Main email heading.
 * @param {string} options.bodyHtml - Inner HTML content.
 * @returns {string} Complete HTML document string.
 */
const buildBrandedEmailHtml = ({ preheader, badge, heading, bodyHtml }) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;background-color:#f8fafc;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#0f766e,#0d9488);padding:28px 32px;color:#ffffff;">
              <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#ccfbf1;">
                ${escapeHtml(badge)}
              </p>
              <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">
                ${escapeHtml(heading)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;font-size:14px;line-height:1.65;color:#334155;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">
              <strong style="color:#0f766e;">Reality Nursing Care Center</strong> &bull; Integrated Digital Clinical &amp; Home Care Platform<br />
              This is an automated security &amp; onboarding notification. Please do not reply directly to this message.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

/**
 * Dispatches transactional email via Resend HTTPS API (port 443).
 *
 * @async
 * @param {object} params - Email parameters.
 * @returns {Promise<{ sent: boolean, fallback: boolean, provider: string, messageId?: string, error?: string }>}
 */
const sendViaResend = async ({ from, to, subject, html, text }) => {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(HTTPS_API_TIMEOUT_MS),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.message || body.error || `Resend API HTTP ${response.status}`);
  }

  return {
    sent: true,
    fallback: false,
    provider: 'resend',
    messageId: body.id,
  };
};

/**
 * Dispatches transactional email via Brevo HTTPS API (port 443).
 *
 * @async
 * @param {object} params - Email parameters.
 * @returns {Promise<{ sent: boolean, fallback: boolean, provider: string, messageId?: string, error?: string }>}
 */
const sendViaBrevo = async ({ from, to, subject, html, text }) => {
  const sender = parseFromAddress(from);
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY.trim(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(HTTPS_API_TIMEOUT_MS),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.message || body.code || `Brevo API HTTP ${response.status}`);
  }

  return {
    sent: true,
    fallback: false,
    provider: 'brevo',
    messageId: body.messageId,
  };
};

/**
 * Dispatches an email using HTTPS Email API (Resend or Brevo over port 443) when
 * configured, or Nodemailer SMTP with a strict timeout guard, falling back gracefully
 * to console logging so email failures never crash or block auth/onboarding flows.
 *
 * @async
 * @param {object} params - Dispatch payload.
 * @param {string} params.to - Recipient email address.
 * @param {string} params.subject - Email subject line.
 * @param {string} params.html - HTML email body.
 * @param {string} params.text - Plaintext fallback body.
 * @param {string} params.devFallbackSummary - Console fallback log summary.
 * @returns {Promise<{ sent: boolean, fallback: boolean, provider?: string, messageId?: string, error?: string }>}
 */
const dispatchEmail = async ({ to, subject, html, text, devFallbackSummary }) => {
  const from = resolveFromAddress();
  const httpsProvider = getHttpsEmailProvider();

  if (httpsProvider) {
    try {
      if (httpsProvider === 'resend') {
        return await sendViaResend({ from, to, subject, html, text });
      }
      return await sendViaBrevo({ from, to, subject, html, text });
    } catch (error) {
      console.warn(
        `[EmailService] ${httpsProvider.toUpperCase()} HTTPS delivery failed for ${to} (${subject}): ${error.message}. Console fallback: ${devFallbackSummary}`
      );
      return {
        sent: false,
        fallback: true,
        provider: httpsProvider,
        error: error.message,
      };
    }
  }

  let transporter = null;
  try {
    transporter = createTransporter();
  } catch (error) {
    console.warn(
      `[EmailService] SMTP transport initialization failed: ${error.message}. Console fallback for ${to} (${subject}): ${devFallbackSummary}`
    );
    return {
      sent: false,
      fallback: true,
      provider: 'smtp',
      error: error.message,
    };
  }

  if (!transporter) {
    console.warn(
      `[EmailService] No email transport configured. Console fallback for ${to} (${subject}): ${devFallbackSummary}`
    );
    return { sent: false, fallback: true, provider: 'console-fallback' };
  }

  let timerId = null;
  try {
    const sendPromise = transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
    // Prevent unhandled rejections if the timeout race resolves first
    sendPromise.catch(() => {});

    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        reject(
          new Error(
            `SMTP delivery timed out after ${SMTP_HARD_TIMEOUT_MS}ms (outbound SMTP ports 465/587 may be blocked)`
          )
        );
      }, SMTP_HARD_TIMEOUT_MS);
    });

    const info = await Promise.race([sendPromise, timeoutPromise]);
    return {
      sent: true,
      fallback: false,
      provider: 'smtp',
      messageId: info.messageId,
    };
  } catch (error) {
    console.warn(
      `[EmailService] SMTP delivery failed for ${to} (${subject}): ${error.message}. Console fallback: ${devFallbackSummary}`
    );
    return {
      sent: false,
      fallback: true,
      provider: 'smtp',
      error: error.message,
    };
  } finally {
    if (timerId) {
      clearTimeout(timerId);
    }
    if (typeof transporter.close === 'function') {
      try {
        transporter.close();
      } catch {
        // Ignore transporter cleanup errors
      }
    }
  }
};

/**
 * Sends an approved Nursing Officer's one-time registration invite code (`NRS-XXXX-XX`)
 * via the `.tech` custom domain SMTP service.
 *
 * @async
 * @function sendNurseInviteEmail
 * @param {string} toEmail - Applicant email address.
 * @param {string} nurseName - Applicant full name.
 * @param {string} inviteCode - Generated one-time registration code.
 * @returns {Promise<{ sent: boolean, fallback: boolean, messageId?: string, error?: string }>}
 */
const sendNurseInviteEmail = async (toEmail, nurseName, inviteCode) => {
  const safeName = escapeHtml(nurseName || 'Nursing Officer');
  const safeCode = escapeHtml(inviteCode);

  const subject = 'Application Approved — Your Reality Nursing Officer Invite Code';
  const html = buildBrandedEmailHtml({
    preheader: `Your Nursing Officer invite code is ${inviteCode}`,
    badge: 'Nursing Officer Onboarding',
    heading: 'Welcome to Reality Nursing Care Center',
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Dear <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 16px 0;">
        Congratulations! Your Registered Nursing Officer application has been reviewed and
        <strong>approved</strong> by the Clinic Administrator.
      </p>
      <p style="margin:0 0 10px 0;">
        Use the single-use authorization code below in the <strong>Nursing Officer Portal</strong>
        to complete your clinical account registration:
      </p>
      <div style="margin:20px 0;padding:18px 20px;border-radius:12px;background-color:#f0fdfa;border:1px dashed #0d9488;text-align:center;">
        <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#0f766e;">
          One-Time Nurse Invite Code
        </p>
        <p style="margin:0;font-family:'Courier New',Courier,monospace;font-size:26px;font-weight:700;letter-spacing:2px;color:#0f172a;">
          ${safeCode}
        </p>
      </div>
      <p style="margin:0;font-size:13px;color:#475569;">
        Note: This code is valid for one registration only and will automatically lock once redeemed.
      </p>
    `,
  });

  const text = `Dear ${nurseName || 'Nursing Officer'},\n\nCongratulations! Your Registered Nursing Officer application has been approved.\nYour one-time Nurse Invite Code is: ${inviteCode}\n\nPlease use this code in the Nursing Officer Portal to complete your registration.\n\nReality Nursing Care Center`;

  return dispatchEmail({
    to: toEmail,
    subject,
    html,
    text,
    devFallbackSummary: `Invite Code=${inviteCode}`,
  });
};

const OTP_PURPOSE_COPY = {
  'Registration Verification': {
    badge: 'Account Verification',
    heading: 'Verify Your Email Address',
    intro:
      'Thank you for registering with Reality Nursing Care Center. Enter the 6-digit verification code below to activate your account:',
  },
  'Login 2FA Verification': {
    badge: 'Two-Factor Security',
    heading: 'Sign-In Verification Code',
    intro:
      'A sign-in attempt was initiated on your Reality Nursing Care Center portal. Enter this 6-digit verification code to complete your login:',
  },
  'Password Reset': {
    badge: 'Password Recovery',
    heading: 'Reset Your Portal Password',
    intro:
      'We received a request to reset your Reality Nursing Care Center account password. Enter the 6-digit verification code below to set a new password:',
  },
  'Nurse Application Verification': {
    badge: 'Recruitment Verification',
    heading: 'Verify Your Application Email',
    intro:
      'Thank you for applying as a Registered Nursing Officer with Reality Nursing Care Center. Enter the 6-digit verification code below to confirm your email address and submit your application:',
  },
};

/**
 * Sends a 6-digit one-time verification code (OTP) supporting Registration Verification,
 * Login 2FA Verification, and Password Reset flows.
 *
 * @async
 * @function sendOtpEmail
 * @param {string} toEmail - Recipient email address.
 * @param {string} userName - Recipient name.
 * @param {string} otpCode - 6-digit numeric OTP code.
 * @param {'Registration Verification'|'Login 2FA Verification'|'Password Reset'|'Nurse Application Verification'} purpose - Verification purpose.
 * @returns {Promise<{ sent: boolean, fallback: boolean, messageId?: string, error?: string }>}
 */
const sendOtpEmail = async (toEmail, userName, otpCode, purpose) => {
  const copy = OTP_PURPOSE_COPY[purpose] || {
    badge: 'Security Verification',
    heading: 'Your Verification Code',
    intro: 'Use the 6-digit verification code below to continue:',
  };

  const safeName = escapeHtml(userName || 'Valued Member');
  const safeOtp = escapeHtml(otpCode);

  const subject = `${otpCode} — ${purpose} | Reality Nursing Care Center`;
  const html = buildBrandedEmailHtml({
    preheader: `Your ${purpose} code is ${otpCode} (valid for 10 minutes)`,
    badge: copy.badge,
    heading: copy.heading,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hello <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 16px 0;">${escapeHtml(copy.intro)}</p>
      <div style="margin:20px 0;padding:18px 20px;border-radius:12px;background-color:#f0fdfa;border:1px solid #99f6e4;text-align:center;">
        <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#0f766e;">
          ${escapeHtml(purpose)} Code
        </p>
        <p style="margin:0;font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:800;letter-spacing:6px;color:#0f172a;">
          ${safeOtp}
        </p>
      </div>
      <p style="margin:0;font-size:13px;color:#475569;">
        This code expires in <strong>10 minutes</strong>. If you did not request this code, please ignore this email or contact clinic support.
      </p>
    `,
  });

  const text = `Hello ${userName || 'Valued Member'},\n\nYour Reality Nursing Care Center ${purpose} code is: ${otpCode}\n\nThis code expires in 10 minutes.\n\nReality Nursing Care Center`;

  return dispatchEmail({
    to: toEmail,
    subject,
    html,
    text,
    devFallbackSummary: `Purpose=${purpose}, OTP=${otpCode}`,
  });
};

module.exports = {
  sendNurseInviteEmail,
  sendOtpEmail,
  isSmtpConfigured,
  isEmailConfigured,
  getEmailProviderStatus,
};
