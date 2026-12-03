import User from '@/models/User.js';
import Role from '@/models/Role.js';
import Company from '@/models/Company.js';
import { getSessionUser, COOKIE_NAME } from '@/lib/auth.js';
import { connectDB, runInTransaction } from '@/lib/db.js';
import {
  errorResponse,
  forbiddenResponse,
  fromError,
  unauthorizedResponse,
} from '@/lib/api-response.js';
import { canAccessModule, permissionForAction } from '@/lib/role-access.js';
import { BUILT_IN_ROLES } from '@/lib/role-definitions.js';
import { checkCompanyMembership } from './company-isolation.js';

export function enforceCompanyMembership(user, company) {
  const result = checkCompanyMembership(user, company);
  return result.allowed ? null : forbiddenResponse(result.reason);
}

export function publicUser(user, rolePermissions) {
  return {
    id: String(user._id),
    name: user.name || '',
    email: user.email || '',
    role: user.role || '',
    companyId: user.companyId ? String(user.companyId) : null,
    branch: user.branch || '',
    department: user.department || '',
    permissions: Array.isArray(rolePermissions)
      ? rolePermissions
      : Array.isArray(user.permissions) ? user.permissions : [],
    isActive: user.isActive !== false,
  };
}

export async function getAuthenticatedUser() {
  let session;
  try {
    session = await getSessionUser();
  } catch (error) {
    console.error('Session verification failed:', error);
    return { response: errorResponse('Unable to verify the current session', 503) };
  }

  if (!session?.id) return { response: unauthorizedResponse() };

  let user;
  try {
    await connectDB();
    user = await User.findById(String(session.id));
  } catch (error) {
    console.error('Account authorization lookup failed:', error);
    return { response: errorResponse('Unable to verify account access right now', 503) };
  }

  if (!user || user.isActive === false) {
    const response = unauthorizedResponse('This account is no longer active');
    response.cookies.delete(COOKIE_NAME);
    return { response };
  }

  if (user.passwordChangedAt && session.iat) {
    const changedMs = new Date(user.passwordChangedAt).getTime();
    if (Number.isFinite(changedMs) && session.iat * 1000 < changedMs - 1000) {
      const response = unauthorizedResponse('Session expired after password change');
      response.cookies.delete(COOKIE_NAME);
      return { response };
    }
  }

  if (!BUILT_IN_ROLES.includes(user.role)) {
    try {
      const role = await Role.findOne({ name: user.role });
      if (!role) return { response: forbiddenResponse('This account has no configured role permissions') };
      user.permissions = Array.isArray(role.permissions) ? role.permissions : [];
    } catch (error) {
      console.error('Role permission lookup failed:', error);
      return { response: errorResponse('Unable to verify role permissions right now', 503) };
    }
  }

  return { user };
}

export async function authorizeUser(module, requiredAction, checkPermission = true) {
  const { user, response } = await getAuthenticatedUser();
  if (response) return { response };

  if (checkPermission && user.role === 'Viewer') {
    const company = await Company.findOne({});
    const membershipError = enforceCompanyMembership(user, company);
    if (membershipError) return { response: membershipError };
  }

  if (checkPermission && !await canAccessModule(user, module, requiredAction)) {
    return { response: forbiddenResponse() };
  }

  return { user };
}

export function withAuthorization(handler, module, operation = 'read', forcedAction = '', skipAuth = false) {
  return async (...args) => {
    if (skipAuth) {
      if (operation === 'write') {
        try {
          return await runInTransaction(() => handler(...args));
        } catch (error) {
          return fromError(error, 503);
        }
      }
      return handler(...args);
    }

    let requiredAction = forcedAction || (operation === 'read' ? 'view' : operation);
    if (!forcedAction && operation === 'write') {
      let action = '';
      try {
        const request = args[0];
        action = request && typeof request.clone === 'function'
          ? (await request.clone().json()).action
          : '';
      } catch {
        action = '';
      }
      requiredAction = permissionForAction(action, args[0]?.method || 'POST');
    }

    const companyInfoRead = module === 'administration' && operation === 'read';
    const { user, response } = companyInfoRead
      ? await authorizeUser(module, 'view', false)
      : await authorizeUser(module, requiredAction);
    if (response) return response;

    if (args[0]) args[0].user = user;
    const handlerArgs = args[0] ? [args[0], user, ...args.slice(1)] : [user];

    if (operation !== 'write') {
      try {
        return await handler(...handlerArgs);
      } catch (error) {
        return fromError(error, 503);
      }
    }

    // CSRF protection for state-changing write operations.
    // Validates the X-CSRF-Token header against the csrf_token cookie
    // set during login (double-submit cookie pattern).
    const csrfError = await validateCsrfToken(args[0]);
    if (csrfError) return csrfError;

    try {
      return await runInTransaction(() => handler(...handlerArgs), handler.onSettle);
    } catch (error) {
      return fromError(error, 503);
    }
  };
}

export async function validateCsrfToken(request) {
  if (!request || typeof request.headers.get !== 'function') return null;
  const { cookies } = await import('next/headers');
  const cookieStore = await cookies();
  const csrfCookie = String(cookieStore.get('csrf_token')?.value || '');
  const csrfHeader = String(request.headers.get('x-csrf-token') || '');
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return forbiddenResponse('CSRF token validation failed');
  }
  return null;
}
