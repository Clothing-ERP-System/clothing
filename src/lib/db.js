import mysql from 'mysql2/promise';
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import { assertIsolatedTestEnvironment, verifyLiveTestDatabaseIdentity } from './test-db-guard.js';

const globalForMySQL = globalThis;
const transactionStorage = new AsyncLocalStorage();
const taintedConnections = new Set();

export { transactionStorage };

/**
 * Mark the current transaction connection as tainted.
 * A tainted connection must be destroyed instead of returned to the pool,
 * because it may still hold session-level resources (e.g. advisory locks).
 */
export function taintConnection(connection) {
  if (connection) taintedConnections.add(connection);
}

/**
 * Release a connection back to the pool, or destroy it if it has been tainted.
 * A tainted connection may hold session-level state (e.g. advisory locks) that
 * must not be leaked to the next pool consumer.
 */
export async function releaseOrDestroyConnection(connection) {
  if (!connection) return;
  if (taintedConnections.has(connection)) {
    taintedConnections.delete(connection);
    try {
      await connection.destroy();
    } catch {
      // Best-effort destroy; if it fails, the connection is already dead.
    }
  } else {
    try {
      await connection.release();
    } catch {
      // Best-effort release; if it fails, the connection may be dead.
    }
  }
}

function requiredEnv(name) {
  const value = process.env[name];
  if (value == null || String(value).trim() === '') {
    throw new Error(`${name} is not configured. Set it in .env.local.`);
  }
  return value;
}

function resolveCaCert(caRaw) {
  if (!caRaw) return undefined;
  if (caRaw.includes('BEGIN CERTIFICATE')) {
    return caRaw.replace(/\\n/g, '\n');
  }
  if (fs.existsSync(caRaw)) {
    const fileContent = fs.readFileSync(caRaw, 'utf8');
    if (fileContent.includes('BEGIN CERTIFICATE')) return fileContent;
    throw new Error('Configured MYSQL_CA_CERT / MYSQL_SSL_CA file does not contain a valid PEM certificate.');
  }
  const decoded = Buffer.from(caRaw, 'base64').toString('utf8');
  if (decoded.includes('BEGIN CERTIFICATE')) {
    return decoded;
  }
  throw new Error(
    'Invalid MYSQL_CA_CERT / MYSQL_SSL_CA value. Provide a PEM certificate string, a valid PEM file path, or a base64-encoded PEM certificate.'
  );
}

function getSSLConfig(host) {
  if (process.env.MYSQL_SSL === 'false' || process.env.MYSQL_SSL === '0') {
    return undefined;
  }
  const caRaw = (process.env.MYSQL_CA_CERT || process.env.MYSQL_SSL_CA)?.trim();
  const ca = resolveCaCert(caRaw);
  if (ca) {
    return {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
      ca,
    };
  }
  if (process.env.MYSQL_SSL === 'true' || process.env.MYSQL_SSL === '1') {
    return {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    };
  }
  const normalizedHost = String(host || '').trim().toLowerCase();
  // Keep local MySQL development working without SSL
  if (!normalizedHost || normalizedHost === 'localhost' || normalizedHost === '127.0.0.1' || normalizedHost === '::1') {
    return undefined;
  }
  // Remote production hosts (Railway MySQL, etc.) require TLS certificate verification
  return {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
  };
}

function resolveConnectionSettings() {
  if (process.env.ERP_TEST_MODE === 'true') {
    return {
      ...assertIsolatedTestEnvironment(),
      isUrlConfigured: true,
    };
  }

  const primary = process.env.DATABASE_URL?.trim();
  const alias = process.env.MYSQL_PUBLIC_URL?.trim();

  if (primary && alias && primary !== alias) {
    throw new Error('Conflicting database configuration: DATABASE_URL and MYSQL_PUBLIC_URL have different values.');
  }

  const rawUrl = primary || alias;
  if (rawUrl) {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error('DATABASE_URL (or MYSQL_PUBLIC_URL) must be a valid mysql://USER:PASSWORD@HOST:PORT/DATABASE URL.');
    }
    if (parsed.protocol !== 'mysql:' && parsed.protocol !== 'mysql2:') {
      throw new Error(
        `Invalid DATABASE_URL / MYSQL_PUBLIC_URL format (expected mysql://USER:PASSWORD@HOST:PORT/DATABASE).`
      );
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
      throw new Error(
        `Invalid database host "${parsed.hostname}". Localhost fallback is prohibited; use your dedicated Clothing Railway MySQL URL.`
      );
    }
    if (hostname.endsWith('.railway.internal')) {
      throw new Error('DATABASE_URL points to a private *.railway.internal host. Use Railway MYSQL_PUBLIC_URL.');
    }
    const database = parsed.pathname.replace(/^\/+/, '');
    if (!database) {
      throw new Error('DATABASE_URL must include a database name.');
    }
    return {
      host: parsed.hostname,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database,
      isUrlConfigured: true,
    };
  }

  throw new Error('DATABASE_URL (or MYSQL_PUBLIC_URL) is required. Localhost MySQL fallback is disabled; configure your Railway MySQL URL.');
}

function createPool() {
  const settings = resolveConnectionSettings();
  const ssl = getSSLConfig(settings.host);
  const envLimit = Number(process.env.MYSQL_CONNECTION_LIMIT || (settings.isUrlConfigured ? 5 : 10));
  const connectionLimit = Number.isFinite(envLimit) && envLimit >= 1 && envLimit <= 50 ? Math.floor(envLimit) : 5;

  return mysql.createPool({
    host: settings.host,
    port: settings.port,
    user: settings.user,
    password: settings.password,
    database: settings.database,
    waitForConnections: true,
    connectionLimit,
    maxIdle: connectionLimit,
    idleTimeout: 60000,
    queueLimit: 0,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    charset: 'utf8mb4',
    timezone: 'Z',
    ...(ssl ? { ssl } : {}),
  });
}

