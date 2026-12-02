import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { adminAgent, customerAgent, placeOrder, setup } from './helpers';

let app: any; let admin: any; let catId: string;
const body = (over: any = {}) => ({ sku: 'T-001', nameEn: 'Test Item', nameAm: 'ሙከራ', categoryId: catId, price: 100, salePrice: null, unit: 'kg', stock: 10, available: true, featured: false, images: [], ...over });
beforeEach(async () => {
  ({ app } = await setup());
  admin = await adminAgent(app);
  catId = (await request(app).get('/api/v1/categories')).body.data[0].id;
});

describe('product management', () => {
  it('creates and edits a bilingual product, and records price/stock audit entries', async () => {
    const created = await admin.post('/api/v1/admin/products').send(body()).expect(201);
    expect(created.body.data).toMatchObject({ nameEn: 'Test Item', nameAm: 'ሙከራ', price: 100 });
    const id = created.body.data.id;
    const upd = await admin.put(`/api/v1/admin/products/${id}`).send(body({ price: 120, stock: 7 })).expect(200);
    expect(upd.body.data).toMatchObject({ price: 120, stock: 7 });
    const audit = (await admin.get('/api/v1/admin/audit?pageSize=100')).body.data.items.map((a: any) => a.action);
    expect(audit).toEqual(expect.arrayContaining(['product.created', 'product.price_changed', 'product.stock_changed']));
  });
  it('validates input and rejects duplicate SKUs', async () => {
    expect((await admin.post('/api/v1/admin/products').send(body({ price: -1 }))).status).toBe(422);
    const sale = await admin.post('/api/v1/admin/products').send(body({ salePrice: 150 }));
    expect(sale.body.error.details.salePrice).toBe('validation.sale_lt_price');
    expect((await admin.post('/api/v1/admin/products').send(body({ images: [{ url: 'javascript:alert(1)' }] }))).status).toBe(422);
    await admin.post('/api/v1/admin/products').send(body()).expect(201);
    expect((await admin.post('/api/v1/admin/products').send(body({ sku: 't-001' }))).status).toBe(409);
  });
  it('lets only administrators delete, and blocks deleting products that appear in orders', async () => {
    const id = (await admin.post('/api/v1/admin/products').send(body()).expect(201)).body.data.id;
    const { agent } = await customerAgent(app);
    expect((await agent.delete(`/api/v1/admin/products/${id}`)).status).toBe(403);
    await admin.delete(`/api/v1/admin/products/${id}`).expect(200);
    const { order } = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    expect(order.status).toBe('awaiting_payment');
    const rice = (await request(app).get('/api/v1/products/DEMO-GRF-004')).body.data;
    const del = await admin.delete(`/api/v1/admin/products/${rice.id}`);
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('product_has_orders');
  });
});

describe('storefront catalogue', () => {
  it('searches in English and Amharic, filters, sorts and paginates', async () => {
    const en = (await request(app).get('/api/v1/products?q=rice')).body.data;
    expect(en.items.map((p: any) => p.sku)).toContain('DEMO-GRF-004');
    const am = (await request(app).get('/api/v1/products?q=' + encodeURIComponent('ሩዝ'))).body.data;
    expect(am.total).toBe(1);
    const asc = (await request(app).get('/api/v1/products?sort=price_asc&pageSize=5')).body.data;
    const prices = asc.items.map((p: any) => p.salePrice ?? p.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(asc.items).toHaveLength(5);
    const range = (await request(app).get('/api/v1/products?minPrice=100&maxPrice=200&inStock=true')).body.data;
    expect(range.items.every((p: any) => (p.salePrice ?? p.price) >= 100 && (p.salePrice ?? p.price) <= 200)).toBe(true);
    const empty = (await request(app).get('/api/v1/products?q=zzzznothing')).body.data;
    expect(empty.total).toBe(0);
  });
  it('serves home sections and product detail with related products', async () => {
    const home = (await request(app).get('/api/v1/home')).body.data;
    expect(home.featured.length).toBeGreaterThan(0);
    expect(home.offers.every((p: any) => p.salePrice != null)).toBe(true);
    const p = (await request(app).get('/api/v1/products/DEMO-GRF-001')).body.data;
    const rel = (await request(app).get(`/api/v1/products/${p.id}/related`)).body.data;
    expect(rel.every((r: any) => r.categoryId === p.categoryId && r.id !== p.id)).toBe(true);
  });
});
