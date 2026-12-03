import { createHash, randomBytes } from 'node:crypto';
import nodemailer from 'nodemailer';
import { connectDB, runInTransaction } from '@/lib/db.js';
import User from '@/models/User.js';
import PasswordResetToken from '@/models/PasswordResetToken.js';
import LoginRateLimit from '@/models/LoginRateLimit.js';
import AuditLog from '@/models/AuditLog.js';
import { hashPassword } from '@/lib/auth.js';
import { errorResponse, fromError, successResponse } from '@/lib/api-response.js';
import { evaluatePasswordStrength } from '@/lib/password-policy.js';

function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  );
}

function resolveAppBaseUrl(request) {
  const configured = process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return new URL(request.url).origin;
}

async function sendPasswordResetEmail({ toEmail, toName, resetUrl }) {
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port,
    secure,
    requireTLS: !secure,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS,
    },
  });
  const from = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER.trim();
  await transporter.sendMail({
    from,
    to: toEmail,
    subject: 'ERP DOST — Password Reset Request',
    text: `Hello ${toName || 'User'},\n\nUse the single-use link below within 30 minutes to reset your ERP DOST password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
  });
}

const RESET_IP_MAX_ATTEMPTS = 10;
const RESET_LOCKOUT_MINUTES = 15;

function getClientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function POST(request) {
  try {
    await connectDB();
    const body = await request.json();
    const action = String(body.action || 'REQUEST').toUpperCase();

    if (action === 'RESET') {
      const token = String(body.token || '').trim();
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (!token || !newPassword) {
        return errorResponse('Reset token and new password are required', 400);
      }

      const strength = evaluatePasswordStrength(newPassword);
      if (!strength.isValid) {
        return errorResponse(
          'Password must be at least 12 characters with uppercase, lowercase, number, and symbol',
          400
        );
      }

      const tokenHash = createHash('sha256').update(token).digest('hex');
      const nextHash = await hashPassword(newPassword);

      const outcome = await runInTransaction(async () => {
        const tokenRecord = await PasswordResetToken.findOne({ tokenHash });
        if (!tokenRecord || tokenRecord.usedAt || new Date(tokenRecord.expiresAt) <= new Date()) {
          return { error: errorResponse('Invalid or expired password reset token', 400) };
        }

        const lockedUser = await User.findByIdForUpdate(tokenRecord.userId);
        if (!lockedUser || lockedUser.isActive === false) {
          return { error: errorResponse('Account is unavailable for password reset', 400) };
        }

        tokenRecord.usedAt = new Date().toISOString();
        await tokenRecord.save();

        lockedUser.password = nextHash;
        lockedUser.failedLoginAttempts = 0;
        lockedUser.lockoutUntil = null;
        lockedUser.passwordChangedAt = new Date().toISOString();
        await lockedUser.save();

        await AuditLog.create({
          userName: lockedUser.name || '',
          action: 'PASSWORD_RESET',
          module: 'Auth',
          recordId: lockedUser._id.toString(),
          description: 'Password reset completed via single-use token',
        });

        return { ok: true };
      });

      if (outcome.error) return outcome.error;
      return successResponse({}, 'Password has been reset successfully');
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorResponse('Enter a valid email address', 400);
    }

    const ipHash = createHash('sha256').update(`reset:${getClientIp(request)}`).digest('hex');
    const rateCheck = await runInTransaction(async () => {
      const existingRate = await LoginRateLimit.findOne({ ipHash });
      const rate = existingRate ? await LoginRateLimit.findByIdForUpdate(existingRate._id) : null;
      const now = new Date();
      if (rate?.lockedUntil && new Date(rate.lockedUntil) > now) {
        return { blocked: true };
      }
      const attempts = (rate?.lockedUntil && new Date(rate.lockedUntil) <= now ? 0 : Number(rate?.failedAttempts || 0)) + 1;
      const lockedUntil = attempts >= RESET_IP_MAX_ATTEMPTS ? new Date(now.getTime() + RESET_LOCKOUT_MINUTES * 60000).toISOString() : null;
      if (rate) {
        rate.failedAttempts = attempts;
        rate.lockedUntil = lockedUntil;
        await rate.save();
      } else {
        await LoginRateLimit.create({ ipHash, failedAttempts: attempts, lockedUntil });
      }
      return { blocked: false };
    });

    if (rateCheck.blocked) {
      return errorResponse('Too many password reset requests. Please try again later.', 429);
    }

    if (!isSmtpConfigured()) {
      return errorResponse(
        'Outbound SMTP email delivery is not configured. Contact your administrator.',
        503
      );
    }

    const user = await User.findOne({ email });
    if (user && user.isActive !== false) {
      const rawToken = randomBytes(32).toString('hex');
      const tokenHash = createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      await PasswordResetToken.create({
        userId: String(user._id),
        tokenHash,
        expiresAt,
        usedAt: null,
      });
      const resetUrl = `${resolveAppBaseUrl(request)}/reset-password?token=${rawToken}`;
      try {
        await sendPasswordResetEmail({
          toEmail: user.email,
          toName: user.name,
          resetUrl,
        });
      } catch (mailError) {
        console.error('Password reset SMTP delivery failed:', mailError?.message || 'SMTP error');
        return errorResponse('Unable to send password reset email right now.', 503);
      }
    }

    return successResponse(
      { emailDeliveryConfigured: true },
      'If an active account matches that email, password reset instructions have been sent.'
    );
  } catch (error) {
    return fromError(error, 503);
  }
}
