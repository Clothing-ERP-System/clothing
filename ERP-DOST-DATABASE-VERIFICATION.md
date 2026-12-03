# ERP DOST — Stitching Unit: Database Verification

- **Database Engine:** Railway MySQL `8.4.13` (`adaptable-recreation` / `gondola.proxy.rlwy.net:59640`)
- **TLS Security:** `minVersion: TLSv1.2`, `rejectUnauthorized: true`, verified `MYSQL_CA_CERT` (`TLS_AES_256_GCM_SHA384`)
- **Localhost / TiDB / External DBs:** None active. Legacy `127.0.0.1` fallback removed from `src/lib/db.js`.
- **Operational Database (`railway`):** `49` tables (`48` core `erp_*` models + `erp_attachment_blob`). Contains `1` active `SuperAdmin` (`erp_user`) and `0` companies (`erp_company`, awaiting genuine owner onboarding).
- **Isolated Test Database (`clothing_erp_test`):** Restricted user `erp_test_user` (`ALL PRIVILEGES ON clothing_erp_test.*` only; `railway` access verified blocked). Enforced by fail-closed `src/lib/test-db-guard.js`.
- **Pre-Migration Backup & Restore:** `C:\Users\DELL\erp_dost_backups\railway_pre_attachment_migration_2026-12-03T06-42-12-047Z.json` (SHA-256 `d4b93e796f18ed15ed99b846b44baa8c2fcfb12d9b6e5d9768df1e7411eaa22b`), restore verified in `clothing_erp_test`.
