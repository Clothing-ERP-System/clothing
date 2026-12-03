'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { evaluatePasswordStrength } from '../src/lib/password-policy.js';
import { BUILT_IN_ROLES } from '../src/lib/role-definitions.js';
import { validateR2Buffer } from '../src/lib/r2-storage.js';

test('ERP DOST Desktop — Railway, Auth, RBAC, R2 & Branding Verification', async (t) => {
  await t.test('1. Public signup Viewer role is registered with dashboard read-only and zero write permissions', async () => {
    assert.equal(BUILT_IN_ROLES.includes('Viewer'), true);
    const roleAccessSrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'lib', 'role-access.js'), 'utf8');
    assert.match(roleAccessSrc, /readModulesByRole\.Viewer\s*=\s*\['dashboard'\]/);
    assert.match(roleAccessSrc, /writeModulesByRole\.Viewer\s*=\s*\[\]/);
  });

  await t.test('2. Password policy enforces 12+ characters with 4 character classes', () => {
    assert.equal(evaluatePasswordStrength('Weak123!').isValid, false);
    assert.equal(evaluatePasswordStrength('StrongErpDost!2026').isValid, true);
  });

  await t.test('3. Railway DB layer rejects private *.railway.internal URLs and conflicting aliases', async () => {
    const { connectDB } = await import('../src/lib/db.js');
    const prevDb = process.env.DATABASE_URL;
    const prevPub = process.env.MYSQL_PUBLIC_URL;
    const prevTestMode = process.env.ERP_TEST_MODE;
    delete process.env.ERP_TEST_MODE;

    try {
      process.env.DATABASE_URL = 'mysql://root:pass@mysql.railway.internal:3306/railway';
      delete process.env.MYSQL_PUBLIC_URL;
      await assert.rejects(() => connectDB(), /MYSQL_PUBLIC_URL/i);

      process.env.DATABASE_URL = 'mysql://root:pass@host1.proxy.rlwy.net:12345/railway';
      process.env.MYSQL_PUBLIC_URL = 'mysql://root:pass@host2.proxy.rlwy.net:12345/railway';
      await assert.rejects(() => connectDB(), /Conflicting database configuration/i);
    } finally {
      if (prevTestMode !== undefined) process.env.ERP_TEST_MODE = prevTestMode;
      else delete process.env.ERP_TEST_MODE;
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
      else delete process.env.DATABASE_URL;
      if (prevPub !== undefined) process.env.MYSQL_PUBLIC_URL = prevPub;
      else delete process.env.MYSQL_PUBLIC_URL;
    }
  });

  await t.test('4. Cloudflare R2 buffer validation enforces size and magic-byte signatures', () => {
    assert.throws(() => validateR2Buffer(Buffer.alloc(0), 'application/pdf'), /empty/i);
    assert.throws(() => validateR2Buffer(Buffer.from('NOT_A_PDF'), 'application/pdf'), /invalid file content/i);
    assert.doesNotThrow(() => validateR2Buffer(Buffer.from('%PDF-1.7 ok'), 'application/pdf'));
    assert.doesNotThrow(() => validateR2Buffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'));
  });

  await t.test('5. ERP DOST branding & AI hero assets exist on disk and are non-empty', () => {
    const brandingDir = path.resolve(process.cwd(), 'public', 'branding');
    for (const file of ['erp-dost-logo.svg', 'erp-dost-logo-dark.svg', 'erp-dost-icon.svg', 'auth-hero.jpg']) {
      const full = path.join(brandingDir, file);
      assert.equal(fs.existsSync(full), true, `${file} must exist in public/branding`);
      const stat = fs.statSync(full);
      assert.ok(stat.size > 0, `${file} must be non-empty`);
    }
    const heroBytes = fs.readFileSync(path.join(brandingDir, 'auth-hero.jpg'));
    assert.equal(heroBytes[0], 0xff);
    assert.equal(heroBytes[1], 0xd8);
    assert.equal(heroBytes[2], 0xff);
  });

  await t.test('6. Health endpoint restricts diagnostic metadata to SuperAdmin only', () => {
    const healthSrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'app', 'api', 'system', 'health', 'route.js'), 'utf8');
    assert.match(healthSrc, /user\?\.role === 'SuperAdmin'/);
    assert.match(healthSrc, /return successResponse\(\{ status: 'connected' \}\)/);
  });

  await t.test('7. Password reset, Balance Sheet, and Cash Flow routes exist', () => {
    for (const rel of [
      'src/app/reset-password/page.js',
      'src/app/forgot-password/page.js',
      'src/app/signup/page.js',
      'src/app/accounts/reports/balance-sheet/page.js',
      'src/app/accounts/reports/cash-flow/page.js',
    ]) {
      assert.equal(fs.existsSync(path.resolve(process.cwd(), rel)), true, `${rel} must exist`);
    }
  });

  await t.test('8. Database target guard rejects unrelated Dispensary schema, partial URL, & invalid CA cert', async () => {
    const { verifyAuthorizedErpDatabase, connectDB } = await import('../src/lib/db.js');
    const prevTestMode = process.env.ERP_TEST_MODE;
    delete process.env.ERP_TEST_MODE;

    try {

    const fakeDispensaryConn = {
      query: async (sql) =>
        sql.includes('DATABASE()')
          ? [[{ db: 'railway' }]]
          : [[{ Tables_in_railway: 'patients' }, { Tables_in_railway: 'doctors' }, { Tables_in_railway: 'medicines' }]],
    };
    await assert.rejects(() => verifyAuthorizedErpDatabase(fakeDispensaryConn), /unrelated database/i);

    const fakeEmptyConn = {
      query: async (sql) => (sql.includes('DATABASE()') ? [[{ db: 'railway' }]] : [[]]),
    };
    await assert.doesNotReject(() => verifyAuthorizedErpDatabase(fakeEmptyConn));

    const prevDb = process.env.DATABASE_URL;
    const prevPub = process.env.MYSQL_PUBLIC_URL;
    const prevCa = process.env.MYSQL_SSL_CA;
    const prevCaCert = process.env.MYSQL_CA_CERT;
    const prevExpHost = process.env.ERP_EXPECTED_DB_HOST;
    const prevExpPort = process.env.ERP_EXPECTED_DB_PORT;
    const prevExpName = process.env.ERP_EXPECTED_DB_NAME;

    process.env.DATABASE_URL = 'mysql://u:p@gondola.proxy.rlwy.net:59640/railway';
    delete process.env.MYSQL_PUBLIC_URL;

    process.env.ERP_EXPECTED_DB_HOST = 'wrong.proxy.rlwy.net';
    await assert.rejects(() => verifyAuthorizedErpDatabase(fakeEmptyConn), /ERP_EXPECTED_DB_HOST/i);
    process.env.ERP_EXPECTED_DB_HOST = 'gondola.proxy.rlwy.net';

    process.env.ERP_EXPECTED_DB_PORT = '3306';
    await assert.rejects(() => verifyAuthorizedErpDatabase(fakeEmptyConn), /ERP_EXPECTED_DB_PORT/i);
    process.env.ERP_EXPECTED_DB_PORT = '59640';

    process.env.ERP_EXPECTED_DB_NAME = 'wrong_db';
    await assert.rejects(() => verifyAuthorizedErpDatabase(fakeEmptyConn), /ERP_EXPECTED_DB_NAME/i);
    process.env.ERP_EXPECTED_DB_NAME = 'railway';

    const fakeMismatchLiveDbConn = {
      query: async (sql) => (sql.includes('DATABASE()') ? [[{ db: 'other_db' }]] : [[]]),
    };
    await assert.rejects(() => verifyAuthorizedErpDatabase(fakeMismatchLiveDbConn), /ERP_EXPECTED_DB_NAME/i);

    const fakeValidLiveDbConn = {
      query: async (sql) => (sql.includes('DATABASE()') ? [[{ db: 'railway' }]] : [[]]),
    };
    await assert.doesNotReject(() => verifyAuthorizedErpDatabase(fakeValidLiveDbConn));

    delete process.env.ERP_EXPECTED_DB_HOST;
    delete process.env.ERP_EXPECTED_DB_PORT;
    delete process.env.ERP_EXPECTED_DB_NAME;

    delete process.env.DATABASE_URL;
    process.env.MYSQL_PUBLIC_URL = 'gondola.proxy.rlwy.net:59640';
    await assert.rejects(() => connectDB(), /Invalid DATABASE_URL \/ MYSQL_PUBLIC_URL format/i);

    process.env.DATABASE_URL = 'mysql://u:p@gondola.proxy.rlwy.net:59640/railway';
    delete process.env.MYSQL_PUBLIC_URL;
    delete process.env.MYSQL_CA_CERT;
    process.env.MYSQL_SSL_CA = 'invalid-non-pem-placeholder';
    await assert.rejects(() => connectDB(), /Invalid MYSQL_CA_CERT \/ MYSQL_SSL_CA/i);

    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    else delete process.env.DATABASE_URL;
    if (prevPub !== undefined) process.env.MYSQL_PUBLIC_URL = prevPub;
    else delete process.env.MYSQL_PUBLIC_URL;
    if (prevCa !== undefined) process.env.MYSQL_SSL_CA = prevCa;
    else delete process.env.MYSQL_SSL_CA;
    if (prevCaCert !== undefined) process.env.MYSQL_CA_CERT = prevCaCert;
    else delete process.env.MYSQL_CA_CERT;
    if (prevExpHost !== undefined) process.env.ERP_EXPECTED_DB_HOST = prevExpHost;
    else delete process.env.ERP_EXPECTED_DB_HOST;
    if (prevExpPort !== undefined) process.env.ERP_EXPECTED_DB_PORT = prevExpPort;
    else delete process.env.ERP_EXPECTED_DB_PORT;
    if (prevExpName !== undefined) process.env.ERP_EXPECTED_DB_NAME = prevExpName;
    else delete process.env.ERP_EXPECTED_DB_NAME;
    } finally {
      if (prevTestMode !== undefined) process.env.ERP_TEST_MODE = prevTestMode;
      else delete process.env.ERP_TEST_MODE;
    }
  });

  await t.test('9. Viewer company membership guard blocks unassigned and cross-company Viewers', async () => {
    const { checkCompanyMembership } = await import('../src/lib/company-isolation.js');

    const unassigned = checkCompanyMembership({ role: 'Viewer', companyId: null }, { _id: 'comp-1' });
    assert.equal(unassigned.allowed, false);

    const crossCompany = checkCompanyMembership({ role: 'Viewer', companyId: 'comp-2' }, { _id: 'comp-1' });
    assert.equal(crossCompany.allowed, false);

    const sameCompany = checkCompanyMembership({ role: 'Viewer', companyId: 'comp-1' }, { _id: 'comp-1' });
    assert.equal(sameCompany.allowed, true);

    const superAdmin = checkCompanyMembership({ role: 'SuperAdmin', companyId: null }, { _id: 'comp-1' });
    assert.equal(superAdmin.allowed, true);
  });

  await t.test('10. Fail-closed test guard rejects railway, missing TEST_DATABASE_URL, and DATABASE_URL fallback', async () => {
    const { assertIsolatedTestEnvironment, verifyLiveTestDatabaseIdentity } = await import('../src/lib/test-db-guard.js');

    assert.throws(
      () => assertIsolatedTestEnvironment({ ERP_TEST_MODE: 'true', DATABASE_URL: 'mysql://u:p@gondola.proxy.rlwy.net:59640/railway' }),
      /TEST_DATABASE_URL is required/i
    );

    assert.throws(
      () => assertIsolatedTestEnvironment({
        ERP_TEST_MODE: 'true',
        TEST_DATABASE_URL: 'mysql://u:p@gondola.proxy.rlwy.net:59640/railway',
        ERP_TEST_EXPECTED_DB_HOST: 'gondola.proxy.rlwy.net',
        ERP_TEST_EXPECTED_DB_PORT: '59640',
        ERP_TEST_EXPECTED_DB_NAME: 'railway',
      }),
      /operational database `railway`/i
    );

    const validEnv = {
      ERP_TEST_MODE: 'true',
      TEST_DATABASE_URL: 'mysql://erp_test_user:pass@gondola.proxy.rlwy.net:59640/clothing_erp_test',
      ERP_TEST_EXPECTED_DB_HOST: 'gondola.proxy.rlwy.net',
      ERP_TEST_EXPECTED_DB_PORT: '59640',
      ERP_TEST_EXPECTED_DB_NAME: 'clothing_erp_test',
      DATABASE_URL: 'mysql://root:pass@gondola.proxy.rlwy.net:59640/railway',
    };
    const parsed = assertIsolatedTestEnvironment(validEnv);
    assert.equal(parsed.database, 'clothing_erp_test');

    await assert.rejects(
      () => verifyLiveTestDatabaseIdentity({ query: async () => [[{ db: 'railway' }]] }, validEnv),
      /Live database identity check failed/i
    );
  });

  await t.test('11. Stitching Unit signup hero image and Sales Quotation CRUD handlers exist', () => {
    const signupHero = path.resolve(process.cwd(), 'public', 'branding', 'signup-hero.jpg');
    assert.equal(fs.existsSync(signupHero), true);
    const bytes = fs.readFileSync(signupHero);
    assert.ok(bytes.length > 0 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff);

    const salesRouteSrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'app', 'api', 'sales', 'route.js'), 'utf8');
    for (const action of [
      'CREATE_SALES_QUOTATION',
      'UPDATE_SALES_QUOTATION',
      'DELETE_SALES_QUOTATION',
      'CONVERT_SALES_QUOTATION_TO_ORDER',
    ]) {
      assert.ok(salesRouteSrc.includes(action), `Sales API must handle ${action}`);
    }
  });
});
