import { randomBytes } from 'node:crypto';
import { connectDB, runInTransaction } from '@/lib/db.js';
import User from '@/models/User.js';
import AuditLog from '@/models/AuditLog.js';
import { COOKIE_NAME, generateToken, hashPassword } from '@/lib/auth.js';
import { publicUser } from '@/lib/authorization.js';
import { errorResponse, fromError, successResponse } from '@/lib/api-response.js';
import { evaluatePasswordStrength } from '@/lib/password-policy.js';

export async function POST(request) {
  try {
    await connectDB();

    const userCount = await User.countDocuments();
    if (userCount === 0) {
      return errorResponse('First-time SuperAdmin setup is required before public signup', 409, {
        setupRequired: true,
      });
    }

    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!name || name.length < 2) {
      return errorResponse('Full name is required (minimum 2 characters)', 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorResponse('Enter a valid email address', 400);
    }

    const strength = evaluatePasswordStrength(password);
    if (!strength.isValid) {
      return errorResponse(
        'Password must be at least 12 characters with uppercase, lowercase, number, and symbol',
        400
      );
    }

    const passwordHash = await hashPassword(password);

    const created = await runInTransaction(async () => {
      const existing = await User.findOne({ email });
      if (existing) {
        return { error: errorResponse('An account with this email already exists', 409) };
      }

      // Public signup strictly assigns the lowest-privilege 'Viewer' role.
      // Any role/permissions supplied in the request body are ignored.
      const user = await User.create({
        name,
        email,
        password: passwordHash,
        role: 'Viewer',
        companyId: null,
        branch: '',
        department: '',
        isActive: true,
        failedLoginAttempts: 0,
      });

      await AuditLog.create({
        userName: name,
        action: 'SIGNUP',
        module: 'Auth',
        recordId: user._id.toString(),
        description: `Public account registered with Viewer role (${email})`,
      });

      return { user };
    });

    if (created.error) return created.error;

    const safeUser = publicUser(created.user, []);
    const token = generateToken({
      id: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    });
    const csrfToken = randomBytes(24).toString('hex');

    const response = successResponse({ user: safeUser }, 'Account created successfully', 201);
    const isProd = process.env.NODE_ENV === 'production';

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    response.cookies.set('csrf_token', csrfToken, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error) {
    return fromError(error, 503);
  }
}
