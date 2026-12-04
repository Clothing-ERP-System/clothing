# ERP DOST — Final Client Readiness, Functional Audit & Release Guide

**Authorized Project Path:** `C:\Users\DELL\Desktop\clothing-erp-system`  
**Branch:** `main`  
**Operational Database:** Railway MySQL (`adaptable-recreation` / `gondola.proxy.rlwy.net:59640/railway`, MySQL `8.4.13`, strict TLS via `MYSQL_CA_CERT`)  
**Isolated Test Database:** `clothing_erp_test` (`erp_test_user`, privileges restricted to `clothing_erp_test.*` only; fail-closed via `ERP_TEST_MODE=true` + `TEST_DATABASE_URL`)  
**DMS Isolation:** `enchanting-manifestation` remains completely untouched.

---

## 1. Complete Frontend Page Inventory (55 Pages)

| Module Group (16 Total) | Routes (`src/app/**/page.js`) | Implementation | Runtime / Build |
| :--- | :--- | :--- | :--- |
| 1. Authentication & Setup | `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/setup-ownership` | Implemented | Built & Chrome-verified (`/login`, `/signup` 14 viewport checks) |
| 2. Dashboard | `/` | Implemented | Built & API-verified |
| 3. Onboarding & Administration | `/onboarding`, `/admin`, `/settings` | Implemented | Built & Isolated DB verified |
| 4. Accounts & Finance | `/accounts`, `/accounts/banks`, `/accounts/chart-of-accounts`, `/accounts/expenses`, `/accounts/expenses/new`, `/accounts/income`, `/accounts/income/new`, `/accounts/opening-balance`, `/finance` | Implemented | Built & Isolated DB verified |
| 5. Financial Reports | `/reports`, `/accounts/reports`, `/accounts/reports/account-balance`, `/accounts/reports/balance-sheet`, `/accounts/reports/cash-flow`, `/accounts/reports/expense-by-supplier`, `/accounts/reports/income-by-customer`, `/accounts/reports/profit-loss`, `/accounts/reports/sales-tax`, `/accounts/reports/statements`, `/accounts/reports/transactions`, `/accounts/reports/trial-balance` | Implemented | Built & Unit-verified |
| 6. Procurement | `/procurement`, `/procurement/historical-review`, `/procurement/quotations`, `/procurement/reconciliation`, `/procurement/requisitions`, `/procurement/residual-grni`, `/procurement/returns`, `/procurement/rfq`, `/procurement/stock-alerts`, `/procurement/supplier-invoices` | Implemented | Built & Unit-verified |
| 7. Fabric & Kora Kapra | `/fabric` | Implemented | Built & Unit-verified |
| 8. Trims & Accessories | `/trims` | Implemented | Built & Unit-verified |
| 9. Dyeing & Processing | `/dyeing` | Implemented | Built |
| 10. Design & BOM | `/design` | Implemented | Built |
| 11. Cutting & Bundles | `/cutting` | Implemented | Built |
| 12. Production & Stitching | `/production` | Implemented | Built & Unit-verified |
| 13. Quality Control | `/quality` | Implemented | Built |
| 14. Inventory & Warehouse | `/warehouse`, `/warehouse/locations` | Implemented | Built & Unit-verified |
| 15. Sales, POS & CRM | `/sales`, `/sales/quotations`, `/pos`, `/crm` | Implemented | Built & Unit-verified |
| 16. HR & Assets | `/hr`, `/assets` | Implemented | Built & Unit-verified |

---

## 2. Complete Backend API Inventory (33 Route Files, 62 Method-Route Endpoints)

