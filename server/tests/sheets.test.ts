import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { SheetsRepo } from '../src/repo/sheets';
import { setRepo } from '../src/store';
import { createApp } from '../src/http/app';
import { COLUMNS } from '../src/repo/schema';

/** Minimal in-memory fake of the Google Sheets v4 API surface used by SheetsRepo. */
class FakeSheets {
  tabs = new Map<string, { id: number; rows: any[][] }>();
  next = 1; appends = 0; getFailures = 0; failAppend = false; failStatus = 503;
  private tab(range: string) { const t = this.tabs.get(range.split('!')[0]); if (!t) throw new Error('no tab'); return t; }
  private err() { return Object.assign(new Error('boom'), { code: this.failStatus }); }
  spreadsheets: any = {
    get: async () => ({ data: { sheets: [...this.tabs].map(([title, t]) => ({ properties: { title, sheetId: t.id } })) } }),
    batchUpdate: async ({ requestBody }: any) => {
      const replies: any[] = [];
      for (const rq of requestBody.requests) {
        if (rq.addSheet) { const title = rq.addSheet.properties.title; const id = this.next++; this.tabs.set(title, { id, rows: [] }); replies.push({ addSheet: { properties: { title, sheetId: id } } }); }
        if (rq.deleteDimension) { const r = rq.deleteDimension.range; const t = [...this.tabs.values()].find((x) => x.id === r.sheetId)!; t.rows.splice(r.startIndex, 1); }
      }
      return { data: { replies } };
    },
    values: {
      get: async ({ range }: any) => {
        if (this.getFailures > 0) { this.getFailures--; throw this.err(); }
        const t = this.tab(range);
        const rows = range.endsWith('A1:ZZ1') ? (t.rows[0] ? [t.rows[0]] : []) : t.rows.slice(1);
        return { data: { values: rows.map((r) => r.map((c) => String(c))) } }; // FORMATTED_VALUE returns strings
      },
      append: async ({ range, requestBody }: any) => { this.appends++; if (this.failAppend) throw this.err(); this.tab(range).rows.push(...requestBody.values); return { data: {} }; },
      update: async ({ range, requestBody }: any) => { const n = Number(/A(\d+)$/.exec(range)![1]); this.tab(range).rows[n - 1] = requestBody.values[0]; return { data: {} }; },
    },
  };
}
const make = (fake = new FakeSheets()) => ({ fake, repo: new SheetsRepo({ sheetId: 'x', clientEmail: 'x', privateKey: 'x' }, { api: fake as any, ttlMs: 0, retryDelayMs: 1 }) });

describe('SheetsRepo against a fake Google Sheets API', () => {
  it('creates every worksheet with headers on init', async () => {
    const { fake, repo } = make(); await repo.init();
    expect(fake.tabs.size).toBe(Object.keys(COLUMNS).length);
    expect(fake.tabs.get('Products')!.rows[0]).toContain('salePrice');
  });
  it('round-trips typed rows (numbers, booleans, JSON, Amharic) and updates/removes in place', async () => {
    const { repo } = make(); await repo.init();
    await repo.insert('Products', { id: 'p1', sku: 'A', nameEn: 'Teff', nameAm: 'ጤፍ', price: 120.5, salePrice: null, stock: 3, available: true, images: [{ url: '/uploads/a.png' }] });
    await repo.insert('Products', { id: 'p2', sku: 'B', nameEn: 'Salt', price: 25, stock: 1 });
    const p1 = await repo.get('Products', 'p1');
    expect(p1).toMatchObject({ nameAm: 'ጤፍ', price: 120.5, salePrice: null, stock: 3, available: true, images: [{ url: '/uploads/a.png' }] });
    await repo.update('Products', 'p2', { stock: 9, available: true });
    expect(await repo.get('Products', 'p2')).toMatchObject({ stock: 9, available: true, sku: 'B' });
    await repo.remove('Products', 'p1');
    expect((await repo.list('Products')).map((r) => r.id)).toEqual(['p2']);
    await expect(repo.insert('Products', { id: 'p2' })).rejects.toMatchObject({ code: 'duplicate_key' });
  });
  it('stores formula-like text as plain text', async () => {
    const { fake, repo } = make(); await repo.init();
    await repo.insert('Users', { id: 'u1', phone: '+251911000000', name: '=HYPERLINK("http://evil")' });
    expect(fake.tabs.get('Users')!.rows[1][3]).toBe('=HYPERLINK("http://evil")'); // sent with valueInputOption RAW
    expect((await repo.get('Users', 'u1'))!.name).toBe('=HYPERLINK("http://evil")');
  });
  it('retries transient read failures with backoff', async () => {
    const { fake, repo } = make(); await repo.init();
    await repo.insert('Categories', { id: 'c1', slug: 'a' });
    fake.getFailures = 2;
    expect((await repo.list('Categories')).length).toBe(1);
  });
  it('surfaces a 503 storage_unavailable error when Google keeps failing, and never retries appends', async () => {
    const { fake, repo } = make(); await repo.init();
    fake.getFailures = 99;
    await expect(repo.list('Categories')).rejects.toMatchObject({ status: 503, code: 'storage_unavailable' });
    fake.getFailures = 0; fake.failAppend = true;
    await expect(repo.insert('Categories', { id: 'c2', slug: 'b' })).rejects.toMatchObject({ code: 'storage_unavailable' });
    expect(fake.appends).toBe(1);
  });
  it('the HTTP API reports a clean 503 (no stack, no internals) when the sheet is unreachable', async () => {
    const { fake, repo } = make(); await repo.init(); setRepo(repo);
    fake.getFailures = 99;
    const res = await request(createApp()).get('/api/v1/categories');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('storage_unavailable');
    expect(JSON.stringify(res.body)).not.toMatch(/boom|stack/);
  });
});
