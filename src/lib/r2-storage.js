import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHash, randomUUID } from 'node:crypto';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/r2-storage.js is server-only');
}

export const MAX_R2_FILE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_R2_MIME_TYPES = {
  'application/pdf': (bytes) => bytes.subarray(0, 5).toString() === '%PDF-',
  'image/jpeg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/png': (bytes) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  'image/webp': (bytes) => bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP',
};

export function isR2Configured() {
  return Boolean(
    process.env.R2_ACCESS_KEY_ID?.trim() &&
    process.env.R2_SECRET_ACCESS_KEY?.trim() &&
    process.env.R2_BUCKET_NAME?.trim() &&
    (process.env.R2_ENDPOINT?.trim() || process.env.R2_ACCOUNT_ID?.trim())
  );
}

function getR2Client() {
  if (!isR2Configured()) {
    throw Object.assign(
      new Error('Cloudflare R2 storage is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, and R2_ENDPOINT.'),
      { status: 503 }
    );
  }

  const endpoint =
    process.env.R2_ENDPOINT?.trim() ||
    `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`;

  return {
    bucket: process.env.R2_BUCKET_NAME.trim(),
    client: new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim(),
      },
    }),
  };
}

export function validateR2Buffer(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw Object.assign(new Error('File payload is empty'), { status: 400 });
  }
  if (buffer.length > MAX_R2_FILE_BYTES) {
    throw Object.assign(new Error('File exceeds 10 MB maximum size limit'), { status: 400 });
  }
  const checker = ALLOWED_R2_MIME_TYPES[mimeType];
  if (!checker || !checker(buffer)) {
    throw Object.assign(new Error('Unsupported or invalid file content signature'), { status: 400 });
  }
}

export async function uploadPrivateR2Object({ moduleName, recordId, fileName, mimeType, buffer }) {
  validateR2Buffer(buffer, mimeType);
  const { client, bucket } = getR2Client();
  const safeExt = String(fileName || '').split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'bin';
  const objectKey = `private/${moduleName}/${recordId}/${randomUUID()}.${safeExt}`;
  const sha256Hash = createHash('sha256').update(buffer).digest('hex');

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: buffer,
      ContentType: mimeType,
    })
  );

  return { objectKey, sha256Hash, sizeBytes: buffer.length };
}

export async function getR2SignedDownloadUrl(objectKey, expiresInSeconds = 300) {
  const { client, bucket } = getR2Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
    { expiresIn: expiresInSeconds }
  );
}

export async function deletePrivateR2Object(objectKey) {
  const { client, bucket } = getR2Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}