- **Auth & System (9 endpoints):** `/api/auth/setup` (`GET, POST`), `/api/auth/login` (`POST`), `/api/auth/signup` (`POST`), `/api/auth/logout` (`POST`), `/api/auth/me` (`GET`), `/api/auth/forgot-password` (`POST`), `/api/auth/handover` (`GET, POST`), `/api/system/health` (`GET`)
- **Admin, Core & Utilities (19 endpoints):** `/api/administration` (`GET, POST`), `/api/approvals` (`GET, POST`), `/api/attachments` (`GET, POST, DELETE`), `/api/calendar` (`GET, POST, PATCH, DELETE`), `/api/todos` (`GET, POST, PATCH, DELETE`), `/api/dashboard` (`GET`), `/api/dashboard/stats` (`GET`), `/api/reports/export` (`GET`)
- **Manufacturing & Supply Chain (22 endpoints):** `/api/fabric` (`GET, POST`), `/api/trims` (`GET, POST`), `/api/dyeing` (`GET, POST`), `/api/design` (`GET, POST`), `/api/cutting` (`GET, POST`), `/api/production` (`GET, POST`), `/api/quality` (`GET, POST`), `/api/warehouse` (`GET, POST`), `/api/location` (`GET, POST`), `/api/procurement` (`GET, POST`), `/api/procurement/reconciliation` (`GET, POST`)
- **Commercial, Finance & Operations (12 endpoints):** `/api/sales` (`GET, POST`), `/api/pos` (`GET, POST`), `/api/crm` (`GET, POST`), `/api/finance` (`GET, POST`), `/api/hr` (`GET, POST`), `/api/assets` (`GET, POST`)

---

## 3. Complete CRUD & Action Verification Matrix

| Module | Frontend Route | API Route | Method | Business Action | Permission | DB Entity | Scenario & Outcome | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Auth Setup | `/login` | `/api/auth/setup` | `GET, POST` | Bootstrap SuperAdmin | `SETUP_SECRET` | `erp_user` | Single-use bootstrap; blocks repeat bootstrap when user exists | Verified |
| Login / Session | `/login` | `/api/auth/login`, `/api/auth/me`, `/api/auth/logout` | `POST, GET, POST` | Authenticate, inspect, logout | Public / Session | `erp_user`, `erp_login_rate_limit` | Bcrypt + JWT HTTP-only cookie + rate limit | Verified |
| Public Signup | `/signup` | `/api/auth/signup` | `POST` | Register `Viewer` (`companyId: null`) | Public | `erp_user`, `erp_audit_log` | Lowest-privilege `Viewer`; blocked from company data until assigned | Verified |
| Password Recovery | `/forgot-password`, `/reset-password` | `/api/auth/forgot-password` | `POST` | `REQUEST` / `RESET` | Public + Token | `erp_password_reset_token`, `erp_user` | Hashed single-use token + session revocation; SMTP wired (`nodemailer`), delivery blocked without `SMTP_*` | Partially Verified |
| Onboarding & Admin | `/onboarding`, `/admin`, `/settings` | `/api/administration` | `GET, POST` | Company create/update, users, roles, audit | `administration` / SuperAdmin | `erp_company`, `erp_user`, `erp_role`, `erp_audit_log` | Persists across restarts in `clothing_erp_test`; unassigned `Viewer` masked | Verified |
| Dashboard | `/` | `/api/dashboard`, `/api/dashboard/stats` | `GET` | 8 KPI cards & trends | `dashboard:view` + Company | Multiple `erp_*` | Company isolation enforced; PKR `Rs.` formatting verified | Verified |
| Finance & Reports | `/accounts/*`, `/finance` | `/api/finance`, `/api/reports/export` | `GET, POST` | COA, Journal, Expense, Income, P&L, BS, CF, Export | `finance` / `reports` | `erp_account_head`, `erp_journal_entry`, `erp_expense_record`, `erp_income_record` | Double-entry Debits === Credits & reversal protection verified | Verified |
| Procurement | `/procurement/*` | `/api/procurement`, `/api/procurement/reconciliation` | `GET, POST` | Requisition, RFQ, PO, GRN, Invoice, Return, GRNI Rec | `procurement` | `erp_purchase_order`, `erp_supplier_invoice`, `erp_grni_reconciliation`, `erp_residual_grni` | Supplier isolation, partial GRNI & duplicate `sourceKey` prevention | Verified |
| Manufacturing | `/fabric`, `/trims`, `/dyeing`, `/design`, `/cutting`, `/production`, `/quality` | `/api/fabric`, `/api/trims`, `/api/dyeing`, `/api/design`, `/api/cutting`, `/api/production`, `/api/quality` | `GET, POST` | Rolls, Trims, Dyeing, BOM, Cutting, WIP, QC | Module RBAC | `erp_fabric`, `erp_trim_item`, `erp_dye_*`, `erp_design_article`, `erp_cutting_order`, `erp_production_order`, `erp_quality_inspection` | Quantity conservation RM -> WIP -> FG & COGS verified in isolated DB | Verified |
| Warehouse & Locations | `/warehouse`, `/warehouse/locations` | `/api/warehouse`, `/api/location` | `GET, POST` | Stock adjust, transfer, bin locations | `warehouse` / `location` | `erp_warehouse_transfer`, `erp_location` | Bin-level isolation & negative stock prevention verified | Verified |
| Sales, POS & CRM | `/sales`, `/pos`, `/crm` | `/api/sales`, `/api/pos`, `/api/crm` | `GET, POST` | Quotation, Order, Dispatch, Return, POS, Leads | `sales` / `pos` / `crm` | `erp_sales_*`, `erp_pos_*`, `erp_crm_lead`, `erp_customer` | Reversal/COGS & WonOrder conversion verified | Verified |
| HR & Assets | `/hr`, `/assets` | `/api/hr`, `/api/assets` | `GET, POST` | Employees, Attendance, Payroll, Assets, Trips | `hr` / `assets` | `erp_employee`, `erp_payroll_slip`, `erp_asset`, `erp_vehicle_trip` | Asset NBV gain/loss & payroll expense flow verified | Verified |
| Attachments | Module Drawers | `/api/attachments` | `GET, POST, DELETE` | Upload, Download, Replace, Delete | Module RBAC + Branch + Company | `erp_attachment`, `erp_attachment_blob` | `LONGBLOB` + SHA-256 + restart read verified in `clothing_erp_test`; `railway` migration awaits owner approval | Verified (Test DB) |
| Calendar, Todos & Approvals | `/`, `/admin` | `/api/calendar`, `/api/todos`, `/api/approvals` | `GET, POST, PATCH, DELETE` | Events, Tasks, Approval Policies | Auth + Ownership | `erp_calendar_event`, `erp_todo`, `erp_approval_*` | Ownership & separation-of-duties verified | Verified |

