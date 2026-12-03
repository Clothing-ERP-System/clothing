/**
 * Pure check for Viewer company membership and object-level isolation.
 * Public signup creates Viewer users with companyId = null until an admin assigns them.
 */
export function checkCompanyMembership(user, company) {
  if (!user || user.role !== 'Viewer') {
    return { allowed: true };
  }
  if (!user.companyId) {
    return {
      allowed: false,
      reason: 'Account is pending company assignment by an administrator.',
    };
  }
  if (company?._id && String(user.companyId) !== String(company._id)) {
    return {
      allowed: false,
      reason: 'You do not have access to this company.',
    };
  }
  return { allowed: true };
}
