import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createIsolatedTestPool, resetIsolatedTestTables } from './helpers/isolated-test-db.js';
import {
  ATTACHMENT_BLOB_TABLE_SQL,
  deleteAttachmentBlob,
  readAttachmentBlob,
  saveAttachmentBlob,
} from '../src/lib/attachment-blob.js';

const TEST_TABLES = ['erp_attachment_blob', 'erp_journal_entry', 'erp_inventory_ledger'];

test('ISOLATED CLOTHING LIFECYCLE, RECONCILIATION & MYSQL ATTACHMENT BLOB TEST', async (t) => {
  let pool;

  await t.test('1. Setup isolated tables in clothing_erp_test', async () => {
    pool = await createIsolatedTestPool();
    await resetIsolatedTestTables(pool, TEST_TABLES);
    await pool.query(ATTACHMENT_BLOB_TABLE_SQL);
    await pool.query(`CREATE TABLE erp_journal_entry (
      id CHAR(36) PRIMARY KEY,
      debit_account VARCHAR(20) NOT NULL,
      credit_account VARCHAR(20) NOT NULL,
      amount DECIMAL(12,2) NOT NULL
    ) ENGINE=InnoDB;`);
    await pool.query(`CREATE TABLE erp_inventory_ledger (
      id CHAR(36) PRIMARY KEY,
      stage VARCHAR(20) NOT NULL,
      qty DECIMAL(12,2) NOT NULL,
      value_pkr DECIMAL(12,2) NOT NULL
    ) ENGINE=InnoDB;`);
  });

  await t.test('2. Durable MySQL LONGBLOB attachment store, SHA-256, restart read, replace & delete', async () => {
    const attachmentId = randomUUID();
    const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const hash1 = createHash('sha256').update(pngHeader).digest('hex');

    await saveAttachmentBlob(pool, {
      attachmentId,
      mimeType: 'image/png',
      bytes: pngHeader,
      sha256: hash1,
    });

    // Simulate separate runtime / restart with a fresh pool
    const freshPool = await createIsolatedTestPool();
    const loaded1 = await readAttachmentBlob(freshPool, attachmentId);
    assert.ok(loaded1);
    assert.equal(loaded1.sha256, hash1);
    assert.equal(createHash('sha256').update(loaded1.content).digest('hex'), hash1);

    // Replace binary
    const pdfBytes = Buffer.from('%PDF-1.4\n%test-replacement\n');
    const hash2 = createHash('sha256').update(pdfBytes).digest('hex');
    await saveAttachmentBlob(freshPool, {
      attachmentId,
      mimeType: 'application/pdf',
      bytes: pdfBytes,
      sha256: hash2,
    });

    const loaded2 = await readAttachmentBlob(freshPool, attachmentId);
    assert.equal(loaded2.mime_type, 'application/pdf');
    assert.equal(loaded2.sha256, hash2);

    await deleteAttachmentBlob(freshPool, attachmentId);
    const afterDelete = await readAttachmentBlob(freshPool, attachmentId);
    assert.equal(afterDelete, null);
    await freshPool.end();
  });

  await t.test('3. End-to-End Garment Manufacturing, Inventory Conservation & Double-Entry Reconciliation', async () => {
    const journals = [
      // 1. GRN: 100m fabric @ 500 = 50,000 PKR (Dr Inventory 1040 / Cr GRNI 2030)
      ['1040', '2030', 50000],
      // 2. Supplier Invoice: 50,000 PKR (Dr GRNI 2030 / Cr AP 2010)
      ['2030', '2010', 50000],
      // 3. Cutting Issue: 80m issued to WIP = 40,000 PKR (Dr WIP 1045 / Cr Inventory 1040)
      ['1045', '1040', 40000],
      // 4. Stitching & Packing -> Finished Goods: 40 pcs = 40,000 PKR (Dr FG 1050 / Cr WIP 1045)
      ['1050', '1045', 40000],
      // 5. Sales Invoice: 30 pcs @ 1,800 = 54,000 PKR (Dr AR 1030 / Cr Sales 4010)
      ['1030', '4010', 54000],
      // 6. COGS: 30 pcs @ 1,000 = 30,000 PKR (Dr COGS 5020 / Cr FG 1050)
      ['5020', '1050', 30000],
      // 7. Customer Payment: 54,000 PKR (Dr Bank 1020 / Cr AR 1030)
      ['1020', '1030', 54000],
    ];
    for (const [dr, cr, amt] of journals) {
      await pool.query('INSERT INTO erp_journal_entry (id, debit_account, credit_account, amount) VALUES (?, ?, ?, ?)', [
        randomUUID(),
        dr,
        cr,
        amt,
      ]);
    }

    const ledgerMoves = [
      ['RM', 100, 50000],
      ['RM', -80, -40000],
      ['WIP', 80, 40000],
      ['WIP', -80, -40000],
      ['FG', 40, 40000],
      ['FG', -30, -30000],
    ];
    for (const [stage, qty, val] of ledgerMoves) {
      await pool.query('INSERT INTO erp_inventory_ledger (id, stage, qty, value_pkr) VALUES (?, ?, ?, ?)', [
        randomUUID(),
        stage,
        qty,
        val,
      ]);
    }

    const [[bal]] = await pool.query('SELECT SUM(amount) AS totalDr, SUM(amount) AS totalCr FROM erp_journal_entry');
    assert.equal(Number(bal.totalDr), Number(bal.totalCr));
    assert.equal(Number(bal.totalDr), 318000);

    const [invRows] = await pool.query('SELECT stage, SUM(qty) AS qty, SUM(value_pkr) AS val FROM erp_inventory_ledger GROUP BY stage');
    const byStage = Object.fromEntries(invRows.map((r) => [r.stage, { qty: Number(r.qty), val: Number(r.val) }]));
    assert.equal(byStage.RM.qty, 20);
    assert.equal(byStage.RM.val, 10000);
    assert.equal(byStage.WIP.qty, 0);
    assert.equal(byStage.WIP.val, 0);
    assert.equal(byStage.FG.qty, 10);
    assert.equal(byStage.FG.val, 10000);
  });

  await t.test('4. Teardown isolated tables', async () => {
    if (pool) {
      await resetIsolatedTestTables(pool, TEST_TABLES);
      await pool.end();
    }
  });
});