---

## 4. Database Schema Inventory (48 `erp_*` Tables)

All 48 model classes across 39 files in `src/models/` are registered in `src/lib/schema.js` and initialized in `gondola.proxy.rlwy.net:59640/railway`:
`erp_account_head`, `erp_approval_policy`, `erp_approval_request`, `erp_asset`, `erp_attachment`, `erp_attendance_record`, `erp_audit_log`, `erp_calendar_event`, `erp_company`, `erp_crm_lead`, `erp_customer`, `erp_cutting_order`, `erp_design_article`, `erp_dye_job_card`, `erp_dye_recipe`, `erp_employee`, `erp_expense_record`, `erp_fabric`, `erp_grni_reconciliation`, `erp_handover_invitation`, `erp_income_record`, `erp_journal_entry`, `erp_location`, `erp_login_rate_limit`, `erp_marketing_campaign`, `erp_master_data`, `erp_password_reset_token`, `erp_payroll_slip`, `erp_pos_session`, `erp_pos_transaction`, `erp_production_order`, `erp_purchase_order`, `erp_purchase_requisition`, `erp_purchase_return`, `erp_quality_inspection`, `erp_residual_grni`, `erp_rfq`, `erp_role`, `erp_sales_order`, `erp_sales_quotation`, `erp_supplier`, `erp_supplier_invoice`, `erp_supplier_quotation`, `erp_todo`, `erp_trim_item`, `erp_user`, `erp_vehicle_trip`, `erp_warehouse_transfer`.

