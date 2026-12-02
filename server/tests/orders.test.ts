import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { adminAgent, customerAgent, addAddress, placeOrder, productBySku, setup, zones } from './helpers';
import { calcDeliveryFee, expireUnpaidOrders } from '../src/services/orders';

let app: any; let repo: any; let admin: any;
beforeEach(async () => { ({ app, repo } = await setup()); admin = await adminAgent(app); });
const stock = async (sku: string) => (await productBySku(app, sku)).stock as number;
const payOrder = (buyer: any, orderId: string, reference: string) => buyer.agent.post(`/api/v1/orders/${orderId}/payment`).field('reference', reference);

describe('cart quote and delivery fee', () => {
  it('calculates subtotal, sale discount, delivery fee and total on the server', async () => {
    const zs = await zones(app);
    const tomato = await productBySku(app, 'DEMO-GRF-002'); // 50, sale 45
    const rice = await productBySku(app, 'DEMO-GRF-004'); // 480
    const q = (await request(app).post('/api/v1/cart/quote').send({ items: [{ productId: tomato.id, quantity: 2 }, { productId: rice.id, quantity: 2 }], zoneId: zs[0].id }).expect(200)).body.data;
    expect(q).toMatchObject({ subtotal: 1060, discount: 10, net: 1050, deliveryFee: 40, total: 1090, freeDelivery: false });
  });
  it('quotes without a zone: no invented delivery fee', async () => {
    const t = await productBySku(app, 'DEMO-GRF-001');
    const q = (await request(app).post('/api/v1/cart/quote').send({ items: [{ productId: t.id, quantity: 1 }] })).body.data;
    expect(q.deliveryFee).toBeNull();
    expect(q.total).toBeNull();
  });
  it('applies the free-delivery threshold and zone/flat fee fallbacks (pure function)', () => {
    expect(calcDeliveryFee({ net: 1500, zone: { fee: 40, freeThreshold: 1500 }, flatFee: null, globalFreeThreshold: null })).toEqual({ fee: 0, free: true });
    expect(calcDeliveryFee({ net: 1499, zone: { fee: 40, freeThreshold: 1500 }, flatFee: null, globalFreeThreshold: null })).toEqual({ fee: 40, free: false });
    expect(calcDeliveryFee({ net: 10, zone: { fee: null, freeThreshold: null }, flatFee: 55, globalFreeThreshold: null }).fee).toBe(55);
    expect(calcDeliveryFee({ net: 10, zone: { fee: null, freeThreshold: null }, flatFee: null, globalFreeThreshold: null }).fee).toBeNull();
    expect(calcDeliveryFee({ net: 600, zone: { fee: 40, freeThreshold: null }, flatFee: null, globalFreeThreshold: 500 }).free).toBe(true);
  });
  it('flags stock problems in the quote', async () => {
    const eggs = await productBySku(app, 'DEMO-GRF-006');
    const q = (await request(app).post('/api/v1/cart/quote').send({ items: [{ productId: eggs.id, quantity: 99 }] })).body.data;
    expect(q.issues[0]).toMatchObject({ code: 'stock_insufficient', available: 25 });
  });
});

