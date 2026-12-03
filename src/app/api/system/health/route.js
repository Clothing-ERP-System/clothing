import { connectDB } from '@/lib/db.js';
import { errorResponse, successResponse } from '@/lib/api-response.js';
import { getAuthenticatedUser, withAuthorization } from '@/lib/authorization.js';

async function getSystemHealth() {
  try {
    const db = await connectDB();
    const { user } = await getAuthenticatedUser();

    if (user?.role === 'SuperAdmin') {
      const [rows] = await db.query('SELECT DATABASE() AS databaseName, VERSION() AS serverVersion');
      const info = rows?.[0] || {};
      return successResponse({
        status: 'connected',
        database: 'MySQL',
        databaseName: info.databaseName || null,
        serverVersion: info.serverVersion || null,
        usingDatabaseUrl: Boolean(process.env.DATABASE_URL?.trim() || process.env.MYSQL_PUBLIC_URL?.trim()),
      });
    }

    return successResponse({ status: 'connected' });
  } catch (error) {
    console.error('MySQL health check failed:', error?.message || error);
    return errorResponse('Service unavailable', 503);
  }
}

export const GET = withAuthorization(getSystemHealth, 'system', 'read', '', true);