- **Operational Table Count (Post-Migration):** `49` tables (`48` core `erp_*` tables + additive `erp_attachment_blob` `LONGBLOB` table applied on `2026-12-03` after pre-migration backup `C:\Users\DELL\erp_dost_backups\railway_pre_attachment_migration_2026-12-03T06-42-12-047Z.json`, SHA-256 `d4b93e796f18ed15ed99b846b44baa8c2fcfb12d9b6e5d9768df1e7411eaa22b`).
- **GitHub & Vercel Production Status:**
  - **GitHub:** `https://github.com/Clothing-ERP-System/clothing.git` (`main` @ `38c1dec85139b48af6135877379979f78f105bea`)
  - **Vercel Project:** `zainab-asghars-projects/clothing` (`prj_KeynJGdwWz6eI4o3MciCbrK8hlbB`)
  - **Production URL:** `https://clothing-theta-ebon.vercel.app`
  - **Deployment ID:** `dpl_7b92Tjw2JpkWQTtMqvtSc3Qds8NZ` (`READY`, `target: production`, `91/91` routes)
  - **Production Smoke Tests:** `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/branding/*` returned `200`; `/api/system/health` returned `200` (`status: connected`); `/api/auth/setup` returned `200` (`setupRequired: false`); unauthenticated `/api/auth/me`, `/api/dashboard/stats`, `/api/finance`, `/api/attachments` returned `401`; headless Chrome verified `/login` and `/signup` at `1440x900` & `390x844` with `networkFailures: []`.

---

## 5. Verification Results & Environment Guide

- **All 11 Test Suites (`ERP_TEST_MODE=true`, `clothing_erp_test`):** `158/158` passed, `0` failed, `0` skipped (`blank-onboarding-bootstrap`, `clothing-lifecycle-and-attachments`, `dashboard-currency-audit`, `erpdost-desktop-verification`, `final-fixes-regression`, `non-zero-financial-audit`, `onboarding-company-persistence`, `production-functions`, `reversal-wip-safety`, `secure-client-handover`, `transaction-lock-unit`).
- **Environment Variable Inventory (No Secrets Exposed):**
  - **Operational (`.env.local` & Vercel Prod):** `DATABASE_URL`, `MYSQL_CA_CERT`, `MYSQL_SSL`, `MYSQL_CONNECTION_LIMIT`, `ERP_EXPECTED_DB_HOST`, `ERP_EXPECTED_DB_PORT`, `ERP_EXPECTED_DB_NAME`, `JWT_SECRET`, `SETUP_SECRET` (optional post-setup)
  - **Public:** `NEXT_PUBLIC_APP_NAME`
  - **Testing-Only (`.env.local` only, NEVER Vercel Prod):** `TEST_DATABASE_URL`, `ERP_TEST_MODE`, `ERP_TEST_EXPECTED_DB_HOST`, `ERP_TEST_EXPECTED_DB_PORT`, `ERP_TEST_EXPECTED_DB_NAME`
  - **SMTP (Optional for Password Reset Email):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `SMTP_FROM`, `APP_URL`
  - **Compatibility Alias:** `MYSQL_PUBLIC_URL` (must match `DATABASE_URL` if set)

---

## 6. Backup, Recovery & Rollback Procedure

- **Pre-Migration Backup Verified in `clothing_erp_test`:**
  - Backup File: `C:\Users\DELL\erp_dost_backups\railway_pre_attachment_migration_2026-12-03T06-42-12-047Z.json`
  - SHA-256: `d4b93e796f18ed15ed99b846b44baa8c2fcfb12d9b6e5d9768df1e7411eaa22b`
  - Isolated Restore Result: Restored `erp_user` (`1` row) and `erp_audit_log` (`1` row) into `clothing_erp_test` with verified SHA-256 match across `48` snapshot tables.
