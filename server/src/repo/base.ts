import { COLUMNS, keyOf, type TableName } from './schema';
import { now } from '../utils';

export type Row = Record<string, any>;

/**
 * Data-access contract. Google Sheets is the first implementation; a PostgreSQL/MongoDB
 * implementation only has to satisfy this interface. `lock` serialises critical sections
 * (stock, orders, payments) within a single server process.
 */
export interface Repo {
  init(): Promise<void>;
  list(table: TableName, filter?: (r: Row) => boolean): Promise<Row[]>;
  get(table: TableName, key: string): Promise<Row | null>;
  insert(table: TableName, row: Row): Promise<Row>;
  update(table: TableName, key: string, patch: Row): Promise<Row>;
  remove(table: TableName, key: string): Promise<void>;
  lock<T>(fn: () => Promise<T>): Promise<T>;
}

export function normalize(table: TableName, row: Row): Row {
  const out: Row = {};
  for (const c of COLUMNS[table]) {
    const v = row[c.name];
    out[c.name] = v === undefined ? (c.type === 'b' ? false : c.type === 's' ? '' : null) : v;
  }
  return out;
}

export abstract class BaseRepo implements Repo {
  private tail: Promise<unknown> = Promise.resolve();
  abstract init(): Promise<void>;
  abstract list(table: TableName, filter?: (r: Row) => boolean): Promise<Row[]>;
  abstract get(table: TableName, key: string): Promise<Row | null>;
  abstract insert(table: TableName, row: Row): Promise<Row>;
  abstract update(table: TableName, key: string, patch: Row): Promise<Row>;
  abstract remove(table: TableName, key: string): Promise<void>;

  /** NOT re-entrant: never call a function that takes the lock from inside a locked section. */
  lock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.tail.then(() => fn());
    this.tail = run.catch(() => undefined);
    return run;
  }

  protected prepareInsert(table: TableName, row: Row): Row {
    const t = now();
    const full: Row = { ...row };
    const names = COLUMNS[table].map((c) => c.name);
    if (names.includes('createdAt') && !full.createdAt) full.createdAt = t;
    if (names.includes('updatedAt') && !full.updatedAt) full.updatedAt = t;
    return normalize(table, full);
  }
  protected prepareUpdate(table: TableName, existing: Row, patch: Row): Row {
    const next = { ...existing, ...patch };
    if (COLUMNS[table].some((c) => c.name === 'updatedAt') && patch.updatedAt === undefined) next.updatedAt = now();
    return normalize(table, { ...next, [keyOf(table)]: existing[keyOf(table)] });
  }
}
