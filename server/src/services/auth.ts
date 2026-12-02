import bcrypt from 'bcryptjs';
import { config } from '../config';
import { repo } from '../store';
import { AppError, newId, now, randomDigits, safeEqual, sha256, notFound } from '../utils';
import { notifyAdmins } from './notifications';
import { audit } from './audit';
import type { PublicUser } from '@felah/shared';

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 4);

export const publicUser = (u: Record<string, any>): PublicUser => ({
  id: u.id, phone: u.phone, name: u.name, role: u.role, language: u.language, phoneVerified: u.phoneVerified, status: u.status, createdAt: u.createdAt,
});
export const hashPassword = (p: string) => bcrypt.hash(p, config.bcryptRounds);

export async function registerUser(input: { phone: string; password: string; name?: string }, role: 'customer' | 'staff' | 'admin' = 'customer') {
  const hash = await hashPassword(input.password);
  return repo().lock(async () => {
    const dup = await repo().list('Users', (u) => u.phone === input.phone);
    if (dup.length) throw new AppError(409, 'phone_taken', 'Phone number is already registered');
    return repo().insert('Users', {
      id: newId('usr'), phone: input.phone, passwordHash: hash, name: input.name ?? '', role, language: 'am',
      // No SMS provider exists, so ownership of the phone number is NOT verified.
      phoneVerified: false, status: 'active', tokenVersion: 0, lastLoginAt: '',
    });
  });
}

export async function loginUser(phone: string, password: string, ip?: string) {
  const user = (await repo().list('Users', (u) => u.phone === phone))[0];
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH); // constant-ish time whether or not the user exists
  if (!user || !ok) throw new AppError(401, 'invalid_credentials', 'Invalid phone number or password');
  if (user.status !== 'active') throw new AppError(403, 'account_suspended', 'This account is suspended');
  const updated = await repo().update('Users', user.id, { lastLoginAt: now() });
  if (user.role !== 'customer') await audit({ id: user.id, role: user.role }, 'admin.login', 'user', user.id, {}, ip);
  return updated;
}

export async function updateProfile(userId: string, patch: { name?: string; language?: 'am' | 'en' }) {
  return repo().update('Users', userId, patch);
}

export async function changePassword(userId: string, current: string, next: string) {
  const u = await repo().get('Users', userId);
  if (!u) throw notFound('user');
  if (!(await bcrypt.compare(current, u.passwordHash))) throw new AppError(400, 'wrong_password', 'Current password is incorrect');
  const hash = await hashPassword(next);
  return repo().update('Users', userId, { passwordHash: hash, tokenVersion: (u.tokenVersion ?? 0) + 1 });
}

/* ------------------------- password recovery (no SMS) -------------------------
 * Without an SMS provider the platform cannot prove phone ownership by itself, so recovery is admin-assisted:
 * 1) customer requests help -> admins are notified; 2) an admin verifies the customer out-of-band (e.g. a call to
 * the number on file) and issues a one-time 8-digit code; 3) the customer redeems it. Codes expire in 30 minutes,
 * are stored hashed, allow 5 attempts and invalidate all existing sessions when used. */
export async function requestPasswordReset(phone: string) {
  const user = (await repo().list('Users', (u) => u.phone === phone))[0];
  if (user && user.status === 'active') await notifyAdmins('password_reset_request', { phone: user.phone, userId: user.id });
  return { accepted: true }; // identical response whether or not the account exists
}
export async function issueResetCode(userId: string, actor: { id: string; role: string }, ip?: string) {
  const user = await repo().get('Users', userId);
  if (!user || user.role !== 'customer') throw notFound('customer');
  const code = randomDigits(8);
  await repo().insert('PasswordResets', { id: newId('rst'), userId, codeHash: sha256(code), attempts: 0, used: false, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() });
  await audit(actor, 'customer.reset_code_issued', 'user', userId, {}, ip);
  return { code, expiresInMinutes: 30 };
}
export async function confirmPasswordReset(phone: string, code: string, password: string) {
  const fail = () => new AppError(400, 'invalid_reset_code', 'Invalid or expired code');
  const user = (await repo().list('Users', (u) => u.phone === phone))[0];
  if (!user) throw fail();
  return repo().lock(async () => {
    const resets = (await repo().list('PasswordResets', (r) => r.userId === user.id && !r.used && r.expiresAt > now())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const reset = resets[0];
    if (!reset || reset.attempts >= 5) throw fail();
    if (!safeEqual(reset.codeHash, sha256(code))) {
      await repo().update('PasswordResets', reset.id, { attempts: reset.attempts + 1 });
      throw fail();
    }
    await repo().update('PasswordResets', reset.id, { used: true });
    await repo().update('Users', user.id, { passwordHash: await hashPassword(password), tokenVersion: (user.tokenVersion ?? 0) + 1 });
    return { ok: true };
  });
}