- **Application Rollback:**
  - Previous baseline commit: `43fc52aef8a96606bec54898781404ac3dee0797`
  - Deployed application commit: `38c1dec85139b48af6135877379979f78f105bea` (`dpl_7b92Tjw2JpkWQTtMqvtSc3Qds8NZ`)
  - To roll back Vercel without touching database records, promote a previous `READY` deployment in Vercel Dashboard (`zainab-asghars-projects/clothing`) or `git revert` on `main`. Never run `DROP TABLE` or `TRUNCATE` against `railway`.
- **Release Tag Policy:** Tag `erp-dost-v1.0.0` is deferred until the owner completes live production sign-in, `/onboarding`, and final acceptance sign-off.

---

## 7. Practical ERP DOST User Guide

1. **First Sign-In & Onboarding (`/login` -> `/onboarding`):**
   - Sign in at `https://clothing-theta-ebon.vercel.app/login` with your `SuperAdmin` account.
   - Complete the 7-step `/onboarding` wizard (Company Profile, Financial Year & Currency, Chart of Accounts, Warehouses/Locations, Tax Settings, Bank & Cash Accounts, Review).
2. **User & Role Management (`/admin`, `/settings`):**
   - Public `/signup` creates `Viewer` accounts (`companyId: null`) that are blocked from company data until an admin assigns their role/company/branch.
3. **Procurement & Inventory (`/procurement/*`, `/fabric`, `/trims`, `/warehouse`):**
   - Requisitions -> RFQ -> Supplier Quotations -> PO -> Goods Receiving (GRN) -> Supplier Invoice & GRNI Reconciliation.
4. **Manufacturing Lifecycle (`/design`, `/dyeing`, `/cutting`, `/production`, `/quality`):**
   - Design & BOM -> Dyeing -> Cutting Orders & Bundles -> Stitching / Daily Output -> QC Inspection -> Finishing & Packing.
5. **Sales, POS & Accounting (`/sales`, `/pos`, `/accounts/*`, `/finance`):**
   - Quotations -> Sales Orders / POS -> Dispatch & Invoicing -> Receipts/Payments -> Trial Balance, P&L, Balance Sheet, and Cash Flow.

---

## 8. Final Client Acceptance Status (Strict Separation)

- **Verified:** Codebase build (`91/91` routes), ESLint (`0` errors), all `11` test suites (`158/158` passed on `clothing_erp_test`), operational `49`-table schema + `erp_attachment_blob`, backup restore in `clothing_erp_test`, Vercel Production deployment (`https://clothing-theta-ebon.vercel.app`), public/protected route smoke tests, and unauthenticated UI checks.
- **Pending Owner UAT / Configuration:**
  1. Authenticated `SuperAdmin` production login + `/onboarding` completion with genuine company details (`erp_company` currently `0` rows).
  2. Optional `SMTP_*` + `APP_URL` credentials for live password-reset email delivery.
  3. Owner acceptance sign-off before tagging `erp-dost-v1.0.0`.

---

## 9. Final CRUD Defect Resolution & Hotfix Verification (`hotfix/customer-409-todo-verify`)

- **Customer Duplicate-Entry Handling (`409 Conflict`):**
  - Normalized MySQL duplicate-entry errors (`ER_DUP_ENTRY` / `errno === 1062`) to HTTP `409 Conflict` with friendly, SQL-free messages in `src/lib/api-response.js` (`fromError`) and `src/lib/mysql-model.js` (`mysqlError`), complementing the duplicate-phone `409` check in `src/app/api/sales/route.js` (`CREATE_CUSTOMER` / `UPDATE_CUSTOMER`).
  - Live `clothing_erp_test` verification:
    - Unique customer Create (`200`), Read (`1`), Update (`200`), Delete (`200`), post-delete Read (`0`).
    - Duplicate customer phone submission: HTTP `409` (`"A customer with this phone number already exists"`), existing customer record preserved (`"Unique Apparel Buyer"`).
