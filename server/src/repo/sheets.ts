import { auth as gauth, sheets as gsheets, type sheets_v4 } from '@googleapis/sheets';
import { BaseRepo, normalize, type Row } from './base';
import { COLUMNS, TABLES, fromCell, keyOf, toCell, type TableName } from './schema';
import { AppError, notFound, sleep } from '../utils';
import { logger } from '../logger';

export interface SheetsConfig { sheetId: string; clientEmail: string; privateKey: string }
const LAST_COL = 'ZZ';

/**
 * Google Sheets repository.
 * - Each worksheet = one table, row 1 = headers. Values are written with RAW input so cells such as
 *   "=SUM(...)" are stored as text (no formula injection).
 * - Reads are cached for `ttlMs`; every update/remove/insert re-reads the table first so row positions are fresh.
 * - Only idempotent calls (reads, in-place updates) are retried. Appends are NOT retried automatically
 *   because a repeated append could create duplicate rows.
 */
export class SheetsRepo extends BaseRepo {
  private api: sheets_v4.Sheets;
  private sheetIds = new Map<string, number>();
  private cache = new Map<TableName, { rows: Row[]; at: number }>();

  constructor(private cfg: SheetsConfig, private opts: { ttlMs?: number; api?: sheets_v4.Sheets; retryDelayMs?: number } = {}) {
    super();
    this.api = opts.api ?? gsheets({
      version: 'v4',
      auth: new gauth.JWT({ email: cfg.clientEmail, key: cfg.privateKey, scopes: ['https://www.googleapis.com/auth/spreadsheets'] }),
    });
  }
  private get ttl() { return this.opts.ttlMs ?? 10_000; }

  private async call<T>(fn: () => Promise<T>, retry: boolean): Promise<T> {
    const attempts = retry ? 4 : 1;
    let lastErr: any;
    for (let i = 0; i < attempts; i++) {
      try { return await fn(); } catch (e: any) {
        lastErr = e;
        const status = Number(e?.code ?? e?.status ?? e?.response?.status ?? 0);
        const transient = status === 429 || status >= 500 || ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN'].includes(e?.code);
        if (!retry || !transient || i === attempts - 1) break;
        await sleep((this.opts.retryDelayMs ?? 400) * 2 ** i);
      }
    }
    logger.error({ err: lastErr?.message }, 'google sheets call failed');
    throw new AppError(503, 'storage_unavailable', 'Data store temporarily unavailable');
  }

  async init() {
    const id = this.cfg.sheetId;
    const meta = await this.call(() => this.api.spreadsheets.get({ spreadsheetId: id }), true);
    for (const s of meta.data.sheets ?? []) if (s.properties?.title) this.sheetIds.set(s.properties.title, s.properties.sheetId!);
    const missing = TABLES.filter((t) => !this.sheetIds.has(t));
    if (missing.length) {
      const res = await this.call(() => this.api.spreadsheets.batchUpdate({ spreadsheetId: id, requestBody: { requests: missing.map((title) => ({ addSheet: { properties: { title } } })) } }), false);
      for (const r of res.data.replies ?? []) if (r.addSheet?.properties) this.sheetIds.set(r.addSheet.properties.title!, r.addSheet.properties.sheetId!);
    }
    for (const t of TABLES) {
      const head = await this.call(() => this.api.spreadsheets.values.get({ spreadsheetId: id, range: `${t}!A1:${LAST_COL}1` }), true);
      if (!head.data.values?.[0]?.length) {
        const expected = COLUMNS[t].map((c) => c.name);
        await this.call(() => this.api.spreadsheets.values.update({ spreadsheetId: id, range: `${t}!A1`, valueInputOption: 'RAW', requestBody: { values: [expected] } }), true);
      }
    }
  }

  private async load(t: TableName, force = false): Promise<Row[]> {
    const hit = this.cache.get(t);
    if (!force && hit && Date.now() - hit.at < this.ttl) return hit.rows;
    const res = await this.call(() => this.api.spreadsheets.values.get({ spreadsheetId: this.cfg.sheetId, range: `${t}!A2:${LAST_COL}` }), true);
    const cols = COLUMNS[t];
    const rows = (res.data.values ?? []).map((cells) => {
      const r: Row = {};
      cols.forEach((c, i) => { r[c.name] = fromCell(c.type, cells[i]); });
      return r;
    });
    this.cache.set(t, { rows, at: Date.now() });
    return rows;
  }
  private serialise(t: TableName, row: Row) { return COLUMNS[t].map((c) => toCell(c.type, row[c.name])); }

  async list(t: TableName, filter?: (r: Row) => boolean) {
    const rows = (await this.load(t)).filter((r) => r[keyOf(t)] !== '').map((r) => structuredClone(r));
    return filter ? rows.filter(filter) : rows;
  }
  async get(t: TableName, key: string) {
    const r = (await this.load(t)).find((x) => x[keyOf(t)] === key);
    return r ? structuredClone(r) : null;
  }
  async insert(t: TableName, row: Row) {
    const full = this.prepareInsert(t, row);
    const rows = await this.load(t, true);
    if (rows.some((x) => x[keyOf(t)] === full[keyOf(t)])) throw new AppError(409, 'duplicate_key', `${t} key exists`);
    await this.call(() => this.api.spreadsheets.values.append({
      spreadsheetId: this.cfg.sheetId, range: `${t}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [this.serialise(t, full)] },
    }), false);
    rows.push(full);
    this.cache.set(t, { rows, at: Date.now() });
    return structuredClone(full);
  }
  async update(t: TableName, key: string, patch: Row) {
    const rows = await this.load(t, true);
    const i = rows.findIndex((x) => x[keyOf(t)] === key);
    if (i < 0) throw notFound(t);
    const next = this.prepareUpdate(t, rows[i], patch);
    await this.call(() => this.api.spreadsheets.values.update({
      spreadsheetId: this.cfg.sheetId, range: `${t}!A${i + 2}`, valueInputOption: 'RAW', requestBody: { values: [this.serialise(t, next)] },
    }), true);
    rows[i] = normalize(t, next);
    this.cache.set(t, { rows, at: Date.now() });
    return structuredClone(rows[i]);
  }
  async remove(t: TableName, key: string) {
    const rows = await this.load(t, true);
    const i = rows.findIndex((x) => x[keyOf(t)] === key);
    if (i < 0) throw notFound(t);
    await this.call(() => this.api.spreadsheets.batchUpdate({
      spreadsheetId: this.cfg.sheetId,
      requestBody: { requests: [{ deleteDimension: { range: { sheetId: this.sheetIds.get(t)!, dimension: 'ROWS', startIndex: i + 1, endIndex: i + 2 } } }] },
    }), false);
    rows.splice(i, 1);
    this.cache.set(t, { rows, at: Date.now() });
  }
}
