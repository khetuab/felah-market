import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { changePasswordSchema, loginSchema, normalizeEthiopianPhone, profileSchema, registerSchema, resetConfirmSchema, resetRequestSchema } from '@felah/shared';
import { ah, clearSession, issueSession, ok, requireAuth, revokeSession, validate } from '../http/middleware';
import * as auth from '../services/auth';

export function authRouter(opts: { loginLimit: number }) {
  const r = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60_000, limit: opts.loginLimit, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => `${req.ip}|${normalizeEthiopianPhone(String(req.body?.phone ?? '')) ?? ''}`,
    handler: (_req, res) => res.status(429).json({ error: { code: 'too_many_attempts', message: 'Too many attempts. Try again later.' } }),
  });
  const signupLimiter = rateLimit({ windowMs: 60 * 60_000, limit: opts.loginLimit * 3, standardHeaders: true, legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: { code: 'too_many_attempts', message: 'Too many attempts. Try again later.' } }) });

  r.post('/auth/register', signupLimiter, validate(registerSchema), ah(async (req, res) => {
    const user = await auth.registerUser(req.body);
    issueSession(res, user);
    ok(res, { user: auth.publicUser(user) }, 201);
  }));
  r.post('/auth/login', limiter, validate(loginSchema), ah(async (req, res) => {
    const user = await auth.loginUser(req.body.phone, req.body.password, req.ip);
    issueSession(res, user);
    ok(res, { user: auth.publicUser(user) });
  }));
  r.post('/auth/logout', (req, res) => { revokeSession(req.jti, req.tokenExp); clearSession(res); ok(res, { ok: true }); });
  r.get('/auth/me', (req, res) => ok(res, { user: req.user ? auth.publicUser(req.user) : null }));
  r.post('/auth/password-reset/request', limiter, validate(resetRequestSchema), ah(async (req, res) => ok(res, await auth.requestPasswordReset(req.body.phone), 202)));
  r.post('/auth/password-reset/confirm', limiter, validate(resetConfirmSchema), ah(async (req, res) => ok(res, await auth.confirmPasswordReset(req.body.phone, req.body.code, req.body.password))));

  r.patch('/me', requireAuth, validate(profileSchema), ah(async (req, res) => ok(res, { user: auth.publicUser(await auth.updateProfile(req.user!.id, req.body)) })));
  r.post('/me/password', requireAuth, validate(changePasswordSchema), ah(async (req, res) => {
    const user = await auth.changePassword(req.user!.id, req.body.currentPassword, req.body.password);
    revokeSession(req.jti, req.tokenExp);
    issueSession(res, user);
    ok(res, { ok: true });
  }));
  return r;
}
