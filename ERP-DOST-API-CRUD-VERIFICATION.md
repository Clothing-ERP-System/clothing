# ERP DOST — Stitching Unit: API & CRUD Verification

- **API Route Files:** `33` (`src/app/api/**/route.js`)
- **HTTP Method-Route Handlers:** `62` (`GET`, `POST`, `PATCH`, `DELETE`)
- **Frontend-to-Backend Action Scan:** `0` missing frontend actions after adding `CREATE_SALES_QUOTATION`, `UPDATE_SALES_QUOTATION`, and `DELETE_SALES_QUOTATION` to `/api/sales`.

## Key CRUD & Workflow Safeguards
- **Immutable Posted Records:** Posted invoices, GRNs, stock movements, and journals cannot be arbitrarily deleted; controlled reversal/cancellation/adjustment workflows (`CANCEL_SALES_ORDER`, `PROCESS_SALES_RETURN`, `REVERSE_*`, `GRNI` adjustments) are enforced inside `runInTransaction`.
- **RBAC & Company Isolation:** `authorizeUser()` in `src/lib/authorization.js` enforces module/action permissions and `enforceCompanyMembership()` for `Viewer` accounts across all protected endpoints.
- **Attachments (`/api/attachments`):** Supports `GET`, `POST` (create & `replaceAttachmentId`), and `DELETE` backed by `erp_attachment_blob` (`LONGBLOB`, SHA-256 + magic-byte validation, `4 MB` serverless / `10 MB` local limit).
