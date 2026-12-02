import 'dotenv/config';

const env = process.env;
const nodeEnv = env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

if (isProd && (!env.JWT_SECRET || env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set to at least 32 characters in production');
}

export const config = {
  nodeEnv,
  isProd,
  isTest: nodeEnv === 'test',
  port: Number(env.PORT ?? 4000),
  clientOrigins: (env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  jwtSecret: env.JWT_SECRET ?? 'dev-only-secret-change-me-dev-only-secret',
  sessionHours: Number(env.SESSION_HOURS ?? 168),
  trustProxy: env.TRUST_PROXY === 'true' ? 1 : false,
  bcryptRounds: nodeEnv === 'test' ? 4 : 12,
  storage: (env.STORAGE_DRIVER ?? (env.GOOGLE_SHEET_ID ? 'sheets' : 'memory')) as 'memory' | 'sheets',
  devDataFile: env.DEV_DATA_FILE,
  google: {
    sheetId: env.GOOGLE_SHEET_ID ?? '',
    clientEmail: env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? '',
    privateKey: (env.GOOGLE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  },
  cloudinary: {
    cloudName: env.CLOUDINARY_CLOUD_NAME ?? '',
    apiKey: env.CLOUDINARY_API_KEY ?? '',
    apiSecret: env.CLOUDINARY_API_SECRET ?? '',
    folder: env.CLOUDINARY_FOLDER ?? 'felah-market',
  },
  docsEnabled: env.DOCS_ENABLED ? env.DOCS_ENABLED === 'true' : !isProd,
  serveClient: env.SERVE_CLIENT === 'true',
  bootstrapAdmin: { phone: env.ADMIN_BOOTSTRAP_PHONE ?? '', password: env.ADMIN_BOOTSTRAP_PASSWORD ?? '' },
};
export const cloudinaryEnabled = () => Boolean(config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret);
