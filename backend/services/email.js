const nodemailer = require('nodemailer');
require('dotenv').config();

let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host:   process.env.MAIL_HOST || 'smtp.gmail.com',
      port:   parseInt(process.env.MAIL_PORT) || 587,
      secure: process.env.MAIL_SECURE === 'true',
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS
      }
    });
  }
  return transporter;
}

const from = process.env.MAIL_FROM || 'LearnVault <noreply@learnvault.com>';
const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

async function sendMail(to, subject, html) {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) {
    console.log('[Email skipped - no MAIL_USER/MAIL_PASS configured]');
    console.log('Subject:', subject, '| To:', to);
    return;
  }
  try {
    await getTransporter().sendMail({ from, to, subject, html });
  } catch (err) {
    console.error('[Email error]', err.message);
  }
}

function emailVerificationTemplate(name, token) {
  const link = `${baseUrl}/pages/verify-email.html?token=${token}`;
  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:2rem;">
      <h2 style="color:#4F46E5;">Verify your email</h2>
      <p>Hi ${name}, thanks for joining LearnVault!</p>
      <p>Click the button below to verify your email address:</p>
      <a href="${link}" style="display:inline-block;background:#4F46E5;color:white;padding:0.75rem 2rem;border-radius:8px;text-decoration:none;font-weight:600;">Verify Email</a>
      <p style="color:#64748B;font-size:0.85rem;margin-top:1.5rem;">This link expires in 24 hours. If you didn't register, ignore this email.</p>
    </div>`;
}

function passwordResetTemplate(name, token) {
  const link = `${baseUrl}/pages/reset-password.html?token=${token}`;
  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:2rem;">
      <h2 style="color:#4F46E5;">Reset your password</h2>
      <p>Hi ${name}, we received a request to reset your password.</p>
      <a href="${link}" style="display:inline-block;background:#4F46E5;color:white;padding:0.75rem 2rem;border-radius:8px;text-decoration:none;font-weight:600;">Reset Password</a>
      <p style="color:#64748B;font-size:0.85rem;margin-top:1.5rem;">This link expires in 1 hour. If you didn't request this, ignore this email.</p>
    </div>`;
}

function documentApprovedTemplate(name, docTitle) {
  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:2rem;">
      <h2 style="color:#10B981;">Document Approved ✓</h2>
      <p>Hi ${name}, your document <strong>${docTitle}</strong> has been approved and is now live!</p>
      <p>You've earned <strong>10 points</strong> for sharing your knowledge.</p>
    </div>`;
}

function documentRejectedTemplate(name, docTitle, reason) {
  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:2rem;">
      <h2 style="color:#EF4444;">Document Not Approved</h2>
      <p>Hi ${name}, unfortunately your document <strong>${docTitle}</strong> was not approved.</p>
      <p><strong>Reason:</strong> ${reason}</p>
      <p>You can upload a revised version anytime.</p>
    </div>`;
}

module.exports = {
  sendMail,
  emailVerificationTemplate,
  passwordResetTemplate,
  documentApprovedTemplate,
  documentRejectedTemplate
};
