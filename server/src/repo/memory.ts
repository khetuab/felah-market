import fs from 'node:fs';
import path from 'node:path';
import { BaseRepo, type Row } from './base';
import { TABLES, keyOf, type TableName } from './schema';
import { AppError, notFound } from '../utils';

/** In-memory repository: used by tests and as a safe development fallback (optionally persisted to a JSON file). */
export class MemoryRepo extends BaseRepo {
  private data = new Map<TableName, Row[]>();
  private timer: NodeJS.Timeout | null = null;
  constructor(private file?: string) { super(); for (const t of TABLES) this.data.set(t, []); }

  async init() {
    if (this.file && fs.existsSync(this.file)) {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      for (const t of TABLES) this.data.set(t, parsed[t] ?? []);
    }
  }
  /** Writes pending changes to disk immediately (called by CLI scripts before they exit). */
  flush() {
    if (!this.file) return;
    if (this.timer) clearTimeout(this.timer);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(Object.fromEntries(this.data)));
  }
  private persist() {
    if (!this.file) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      fs.mkdirSync(path.dirname(this.file!), { recursive: true });
      fs.writeFileSync(this.file!, JSON.stringify(Object.fromEntries(this.data)));
    }, 200);
    this.timer.unref?.();
  }
  private rows(t: TableName) { return this.data.get(t)!; }

  async list(table: TableName, filter?: (r: Row) => boolean) {
    const rows = this.rows(table).map((r) => structuredClone(r));
    return filter ? rows.filter(filter) : rows;
  }
  async get(table: TableName, key: string) {
    const r = this.rows(table).find((x) => x[keyOf(table)] === key);
    return r ? structuredClone(r) : null;
  }
  async insert(table: TableName, row: Row) {
    const full = this.prepareInsert(table, row);
    if (this.rows(table).some((x) => x[keyOf(table)] === full[keyOf(table)])) throw new AppError(409, 'duplicate_key', `${table} key exists`);
    this.rows(table).push(full);
    this.persist();
    return structuredClone(full);
  }
  async update(table: TableName, key: string, patch: Row) {
    const rows = this.rows(table);
    const i = rows.findIndex((x) => x[keyOf(table)] === key);
    if (i < 0) throw notFound(table);
    rows[i] = this.prepareUpdate(table, rows[i], patch);
    this.persist();
    return structuredClone(rows[i]);
  }
  async remove(table: TableName, key: string) {
    const rows = this.rows(table);
    const i = rows.findIndex((x) => x[keyOf(table)] === key);
    if (i < 0) throw notFound(table);
    rows.splice(i, 1);
    this.persist();
  }
}
