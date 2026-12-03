# ERP DOST — Stitching Unit: Client Handover Guide

## 1. Production & Repository References
- **Production URL:** `https://clothing-theta-ebon.vercel.app`
- **GitHub Repository:** `https://github.com/Clothing-ERP-System/clothing.git`
- **Operational Database:** Railway MySQL (`gondola.proxy.rlwy.net:59640/railway`)

## 2. Owner Onboarding & Daily Workflow
1. Sign in at `https://clothing-theta-ebon.vercel.app/login` using your `SuperAdmin` account.
2. Complete `/onboarding` with your genuine company profile, financial year, currency (`PKR`), chart of accounts, warehouses, tax settings, and bank/cash accounts.
3. Manage users & roles in `/admin`. Public `/signup` accounts start as unassigned `Viewer` (`companyId: null`) and cannot view company data until assigned by an admin.
4. Core workflows: **Procurement** (`/procurement/*`), **Fabric/Trims/Dyeing** (`/fabric`, `/trims`, `/dyeing`), **Design & BOM** (`/design`), **Cutting & Production** (`/cutting`, `/production`, `/quality`), **Warehouse** (`/warehouse`), **Sales & POS** (`/sales`, `/sales/quotations`, `/pos`), and **Accounts & Reports** (`/accounts/*`, `/finance`).

## 3. Remaining Owner Configurations
- **SMTP Password Reset Emails (Optional):** Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `SMTP_FROM`, and `APP_URL` (`https://clothing-theta-ebon.vercel.app`) in Vercel Production when ready.
- **Release Tag:** Create `erp-dost-v1.0.0` only after completing owner UAT sign-off.
