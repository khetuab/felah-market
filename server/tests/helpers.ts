import request from 'supertest';
import { MemoryRepo } from '../src/repo/memory';
import { setRepo } from '../src/store';
import { createApp } from '../src/http/app';
import { seedDemoData } from '../src/seed';
import { invalidateSettings } from '../src/services/settings';

export const ADMIN = { phone: '0911000000', password: 'Admin1234' };
// valid 1x1 PNG
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

export async function setup(opts: { loginLimit?: number; seed?: boolean } = {}) {
  const repo = new MemoryRepo();
  await repo.init();
  setRepo(repo);
  invalidateSettings();
  if (opts.seed !== false) await seedDemoData(repo, { admin: ADMIN });
  const app = createApp({ loginLimit: opts.loginLimit });
  return { repo, app };
}
export async function adminAgent(app: any) {
  const a = request.agent(app);
  await a.post('/api/v1/auth/login').send(ADMIN).expect(200);
  return a;
}
let counter = 0;
export async function customerAgent(app: any, phone?: string) {
  const a = request.agent(app);
  const p = phone ?? `09${String(20000000 + ++counter + Math.floor(Math.random() * 1000000)).slice(0, 8)}`;
  const res = await a.post('/api/v1/auth/register').send({ phone: p, password: 'Secret123', confirmPassword: 'Secret123', name: 'Test Buyer' }).expect(201);
  return { agent: a, user: res.body.data.user, phone: p };
}
export async function productBySku(app: any, sku: string) {
  const res = await request(app).get(`/api/v1/products/${sku}`).expect(200);
  return res.body.data;
}
export async function zones(app: any) { return (await request(app).get('/api/v1/delivery/zones')).body.data as any[]; }
export async function addAddress(agent: any, zoneId: string) {
  const res = await agent.post('/api/v1/addresses').send({ recipientName: 'Abebe Kebede', recipientPhone: '0912345678', zoneId, landmark: 'Near the market' }).expect(201);
  return res.body.data;
}
/** customer + address + one order of `items` (sku, qty) */
export async function placeOrder(app: any, items: [string, number][], opts: { agent?: any } = {}) {
  const buyer = opts.agent ? { agent: opts.agent } : await customerAgent(app);
  const zs = await zones(app);
  const addr = await addAddress(buyer.agent, zs[0].id);
  const lines = [];
  for (const [sku, q] of items) lines.push({ productId: (await productBySku(app, sku)).id, quantity: q });
  const res = await buyer.agent.post('/api/v1/checkout').set('Idempotency-Key', `k-${Math.random()}`).send({ items: lines, addressId: addr.id });
  return { ...buyer, res, order: res.body.data, addr, lines };
}
