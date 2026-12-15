const nodemailer = require('nodemailer');

const DEFAULT_SENDER_NAME = 'Reality Nursing Care Center';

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
 * Resolves the formatted SMTP From header, defaulting sender name to
 * "Reality Nursing Care Center".
 *
 * @returns {string} Formatted email From string.
 */
const resolveFromAddress = () => {
  const configuredFrom = (process.env.SMTP_FROM || '').trim();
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

  return `${DEFAULT_SENDER_NAME} <noreply@realitynursingcare.tech>`;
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
 * Creates a configured Nodemailer transporter using environment SMTP credentials.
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
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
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
 * Dispatches an email through the configured `.tech` SMTP server, falling back
 * gracefully to console logging when SMTP credentials are absent or unreachable.
 *
 * @async
 * @param {object} params - Dispatch payload.
 * @param {string} params.to - Recipient email address.
 * @param {string} params.subject - Email subject line.
 * @param {string} params.html - HTML email body.
 * @param {string} params.text - Plaintext fallback body.
 * @param {string} params.devFallbackSummary - Console fallback log summary.
 * @returns {Promise<{ sent: boolean, fallback: boolean, messageId?: string, error?: string }>}
 */
const dispatchEmail = async ({ to, subject, html, text, devFallbackSummary }) => {
  const transporter = createTransporter();

  if (!transporter) {
    console.warn(
      `[EmailService] SMTP not configured. Console fallback for ${to} (${subject}): ${devFallbackSummary}`
    );
    return { sent: false, fallback: true };
  }

  try {
    const info = await transporter.sendMail({
      from: resolveFromAddress(),
      to,
      subject,
      text,
      html,
    });
    return {
      sent: true,
      fallback: false,
      messageId: info.messageId,
    };
  } catch (error) {
    console.warn(
      `[EmailService] Failed to send email to ${to} (${subject}): ${error.message}. Fallback summary: ${devFallbackSummary}`
    );
    return {
      sent: false,
      fallback: true,
      error: error.message,
    };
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
};
