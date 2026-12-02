import { config } from '../config';
import { MemoryRepo } from './memory';
import { SheetsRepo } from './sheets';
import type { Repo } from './base';
import { logger } from '../logger';

export function createRepo(): Repo {
  if (config.storage === 'sheets') {
    const g = config.google;
    if (!g.sheetId || !g.clientEmail || !g.privateKey) throw new Error('STORAGE_DRIVER=sheets requires GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY');
    return new SheetsRepo(g);
  }
  if (config.isProd) logger.warn('Using in-memory storage in production: data will be lost on restart. Configure Google Sheets.');
  return new MemoryRepo(config.devDataFile);
}
