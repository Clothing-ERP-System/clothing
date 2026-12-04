import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Customer duplicate-entry error normalization & Todo DELETE contract', async (t) => {
  await t.test('api-response.js and mysql-model.js normalize ER_DUP_ENTRY and errno 1062 to HTTP 409', () => {
    const apiResponse = fs.readFileSync(path.resolve('src/lib/api-response.js'), 'utf8');
    assert.match(apiResponse, /error\?\.code === 'ER_DUP_ENTRY' \|\| error\?\.errno === 1062/);
    assert.match(apiResponse, /return errorResponse\('A record with this unique value already exists', 409\)/);

    const mysqlModel = fs.readFileSync(path.resolve('src/lib/mysql-model.js'), 'utf8');
    assert.match(mysqlModel, /error\?\.code === 'ER_DUP_ENTRY' \|\| error\?\.errno === 1062/);
    assert.match(mysqlModel, /duplicate\.status = 409/);
  });

  await t.test('Sales customer endpoint checks duplicate phone with 409 and frontend uses query param for Todo DELETE', () => {
    const salesRoute = fs.readFileSync(path.resolve('src/app/api/sales/route.js'), 'utf8');
    assert.match(salesRoute, /Customer\.findOne\(\{\s*phone:\s*customerPhone\s*\}\)/);
    assert.match(salesRoute, /return errorResponse\('A customer with this phone number already exists', 409\)/);

    const dashboardPage = fs.readFileSync(path.resolve('src/app/page.js'), 'utf8');
    assert.match(dashboardPage, /apiFetch\(`\/api\/todos\?id=\$\{id\}`,\s*\{\s*method:\s*'DELETE'\s*\}\)/);
    assert.match(dashboardPage, /if \(res\.ok\) fetchTodosData\(\)/);

    const todosRoute = fs.readFileSync(path.resolve('src/app/api/todos/route.js'), 'utf8');
    assert.match(todosRoute, /searchParams\.get\('id'\)/);
    assert.match(todosRoute, /export const DELETE = withAuthorization\(deleteTodo, 'dashboard', 'write'\)/);
  });
});