- **Todo DELETE Contract Verification (`DELETE /api/todos?id=VALID_RECORD_ID`):**
  - Verified frontend dashboard (`src/app/page.js`) calls `apiFetch(\`/api/todos?id=${id}\`, { method: 'DELETE' })` with automatic `X-CSRF-Token` header (`src/lib/apiFetch.js`) and refreshes state via `fetchTodosData()`.
  - Live `clothing_erp_test` verification:
    - `POST /api/todos` (`200`), `GET /api/todos` (`1` item), `PATCH /api/todos` (`200`).
    - `DELETE /api/todos?id=...` unauthenticated (`401`), missing CSRF (`403`), missing ID (`400`), nonexistent ID (`404`), authorized valid ID (`200`), post-delete `GET /api/todos` (`0` items).
- **Final Regression Checks (Post-Fix):**
  - Automated Tests (`--test-concurrency=1`, `ERP_TEST_MODE=true` on `clothing_erp_test`): `167/167` passed (`0` failed, `0` skipped), including `tests/customer-duplicate-and-todo-delete.test.js`.
  - ESLint (`npx eslint src/ tests/`): `0` errors, `0` warnings.
  - Production Build (`npm run build`): `92/92` routes compiled cleanly.
  - Release tag `erp-dost-v1.0.0` remains deferred until owner onboarding and acceptance sign-off are completed.

---

## 10. Final Purple Branding, Pakistani Dress Assets & 55-Page Verification (`feat/erp-dost-purple-branding`)

- **Reference-Based Purple UI & Hanger Logo Suite:**
  - Updated global theme palette (`#7028E4`, `#5018B5`, `#351078`, `#210D50`, `#9747FF`, `#C4A7F5`, `#F3EDFF`, `#190B3F`, `#DDD4EF`) in `src/app/globals.css`, `src/app/layout.js`, `src/components/Sidebar.js`, `src/components/AuthLayout.js`, `src/components/ReceiptModal.js`, and `src/lib/report-export.js`.
  - Generated hanger-style logo suite (`public/branding/erp-dost-{logo,logo-dark,icon,app-icon}.{svg,png}`, `erp-dost-sidebar-logo.svg`, `favicon.png`, `src/app/icon.svg`).
  - Updated `public/branding/auth-hero.jpg` and `public/branding/signup-hero.jpg` so the studio mannequin wears an authentic royal purple and lavender Pakistani embroidered kameez and dupatta while preserving all studio props and zero embedded text/social logins.
  - Resolved input icon z-index layering (`main .bg-white` scoped to container elements + `z-10` on icons/toggles) so all input icons and eye toggles render crisply.
- **Railway MySQL Transient DNS Resilience (`src/lib/db.js`):**
  - Added bounded 3-attempt `getConnectionWithRetry` for transient network errors (`EAI_AGAIN`, `ENOTFOUND`, `ECONNRESET`, `ETIMEDOUT`, `PROTOCOL_CONNECTION_LOST`) while preserving strict `TLSv1.2`, `rejectUnauthorized: true`, `MYSQL_CA_CERT`, and database identity guards.
- **Final Comprehensive Verification:**
  - **All 55 Frontend Pages (Authenticated Chrome Sweep on `clothing_erp_test`):** `55/55` pages swept; `0` horizontal overflows, `0` invisible buttons, `0` broken images, `0` social login elements, `0` runtime exceptions, `0` HTTP 500s.
  - **Automated Regression Suite (`--test-concurrency=1`, `ERP_TEST_MODE=true`):** `167/167` passed (`0` failed, `0` skipped).
  - **ESLint (`npx eslint src/ tests/`):** `0` errors, `0` warnings.
  - **Production Build (`npm run build`):** `92/92` routes compiled cleanly.
  - **Operational Railway MySQL (`gondola.proxy.rlwy.net:59640/railway`):** `49` tables, `1` active `SuperAdmin`, `0` companies (strictly clean for genuine client onboarding); `ERP_TEST_MODE` unset; DMS and D: drive untouched.
