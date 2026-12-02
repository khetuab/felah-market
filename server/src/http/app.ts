import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { config } from '../config';
import { logger } from '../logger';
import { openapi } from '../openapi';
import { PUBLIC_DIR } from '../services/media';
import { adminRouter } from '../routes/admin';
import { authRouter } from '../routes/auth';
import { shopRouter } from '../routes/shop';
import { authenticate, errorHandler, notFoundHandler, originCheck, requestId } from './middleware';

export function createApp(opts: { loginLimit?: number } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  if (config.docsEnabled) {
    app.get('/api/openapi.json', (_req, res) => res.json(openapi));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  }

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => (req as any).id, quietReqLogger: true }));
  app.use(helmet({
    contentSecurityPolicy: { directives: { ...helmet.contentSecurityPolicy.getDefaultDirectives(), 'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'], 'upgrade-insecure-requests': config.isProd ? [] : null } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  }));
  app.use(compression());
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(originCheck);
  app.use(authenticate);

  app.use('/uploads', express.static(PUBLIC_DIR, { maxAge: '7d', index: false, dotfiles: 'deny' })); // public product images only
  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  const globalLimiter = rateLimit({ windowMs: 60_000, limit: config.isTest ? 100_000 : 300, standardHeaders: true, legacyHeaders: false });
  const api = express.Router();
  api.use(authRouter({ loginLimit: opts.loginLimit ?? (config.isTest ? 1000 : 10) }), shopRouter(), adminRouter());
  api.use(notFoundHandler);
  app.use('/api/v1', globalLimiter, api);

  const dist = path.resolve(process.cwd(), '../client/dist');
  if (config.serveClient && fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
