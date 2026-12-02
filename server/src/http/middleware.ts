import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { ZodTypeAny } from 'zod';
import { config } from '../config';
import { AppError } from '../utils';
import { repo } from '../store';
import { logger } from '../logger';

declare global {
  namespace Express {
    interface Request { user?: Record<string, any>; jti?: string; tokenExp?: number; validated?: any }
  }
}

export const COOKIE = 'fm_session';
const revoked = new Map<string, number>(); // jti -> exp (seconds). In-memory: see docs/SECURITY.md for multi-instance notes.

export const ah = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler => (req, res, next) => { fn(req, res, next).catch(next); };
export const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ data });

export function revokeSession(jti?: string, exp?: number) {
  if (!jti) return;
  revoked.set(jti, exp ?? Math.floor(Date.now() / 1000) + config.sessionHours * 3600);
  if (revoked.size > 2000) for (const [k, v] of revoked) if (v < Date.now() / 1000) revoked.delete(k);
}
export function issueSession(res: Response, user: Record<string, any>) {
  const token = jwt.sign({ tv: user.tokenVersion ?? 0, jti: randomUUID() }, config.jwtSecret, { subject: user.id, expiresIn: `${config.sessionHours}h` });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: config.sessionHours * 3600_000, path: '/' });
}
export const clearSession = (res: Response) => res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/' });

export const requestId: RequestHandler = (req, res, next) => {
  const id = randomUUID();
  (req as any).id = id;
  res.setHeader('X-Request-Id', id);
  next();
};

/** CSRF defence in depth (cookies are also SameSite=Lax): browsers always send Origin on cross-site writes, so a foreign Origin is rejected. */
export const originCheck: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !config.clientOrigins.includes(origin) && !(config.serveClient && origin === `${req.protocol}://${req.get('host')}`)) {
    return next(new AppError(403, 'bad_origin', 'Cross-origin request blocked'));
  }
  next();
};

export const authenticate: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  (async () => {
    try {
      const p = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
      if (revoked.has(p.jti as string)) return;
      const u = await repo().get('Users', p.sub as string);
      if (u && u.status === 'active' && (u.tokenVersion ?? 0) === p.tv) { req.user = u; req.jti = p.jti as string; req.tokenExp = p.exp; }
    } catch { /* invalid or expired token => anonymous */ }
  })().then(() => next(), next);
};

export const requireAuth: RequestHandler = (req, _res, next) => (req.user ? next() : next(new AppError(401, 'auth_required', 'Please sign in')));
export const requireRole = (...roles: string[]): RequestHandler => (req, _res, next) => {
  if (!req.user) return next(new AppError(401, 'auth_required', 'Please sign in'));
  if (!roles.includes(req.user.role)) return next(new AppError(403, 'forbidden', 'You do not have access to this resource'));
  next();
};
export const staff = requireRole('staff', 'admin');
export const adminOnly = requireRole('admin');

const fieldErrors = (err: import('zod').ZodError) => {
  const out: Record<string, string> = {};
  for (const i of err.issues) { const k = i.path.join('.') || '_'; if (!(k in out)) out[k] = i.message; } // first problem per field
  return out;
};
export const validate = (schema: ZodTypeAny, source: 'body' | 'query' = 'body'): RequestHandler => (req, _res, next) => {
  const r = schema.safeParse(source === 'body' ? req.body ?? {} : req.query);
  if (!r.success) return next(new AppError(422, 'validation_failed', 'Validation failed', fieldErrors(r.error)));
  if (source === 'body') req.body = r.data; else req.validated = r.data;
  next();
};

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(new AppError(404, 'not_found', 'Route not found'));
export const errorHandler = (err: any, req: Request, res: Response, _next: NextFunction) => {
  let status = 500, code = 'internal_error', message = 'Something went wrong', details: unknown;
  if (err instanceof AppError) { status = err.status; code = err.code; message = err.message; details = err.details; }
  else if (err?.code === 'LIMIT_FILE_SIZE') { status = 413; code = 'file_too_large'; message = 'File is too large'; }
  else if (err?.name === 'MulterError') { status = 400; code = 'upload_error'; message = 'Invalid upload'; }
  else if (err?.type === 'entity.too.large') { status = 413; code = 'payload_too_large'; message = 'Request body too large'; }
  else if (err instanceof SyntaxError && 'body' in err) { status = 400; code = 'invalid_json'; message = 'Malformed JSON'; }
  if (status >= 500) logger.error({ err, requestId: (req as any).id }, 'unhandled error');
  res.status(status).json({ error: { code, message: status >= 500 ? 'Something went wrong' : message, details, requestId: (req as any).id } });
};
