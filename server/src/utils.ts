import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export class AppError extends Error {
  constructor(public status: number, public code: string, message?: string, public details?: unknown) {
    super(message ?? code);
  }
}
export const notFound = (what = 'resource') => new AppError(404, 'not_found', `${what} not found`);
export const now = () => new Date().toISOString();
export const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString('hex')}`;
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
export const randomDigits = (n: number) => Array.from({ length: n }, () => randomInt(0, 10)).join('');
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
