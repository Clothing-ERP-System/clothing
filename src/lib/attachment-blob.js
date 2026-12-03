import { createHash } from 'node:crypto';
import { pool, transactionStorage } from './db.js';

function getExecutor(conn) {
  return conn || transactionStorage.getStore() || pool;
}

export const ATTACHMENT_BLOB_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS erp_attachment_blob (
    attachment_id CHAR(36) PRIMARY KEY,
    mime_type VARCHAR(100) NOT NULL,
    size_bytes INT UNSIGNED NOT NULL,
    sha256 CHAR(64) NOT NULL,
    content LONGBLOB NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

export async function ensureAttachmentBlobTable(conn) {
  const executor = getExecutor(conn);
  await executor.query(ATTACHMENT_BLOB_TABLE_SQL);
}

export async function attachmentBlobTableExists(conn) {
  const executor = getExecutor(conn);
  const [rows] = await executor.query("SHOW TABLES LIKE 'erp_attachment_blob'");
  return rows.length > 0;
}

export async function saveAttachmentBlob(conn, { attachmentId, mimeType, bytes, sha256 }) {
  const executor = getExecutor(conn);
  const computedHash = sha256 || createHash('sha256').update(bytes).digest('hex');
  await executor.query(
    `INSERT INTO erp_attachment_blob (attachment_id, mime_type, size_bytes, sha256, content)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       mime_type = VALUES(mime_type),
       size_bytes = VALUES(size_bytes),
       sha256 = VALUES(sha256),
       content = VALUES(content),
       updated_at = CURRENT_TIMESTAMP`,
    [String(attachmentId), mimeType, bytes.length, computedHash, bytes]
  );
  return computedHash;
}

export async function readAttachmentBlob(conn, attachmentId) {
  const executor = getExecutor(conn);
  const [rows] = await executor.query(
    'SELECT attachment_id, mime_type, size_bytes, sha256, content FROM erp_attachment_blob WHERE attachment_id = ? LIMIT 1',
    [String(attachmentId)]
  );
  return rows[0] || null;
}

export async function deleteAttachmentBlob(conn, attachmentId) {
  const executor = getExecutor(conn);
  await executor.query('DELETE FROM erp_attachment_blob WHERE attachment_id = ?', [String(attachmentId)]);
}
