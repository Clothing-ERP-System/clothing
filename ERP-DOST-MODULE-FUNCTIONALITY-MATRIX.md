# ERP DOST — Stitching Unit: Module Functionality Matrix

| # | Module Group | Frontend Routes | Backend API | Classification |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Authentication & Setup | `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/setup-ownership` | `/api/auth/*` | Implemented & Verified (SMTP delivery pending credentials) |
| 2 | Dashboard & Analytics | `/` | `/api/dashboard`, `/api/dashboard/stats` | Fully Implemented & Verified |
| 3 | Company, Onboarding & Admin | `/onboarding`, `/admin`, `/settings` | `/api/administration`, `/api/approvals` | Implemented & Isolated-DB Verified (Owner onboarding pending) |
| 4 | Merchandising & CRM | `/crm` | `/api/crm` | Implemented & Unit-Verified (`WonOrder` conversion) |
| 5 | Fabric & Kora Kapra | `/fabric` | `/api/fabric` | Fully Implemented & Verified |
| 6 | Trims & Accessories | `/trims` | `/api/trims` | Fully Implemented & Verified |
| 7 | Procurement & GRNI | `/procurement/*` (10 pages) | `/api/procurement`, `/api/procurement/reconciliation` | Fully Implemented & Verified |
| 8 | Dyeing & Washing | `/dyeing` | `/api/dyeing` | Implemented & Built |
| 9 | Design, Articles & BOM | `/design` | `/api/design` | Implemented & Built |
| 10 | Cutting & Bundles | `/cutting` | `/api/cutting` | Implemented & Built |
| 11 | Stitching & Production | `/production` | `/api/production` | Fully Implemented & Verified |
| 12 | Quality Control | `/quality` | `/api/quality` | Implemented & Built |
| 13 | Inventory & Warehouse | `/warehouse`, `/warehouse/locations` | `/api/warehouse`, `/api/location` | Fully Implemented & Verified |
| 14 | Sales, Quotations & POS | `/sales`, `/sales/quotations`, `/pos` | `/api/sales`, `/api/pos` | Fully Implemented & Verified (Quotation CRUD fixed) |
| 15 | HR, Payroll & Assets | `/hr`, `/assets` | `/api/hr`, `/api/assets` | Implemented & Unit-Verified |
| 16 | Finance, Reports, Attachments & Productivity | `/accounts/*`, `/finance`, `/reports` | `/api/finance`, `/api/reports/export`, `/api/attachments`, `/api/calendar`, `/api/todos` | Fully Implemented & Verified |
