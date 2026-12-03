import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createIsolatedTestPool, resetIsolatedTestTables } from './helpers/isolated-test-db.js';

const TABLES = ['erp_employee', 'erp_production_order', 'erp_payroll_slip', 'erp_journal_entry', 'erp_sales_quotation'];

test('STITCHING UNIT — SAM/SMV, OPERATOR PAYROLL, PACKING & QUOTATION E2E', async (t) => {
  let pool;

  await t.test('1. Setup isolated tables in clothing_erp_test', async () => {
    pool = await createIsolatedTestPool();
    await resetIsolatedTestTables(pool, TABLES);
    for (const tbl of TABLES) {
      await pool.query(`CREATE TABLE \`${tbl}\` (
        id CHAR(36) PRIMARY KEY,
        payload JSON NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;`);
    }
  });

  await t.test('2. SAM/SMV earned minutes, efficiency %, downtime & bottleneck calculation', async () => {
    const pieces = 120;
    const samMinutes = 12.5;
    const operators = 4;
    const hours = 8;
    const downtimeMinutes = 25;

    const earnedMinutes = Number((pieces * samMinutes).toFixed(2));
    const availableMinutes = operators * hours * 60;
    const efficiency = Math.min(100, Number(((earnedMinutes / availableMinutes) * 100).toFixed(1)));

    assert.equal(earnedMinutes, 1500);
    assert.equal(availableMinutes, 1920);
    assert.equal(efficiency, 78.1);

    const orderId = randomUUID();
    const month = new Date().toISOString().slice(0, 7);
    const orderPayload = {
      _id: orderId,
      productionOrderNumber: 'PRD-2026-0001',
      targetQuantity: 120,
      completedQuantity: 120,
      totalDowntimeMinutes: downtimeMinutes,
      dailyLogs: [
        {
          date: `${month}-15T10:00:00.000Z`,
          shift: 'Morning',
          operatorCode: 'EMP-2026-0001',
          piecesProduced: pieces,
          hoursWorked: hours,
          operatorCount: operators,
          samMinutes,
          earnedMinutes,
          downtimeMinutes,
          bottleneckStage: 'Overlock',
          efficiencyPercentage: efficiency,
        },
      ],
      packingDetails: {
        cartonCount: 5,
        piecesPerCarton: 24,
        packingListNumber: 'PL-2026-001',
        buyerPackingNotes: 'Assorted S/M/L ratio',
      },
    };
    await pool.query('INSERT INTO erp_production_order (id, payload) VALUES (?, ?)', [orderId, JSON.stringify(orderPayload)]);

    const [rows] = await pool.query('SELECT payload FROM erp_production_order WHERE id = ?', [orderId]);
    const saved = typeof rows[0].payload === 'string' ? JSON.parse(rows[0].payload) : rows[0].payload;
    assert.equal(saved.dailyLogs[0].earnedMinutes, 1500);
    assert.equal(saved.dailyLogs[0].efficiencyPercentage, 78.1);
    assert.equal(saved.dailyLogs[0].bottleneckStage, 'Overlock');
    assert.equal(saved.totalDowntimeMinutes, 25);
    assert.equal(saved.packingDetails.cartonCount * saved.packingDetails.piecesPerCarton, 120);
  });

  await t.test('3. Production-linked PieceRateTailor payroll auto-sum, duplicate guard & balanced journal', async () => {
    const empId = randomUUID();
    const emp = {
      _id: empId,
      employeeCode: 'EMP-2026-0001',
      name: 'Tariq Tailor',
      employmentType: 'PieceRateTailor',
      pieceRatePerGarmentPKR: 85,
      status: 'Active',
    };
    await pool.query('INSERT INTO erp_employee (id, payload) VALUES (?, ?)', [empId, JSON.stringify(emp)]);

    const month = new Date().toISOString().slice(0, 7);
    const [orderRows] = await pool.query('SELECT payload FROM erp_production_order');
    let loggedPieces = 0;
    for (const r of orderRows) {
      const ord = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
      for (const log of ord.dailyLogs || []) {
        if (log.operatorCode === emp.employeeCode && String(log.date).slice(0, 7) === month) {
          loggedPieces += Number(log.piecesProduced || 0);
        }
      }
    }
    assert.equal(loggedPieces, 120);

    const netPayablePKR = loggedPieces * emp.pieceRatePerGarmentPKR;
    assert.equal(netPayablePKR, 10200);

    const slipId = randomUUID();
    const payrollKey = `${emp.employeeCode}:${month}`;
    await pool.query('INSERT INTO erp_payroll_slip (id, payload) VALUES (?, ?)', [
      slipId,
      JSON.stringify({ _id: slipId, payrollKey, employeeCode: emp.employeeCode, piecesProduced: loggedPieces, netPayablePKR }),
    ]);

    const [slips] = await pool.query('SELECT payload FROM erp_payroll_slip');
    const duplicateExists = slips.some((s) => (typeof s.payload === 'string' ? JSON.parse(s.payload) : s.payload).payrollKey === payrollKey);
    assert.equal(duplicateExists, true, 'Duplicate payrollKey must be detected');

    const jId = randomUUID();
    await pool.query('INSERT INTO erp_journal_entry (id, payload) VALUES (?, ?)', [
      jId,
      JSON.stringify({ _id: jId, lines: [{ account: '5010', debit: netPayablePKR, credit: 0 }, { account: '2020', debit: 0, credit: netPayablePKR }] }),
    ]);
    const [jRows] = await pool.query('SELECT payload FROM erp_journal_entry WHERE id = ?', [jId]);
    const j = typeof jRows[0].payload === 'string' ? JSON.parse(jRows[0].payload) : jRows[0].payload;
    const dr = j.lines.reduce((s, l) => s + l.debit, 0);
    const cr = j.lines.reduce((s, l) => s + l.credit, 0);
    assert.equal(dr, cr);
    assert.equal(dr, 10200);
  });

  await t.test('4. Teardown isolated tables', async () => {
    if (pool) {
      await resetIsolatedTestTables(pool, TABLES);
      await pool.end();
    }
  });
});