function getPool() {
  if (!globalForMySQL.mysqlPool) {
    globalForMySQL.mysqlPool = createPool();
  }
  return globalForMySQL.mysqlPool;
}

export const pool = {
  getConnection: (...args) => getPool().getConnection(...args),
  query: (...args) => (transactionStorage.getStore() || getPool()).query(...args),
  execute: (...args) => (transactionStorage.getStore() || getPool()).execute(...args),
};

export async function runInTransaction(callback, onSettle) {
  if (transactionStorage.getStore()) return callback();

  const connection = await getPool().getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const result = await transactionStorage.run(connection, callback);
    if (result && typeof result.status === 'number' && result.status >= 400) {
      transactionStarted = false;
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('MySQL transaction rollback failed:', rollbackError);
        throw rollbackError;
      }
      return result;
    }
    await connection.commit();
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('MySQL transaction rollback failed:', rollbackError);
      }
    }
    throw error;
  } finally {
    if (onSettle) {
      try {
        await onSettle(connection);
      } catch (error) {
        taintConnection(connection);
        console.error('onSettle callback failed:', error);
      }
    }
    await releaseOrDestroyConnection(connection);
  }
}

export function getConfiguredDatabaseName() {
  try {
    return resolveConnectionSettings().database;
  } catch {
    return process.env.MYSQL_DATABASE || 'clothing_erp';
  }
}

export async function verifyAuthorizedErpDatabase(connection) {
  if (process.env.ERP_TEST_MODE === 'true') {
    await verifyLiveTestDatabaseIdentity(connection);
  } else {
    const settings = resolveConnectionSettings();
    const expectedHost = process.env.ERP_EXPECTED_DB_HOST?.trim().toLowerCase();
    if (expectedHost && settings.host.toLowerCase() !== expectedHost) {
      throw new Error('Configured database host does not match ERP_EXPECTED_DB_HOST allowlist.');
    }

    const expectedPort = process.env.ERP_EXPECTED_DB_PORT?.trim();
    if (expectedPort && String(settings.port) !== expectedPort) {
      throw new Error('Configured database port does not match ERP_EXPECTED_DB_PORT allowlist.');
    }

    const expectedDbName = process.env.ERP_EXPECTED_DB_NAME?.trim().toLowerCase();
    if (expectedDbName) {
      if (String(settings.database || '').toLowerCase() !== expectedDbName) {
        throw new Error('Configured database name does not match ERP_EXPECTED_DB_NAME allowlist.');
      }
      const [dbRows] = await connection.query('SELECT DATABASE() AS db');
      const liveDb = String(dbRows?.[0]?.db || '').toLowerCase();
      if (liveDb !== expectedDbName) {
        throw new Error('Connected database name does not match ERP_EXPECTED_DB_NAME allowlist.');
      }
    }
  }

  const [rows] = await connection.query('SHOW TABLES');
  const tableNames = rows.map((r) => String(Object.values(r)[0] || '').toLowerCase());
  if (tableNames.length === 0) return;

  const hasErpCore = tableNames.includes('erp_user') || tableNames.includes('erp_company');
  const nonErpTables = tableNames.filter((t) => !t.startsWith('erp_'));
  if (!hasErpCore && nonErpTables.length > 0) {
    throw new Error(
      'Refusing to connect or initialize ERP DOST schema in an unrelated database containing non-ERP tables.'
    );
  }
}

const TRANSIENT_NET_ERRORS = new Set([
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNRESET',
  'ETIMEDOUT',
  'PROTOCOL_CONNECTION_LOST',
]);

async function getConnectionWithRetry(attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await pool.getConnection();
    } catch (error) {
      lastError = error;
      if (!TRANSIENT_NET_ERRORS.has(error?.code) || attempt === attempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 300));
    }
  }
  throw lastError;
}

export async function connectDB() {
  const connection = await getConnectionWithRetry();
  try {
    await verifyAuthorizedErpDatabase(connection);
  } finally {
    connection.release();
  }
  if (!globalForMySQL.erpSchemaReady) {
    if (!globalForMySQL.erpSchemaPromise) {
      globalForMySQL.erpSchemaPromise = (async () => {
        const { initializeErpSchema } = await import('@/lib/schema.js');
        await initializeErpSchema();
        globalForMySQL.erpSchemaReady = true;
      })();
    }
    try {
      await globalForMySQL.erpSchemaPromise;
    } catch (error) {
      globalForMySQL.erpSchemaPromise = null;
      throw error;
    }
  }
  return getPool();
}

export async function allocateSequence(name) {
  const connection = await pool.getConnection();
  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS erp_sequences (
        sequence_name VARCHAR(80) NOT NULL PRIMARY KEY,
        sequence_value BIGINT UNSIGNED NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await connection.execute(
      `INSERT INTO erp_sequences (sequence_name, sequence_value)
       VALUES (?, LAST_INSERT_ID(1))
       ON DUPLICATE KEY UPDATE sequence_value = LAST_INSERT_ID(sequence_value + 1)`,
      [name]
    );
    const [rows] = await connection.query('SELECT LAST_INSERT_ID() AS sequenceValue');
    return Number(rows[0].sequenceValue);
  } finally {
    connection.release();
  }
}
