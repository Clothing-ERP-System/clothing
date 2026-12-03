/**
 * Fail-closed test database safety guard.
 * Prevents any database-mutating test or subprocess from falling back to DATABASE_URL
 * or connecting to the operational `railway` database.
 */
export function assertIsolatedTestEnvironment(env = process.env) {
  if (env.ERP_TEST_MODE !== 'true') {
    throw new Error('ERP_TEST_MODE=true is required for isolated test database execution.');
  }

  const testUrlRaw = env.TEST_DATABASE_URL?.trim();
  if (!testUrlRaw) {
    throw new Error('TEST_DATABASE_URL is required; refusing to fall back to DATABASE_URL.');
  }

  const expectedHost = env.ERP_TEST_EXPECTED_DB_HOST?.trim().toLowerCase();
  const expectedPort = env.ERP_TEST_EXPECTED_DB_PORT?.trim();
  const expectedDb = env.ERP_TEST_EXPECTED_DB_NAME?.trim().toLowerCase();
  if (!expectedHost || !expectedPort || !expectedDb) {
    throw new Error(
      'ERP_TEST_EXPECTED_DB_HOST, ERP_TEST_EXPECTED_DB_PORT, and ERP_TEST_EXPECTED_DB_NAME must all be set.'
    );
  }

  let parsed;
  try {
    parsed = new URL(testUrlRaw);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid mysql:// URL.');
  }

  if (parsed.protocol !== 'mysql:') {
    throw new Error('TEST_DATABASE_URL must use the mysql:// protocol.');
  }

  const actualHost = parsed.hostname.toLowerCase();
  const actualPort = parsed.port || '3306';
  const actualDb = parsed.pathname.replace(/^\/+/, '').toLowerCase();

  if (!actualDb || actualDb === 'railway') {
    throw new Error('Refusing to run mutating tests against operational database `railway`.');
  }

  if (actualHost !== expectedHost) {
    throw new Error(`TEST_DATABASE_URL host (${actualHost}) does not match ERP_TEST_EXPECTED_DB_HOST (${expectedHost}).`);
  }
  if (actualPort !== expectedPort) {
    throw new Error(`TEST_DATABASE_URL port (${actualPort}) does not match ERP_TEST_EXPECTED_DB_PORT (${expectedPort}).`);
  }
  if (actualDb !== expectedDb) {
    throw new Error(`TEST_DATABASE_URL database (${actualDb}) does not match ERP_TEST_EXPECTED_DB_NAME (${expectedDb}).`);
  }

  if (env.DATABASE_URL) {
    try {
      const opParsed = new URL(env.DATABASE_URL.trim());
      const opDb = opParsed.pathname.replace(/^\/+/, '').toLowerCase();
      if (opDb === actualDb && opParsed.hostname.toLowerCase() === actualHost) {
        throw new Error('TEST_DATABASE_URL must target a distinct database from operational DATABASE_URL.');
      }
    } catch (err) {
      if (err.message.includes('distinct database')) throw err;
    }
  }

  return {
    host: parsed.hostname,
    port: Number(actualPort),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\/+/, ''),
  };
}

export async function verifyLiveTestDatabaseIdentity(connection, env = process.env) {
  const expected = assertIsolatedTestEnvironment(env);
  const [rows] = await connection.query('SELECT DATABASE() AS db');
  const liveDb = String(rows?.[0]?.db || '').toLowerCase();
  if (!liveDb || liveDb === 'railway' || liveDb !== expected.database.toLowerCase()) {
    throw new Error(`Live database identity check failed: expected ${expected.database}, got ${liveDb || 'none'}.`);
  }
  return liveDb;
}
