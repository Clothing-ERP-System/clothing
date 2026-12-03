import mysql from 'mysql2/promise';
import { assertIsolatedTestEnvironment, verifyLiveTestDatabaseIdentity } from '../../src/lib/test-db-guard.js';

export async function createIsolatedTestPool() {
  const cfg = assertIsolatedTestEnvironment(process.env);
  const caRaw = (process.env.MYSQL_CA_CERT || process.env.MYSQL_SSL_CA)?.trim();
  if (!caRaw || !caRaw.includes('BEGIN CERTIFICATE')) {
    throw new Error('MYSQL_CA_CERT PEM is required for isolated Railway test DB TLS verification.');
  }
  const ca = caRaw.replace(/\\n/g, '\n');

  const pool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true, ca },
    waitForConnections: true,
    connectionLimit: 5,
  });

  const conn = await pool.getConnection();
  try {
    await verifyLiveTestDatabaseIdentity(conn, process.env);
  } finally {
    conn.release();
  }

  return pool;
}

export async function resetIsolatedTestTables(pool, tableNames) {
  const conn = await pool.getConnection();
  try {
    await verifyLiveTestDatabaseIdentity(conn, process.env);
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of tableNames) {
      if (!/^[a-zA-Z0-9_]+$/.test(table)) throw new Error(`Invalid table name: ${table}`);
      await conn.query(`DROP TABLE IF EXISTS \`${table}\``);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    conn.release();
  }
}
