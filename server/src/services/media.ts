import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { config, cloudinaryEnabled } from '../config';
import { AppError } from '../utils';
import { logger } from '../logger';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const UPLOAD_ROOT = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? 'uploads');
export const PUBLIC_DIR = path.join(UPLOAD_ROOT, 'public');
const PRIVATE_DIR = path.join(UPLOAD_ROOT, 'private');

/** Detects the real image type from magic bytes; the client-declared MIME type is never trusted. */
export function detectImageType(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}
export function validateImage(buf: Buffer | undefined) {
  if (!buf || !buf.length) throw new AppError(400, 'file_required', 'An image file is required');
  if (buf.length > MAX_IMAGE_BYTES) throw new AppError(413, 'file_too_large', 'Image must be 5 MB or smaller');
  const type = detectImageType(buf);
  if (!type) throw new AppError(415, 'unsupported_file_type', 'Only JPEG, PNG or WebP images are allowed');
  return type;
}

let configured = false;
function setup() {
  if (configured) return;
  cloudinary.config({ cloud_name: config.cloudinary.cloudName, api_key: config.cloudinary.apiKey, api_secret: config.cloudinary.apiSecret, secure: true });
  configured = true;
}
const stream = (buf: Buffer, opts: Record<string, any>) =>
  new Promise<any>((resolve, reject) => cloudinary.uploader.upload_stream(opts, (e, r) => (e ? reject(e) : resolve(r))).end(buf));

/** Public product/promotion image. Cloudinary optimises on upload (max 1600px, auto quality) and delivers WebP/AVIF via f_auto. */
export async function uploadPublicImage(buf: Buffer): Promise<{ url: string; publicId: string }> {
  const type = validateImage(buf);
  if (cloudinaryEnabled()) {
    setup();
    try {
      const r = await stream(buf, { folder: `${config.cloudinary.folder}/products`, resource_type: 'image', transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }] });
      return { url: r.secure_url, publicId: r.public_id };
    } catch (err) { logger.error({ err }, 'cloudinary upload failed'); throw new AppError(502, 'upload_failed', 'Image upload failed'); }
  }
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const name = `${randomBytes(10).toString('hex')}.${type}`;
  fs.writeFileSync(path.join(PUBLIC_DIR, name), buf);
  return { url: `/uploads/${name}`, publicId: `local:${name}` };
}

/** Payment evidence: stored as a PRIVATE asset (Cloudinary type "private" or a non-served local directory). Returns an opaque reference. */
export async function uploadReceipt(buf: Buffer): Promise<string> {
  const type = validateImage(buf);
  if (cloudinaryEnabled()) {
    setup();
    try {
      const r = await stream(buf, { folder: `${config.cloudinary.folder}/receipts`, resource_type: 'image', type: 'private' });
      return `cld:${r.public_id}|${r.format}`;
    } catch (err) { logger.error({ err }, 'cloudinary receipt upload failed'); throw new AppError(502, 'upload_failed', 'Receipt upload failed'); }
  }
  fs.mkdirSync(PRIVATE_DIR, { recursive: true });
  const name = `${randomBytes(12).toString('hex')}.${type}`;
  fs.writeFileSync(path.join(PRIVATE_DIR, name), buf);
  return `local:${name}`;
}
/** Resolves a receipt reference for an authorised admin: a short-lived signed URL, or a local file path. */
export function resolveReceipt(ref: string): { redirect?: string; file?: string } {
  if (ref.startsWith('cld:')) {
    setup();
    const [publicId, format] = ref.slice(4).split('|');
    return { redirect: cloudinary.utils.private_download_url(publicId, format, { resource_type: 'image', type: 'private', expires_at: Math.floor(Date.now() / 1000) + 300 }) };
  }
  const name = path.basename(ref.replace(/^local:/, ''));
  return { file: path.join(PRIVATE_DIR, name) };
}
/** Deletes images that are no longer referenced. Local-disk and Cloudinary supported; failures are logged, never thrown. */
export async function destroyImages(publicIds: string[]) {
  for (const id of publicIds) {
    try {
      if (id.startsWith('local:')) fs.rmSync(path.join(PUBLIC_DIR, path.basename(id.slice(6))), { force: true });
      else if (cloudinaryEnabled()) { setup(); await cloudinary.uploader.destroy(id); }
    } catch (err) { logger.warn({ err, id }, 'failed to delete image'); }
  }
}