describe('checkout', () => {
  it('creates an order, re-prices server-side, reserves stock and notifies', async () => {
    const before = await stock('DEMO-GRF-004');
    const { res, order, agent } = await placeOrder(app, [['DEMO-GRF-004', 3]]);
    expect(res.status).toBe(201);
    expect(order).toMatchObject({ status: 'awaiting_payment', paymentStatus: 'none', subtotal: 1440, deliveryFee: 40, total: 1480 });
    expect(order.orderNumber).toMatch(/^FM-\d{6}-\d{4}$/);
    expect(order.paymentInfo.accountNumber).toBeTruthy();
    expect(await stock('DEMO-GRF-004')).toBe(before - 3);
    const notes = (await agent.get('/api/v1/notifications')).body.data.map((n: any) => n.type);
    expect(notes).toEqual(expect.arrayContaining(['order_created', 'payment_instructions']));
    expect(order.history.map((h: any) => h.status)).toEqual(['placed', 'awaiting_payment']);
  });
  it('rejects quantities above stock and does not touch stock', async () => {
    const before = await stock('DEMO-HKT-002'); // stock 4
    const r = await placeOrder(app, [['DEMO-HKT-002', 5]]);
    expect(r.res.status).toBe(409);
    expect(r.res.body.error.code).toBe('cart_issues');
    expect(await stock('DEMO-HKT-002')).toBe(before);
  });
  it('is idempotent: the same Idempotency-Key never creates two orders or reserves stock twice', async () => {
    const buyer = await customerAgent(app);
    const addr = await addAddress(buyer.agent, (await zones(app))[0].id);
    const p = await productBySku(app, 'DEMO-GRF-004');
    const send = () => buyer.agent.post('/api/v1/checkout').set('Idempotency-Key', 'same-key').send({ items: [{ productId: p.id, quantity: 2 }], addressId: addr.id });
    const [a, b] = await Promise.all([send(), send()]);
    expect(a.body.data.id).toBe(b.body.data.id);
    expect((await buyer.agent.get('/api/v1/orders')).body.data).toHaveLength(1);
    expect(await stock('DEMO-GRF-004')).toBe(p.stock - 2);
  });
  it('concurrent orders cannot oversell the last items', async () => {
    const buyers = await Promise.all([customerAgent(app), customerAgent(app), customerAgent(app)]);
    const zs = await zones(app); const p = await productBySku(app, 'DEMO-HKT-002'); // stock 4
    const addrs = await Promise.all(buyers.map((b) => addAddress(b.agent, zs[0].id)));
    const results = await Promise.all(buyers.map((b, i) => b.agent.post('/api/v1/checkout').send({ items: [{ productId: p.id, quantity: 2 }], addressId: addrs[i].id })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(await stock('DEMO-HKT-002')).toBe(0);
  });
  it('enforces the minimum order amount, delivery area availability and unconfigured fees', async () => {
    const small = await placeOrder(app, [['DEMO-BTY-001', 1]]); // 35 < min 200
    expect(small.res.body.error.code).toBe('below_minimum_order');
    const buyer = await customerAgent(app);
    const zs = await zones(app);
    const addr = await addAddress(buyer.agent, zs[1].id);
    const p = await productBySku(app, 'DEMO-GRF-004');
    const items = [{ productId: p.id, quantity: 2 }];
    await admin.put(`/api/v1/admin/zones/${zs[1].id}`).send({ nameEn: zs[1].nameEn, nameAm: zs[1].nameAm, fee: null, freeThreshold: null, etaMinutes: 60, active: true }).expect(200);
    expect((await buyer.agent.post('/api/v1/checkout').send({ items, addressId: addr.id })).body.error.code).toBe('delivery_fee_not_configured');
    await admin.put('/api/v1/admin/settings').send({ flatDeliveryFee: 55 }).expect(200);
    expect((await buyer.agent.post('/api/v1/checkout').send({ items, addressId: addr.id })).body.data.deliveryFee).toBe(55);
    await admin.put(`/api/v1/admin/zones/${zs[1].id}`).send({ nameEn: zs[1].nameEn, nameAm: '', fee: 10, freeThreshold: null, etaMinutes: 60, active: false }).expect(200);
    expect((await buyer.agent.post('/api/v1/checkout').send({ items, addressId: addr.id })).body.error.code).toBe('zone_unavailable');
  });
  it('blocks checkout in maintenance mode', async () => {
    await admin.put('/api/v1/admin/settings').send({ maintenanceMode: true }).expect(200);
    expect((await placeOrder(app, [['DEMO-GRF-004', 2]])).res.status).toBe(503);
  });
  it('hides orders from other customers', async () => {
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    const other = await customerAgent(app);
    expect((await other.agent.get(`/api/v1/orders/${a.order.id}`)).status).toBe(404);
  });
});

describe('manual payment workflow', () => {
  it('full journey: order -> payment reference -> admin approval -> fulfilment -> delivered', async () => {
    const buyer = await placeOrder(app, [['DEMO-GRF-004', 3], ['DEMO-GRF-001', 2]]);
    const id = buyer.order.id;
    // a submitted reference never confirms anything by itself
    const sub = await payOrder(buyer, id, 'FT24123ABCDE').attach('receipt', (await import('./helpers')).PNG, 'receipt.png').expect(201);
    expect(sub.body.data).toMatchObject({ status: 'payment_under_review', paymentStatus: 'under_review' });
    expect(sub.body.data.payments[0]).toMatchObject({ amount: buyer.order.total, hasReceipt: true });
    expect(JSON.stringify(sub.body)).not.toContain('receiptRef');
    expect((await admin.get('/api/v1/admin/stats')).body.data.totals.confirmedRevenue).toBe(0);

    const payId = sub.body.data.payments[0].id;
    expect((await admin.post(`/api/v1/admin/payments/${payId}/approve`).send({})).status).toBe(422); // must confirm the bank check
    const ok = await admin.post(`/api/v1/admin/payments/${payId}/approve`).send({ verified: true }).expect(200);
    expect(ok.body.data).toMatchObject({ status: 'payment_confirmed', paymentStatus: 'confirmed' });
    // duplicate approval is rejected and nothing is double counted
    expect((await admin.post(`/api/v1/admin/payments/${payId}/approve`).send({ verified: true })).status).toBe(409);
    const stats = (await admin.get('/api/v1/admin/stats')).body.data;
    expect(stats.totals).toMatchObject({ confirmedRevenue: buyer.order.total, confirmedPayments: 1, refunds: 0, netRevenue: buyer.order.total });
    expect(stats.bestSellers[0].quantity).toBeGreaterThan(0);

    for (const status of ['preparing', 'ready_for_dispatch', 'out_for_delivery', 'delivered'])
      expect((await admin.post(`/api/v1/admin/orders/${id}/status`).send({ status })).body.data.status).toBe(status);
    const final = (await buyer.agent.get(`/api/v1/orders/${id}`)).body.data;
    expect(final.status).toBe('delivered');
    expect(final.history.map((h: any) => h.status)).toEqual(['placed', 'awaiting_payment', 'payment_under_review', 'payment_confirmed', 'preparing', 'ready_for_dispatch', 'out_for_delivery', 'delivered']);
    expect(final.history.at(-1).actorRole).toBe('admin');
    const types = (await buyer.agent.get('/api/v1/notifications')).body.data.map((n: any) => n.type);
    expect(types).toEqual(expect.arrayContaining(['payment_confirmed', 'order_delivered']));
    const audit = (await admin.get('/api/v1/admin/audit?pageSize=100')).body.data.items.map((a: any) => a.action);
    expect(audit).toEqual(expect.arrayContaining(['payment.approved', 'admin.login']));
    // review only after delivery
    const p = await productBySku(app, 'DEMO-GRF-004');
    await buyer.agent.post(`/api/v1/products/${p.id}/reviews`).send({ rating: 5, comment: 'Fresh' }).expect(201);
    expect((await request(app).get(`/api/v1/products/${p.id}/reviews`)).body.data.average).toBe(5);
  });
  it('rejection lets the customer resubmit; reused references are refused', async () => {
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    const sub = await payOrder(a, a.order.id, 'REF-0001').expect(201);
    const payId = sub.body.data.payments[0].id;
    const rej = await admin.post(`/api/v1/admin/payments/${payId}/reject`).send({ reason: 'Amount not received' }).expect(200);
    expect(rej.body.data).toMatchObject({ status: 'awaiting_payment', paymentStatus: 'rejected' });
    expect((await admin.post(`/api/v1/admin/payments/${payId}/reject`).send({ reason: 'again again' })).status).toBe(409);
    const again = await payOrder(a, a.order.id, 'REF-0002').expect(201);
    expect(again.body.data.payments).toHaveLength(2);
    // another order cannot reuse a reference that is under review
    const b = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    const dup = await payOrder(b, b.order.id, 'ref-0002');
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('duplicate_reference');
    expect((await payOrder(b, b.order.id, 'x')).status).toBe(422);
  });
  it('fulfilment cannot start before payment is confirmed, and invalid transitions are refused', async () => {
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    expect((await admin.post(`/api/v1/admin/orders/${a.order.id}/status`).send({ status: 'preparing' })).body.error.code).toBe('payment_not_confirmed');
    const payId = (await payOrder(a, a.order.id, 'REF-1000').expect(201)).body.data.payments[0].id;
    await admin.post(`/api/v1/admin/payments/${payId}/approve`).send({ verified: true }).expect(200);
    expect((await admin.post(`/api/v1/admin/orders/${a.order.id}/status`).send({ status: 'delivered' })).body.error.code).toBe('invalid_transition');
    expect((await admin.post(`/api/v1/admin/orders/${a.order.id}/status`).send({ status: 'payment_confirmed' })).status).toBe(422);
  });
  it('lets only the payer submit payment for an order that is awaiting payment', async () => {
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    const other = await customerAgent(app);
    expect((await other.agent.post(`/api/v1/orders/${a.order.id}/payment`).field('reference', 'REF-9999')).status).toBe(404);
    await payOrder(a, a.order.id, 'REF-5555').expect(201);
    expect((await payOrder(a, a.order.id, 'REF-5556')).status).toBe(409);
  });
});

describe('cancellation, expiry and refunds', () => {
  it('customer can cancel while awaiting payment (stock restored) but not once under review', async () => {
    const before = await stock('DEMO-GRF-004');
    const a = await placeOrder(app, [['DEMO-GRF-004', 4]]);
    expect(await stock('DEMO-GRF-004')).toBe(before - 4);
    const c = await a.agent.post(`/api/v1/orders/${a.order.id}/cancel`).expect(200);
    expect(c.body.data.status).toBe('cancelled');
    expect(await stock('DEMO-GRF-004')).toBe(before);
    const b = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    await payOrder(b, b.order.id, 'REF-7000').expect(201);
    expect((await b.agent.post(`/api/v1/orders/${b.order.id}/cancel`)).status).toBe(409);
  });
  it('admin cancels with a reason; a paid order is then refunded through the manual workflow and net revenue returns to zero', async () => {
    const before = await stock('DEMO-GRF-004');
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    const payId = (await payOrder(a, a.order.id, 'REF-8000').expect(201)).body.data.payments[0].id;
    await admin.post(`/api/v1/admin/payments/${payId}/approve`).send({ verified: true }).expect(200);
    expect((await admin.post(`/api/v1/admin/orders/${a.order.id}/cancel`).send({ reason: 'x' })).status).toBe(422);
    const c = await admin.post(`/api/v1/admin/orders/${a.order.id}/cancel`).send({ reason: 'Out of stock at supplier' }).expect(200);
    expect(c.body.data).toMatchObject({ status: 'cancelled', paymentStatus: 'confirmed', cancelReason: 'Out of stock at supplier' });
    const { agent: staff } = { agent: admin };
    const r = await staff.post(`/api/v1/admin/orders/${a.order.id}/refund`).send({ note: 'Returned by bank transfer REF-R1' }).expect(200);
    expect(r.body.data).toMatchObject({ status: 'refunded', paymentStatus: 'refunded' });
    expect((await staff.post(`/api/v1/admin/orders/${a.order.id}/refund`).send({ note: 'again please' })).status).toBe(409);
    expect(await stock('DEMO-GRF-004')).toBe(before);
    const t = (await admin.get('/api/v1/admin/stats')).body.data.totals;
    expect(t.refunds).toBe(a.order.total);
    expect(t.netRevenue).toBe(0);
    const audit = (await admin.get('/api/v1/admin/audit?pageSize=100')).body.data.items.map((x: any) => x.action);
    expect(audit).toEqual(expect.arrayContaining(['order.cancelled', 'order.refunded']));
  });
  it('unpaid orders expire after the payment deadline and release stock', async () => {
    const before = await stock('DEMO-GRF-004');
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    await repo.update('Orders', a.order.id, { paymentDeadline: new Date(Date.now() - 1000).toISOString() });
    expect(await expireUnpaidOrders()).toBe(1);
    expect((await a.agent.get(`/api/v1/orders/${a.order.id}`)).body.data.status).toBe('cancelled');
    expect(await stock('DEMO-GRF-004')).toBe(before);
    const late = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    await repo.update('Orders', late.order.id, { paymentDeadline: new Date(Date.now() - 1000).toISOString() });
    expect((await payOrder(late, late.order.id, 'REF-LATE1')).body.error.code).toBe('payment_deadline_passed');
  });
  it('staff cannot refund or change settings; customers listing excludes secrets', async () => {
    const { repo: r } = { repo };
    const { registerUser } = await import('../src/services/auth');
    await registerUser({ phone: '+251922000000', password: 'Staff1234', name: 'Staff' }, 'staff');
    const s = request.agent(app); await s.post('/api/v1/auth/login').send({ phone: '0922000000', password: 'Staff1234' }).expect(200);
    expect((await s.get('/api/v1/admin/orders')).status).toBe(200);
    expect((await s.put('/api/v1/admin/settings').send({ supportPhone: '1' })).status).toBe(403);
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    expect((await s.post(`/api/v1/admin/orders/${a.order.id}/refund`).send({ note: 'not allowed' })).status).toBe(403);
    const list = await admin.get('/api/v1/admin/customers').expect(200);
    expect(JSON.stringify(list.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    void r;
  });
});

describe('settings', () => {
  it('stores bank details only after configuration and audits bank changes', async () => {
    const { app: fresh } = await setup({ seed: false });
    const { registerUser } = await import('../src/services/auth');
    await registerUser({ phone: '+251911000000', password: 'Admin1234' }, 'admin');
    const ad = request.agent(fresh); await ad.post('/api/v1/auth/login').send({ phone: '0911000000', password: 'Admin1234' }).expect(200);
    const s = (await ad.get('/api/v1/admin/settings')).body.data;
    expect(s.accountNumber).toBe('');
    expect(s.flatDeliveryFee).toBeNull();
    await ad.put('/api/v1/admin/settings').send({ bankName: 'Test Bank', accountNumber: '123' }).expect(200);
    const audit = (await ad.get('/api/v1/admin/audit')).body.data.items.map((a: any) => a.action);
    expect(audit).toContain('settings.bank_changed');
    expect((await ad.put('/api/v1/admin/settings').send({ unknownKey: 1 })).status).toBe(422);
    expect(JSON.stringify((await request(fresh).get('/api/v1/settings/public')).body)).not.toContain('accountNumber');
  });
});
