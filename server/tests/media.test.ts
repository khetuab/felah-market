import fs from 'node:fs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { adminAgent, customerAgent, placeOrder, setup, PNG } from './helpers';
import { detectImageType } from '../src/services/media';

let app: any; let admin: any;
beforeEach(async () => { ({ app } = await setup()); admin = await adminAgent(app); });
afterAll(() => fs.rmSync('.test-uploads', { recursive: true, force: true }));

describe('image upload validation', () => {
  it('detects real image types from content', () => {
    expect(detectImageType(PNG)).toBe('png');
    expect(detectImageType(Buffer.from('<?php echo 1; ?> not an image at all'))).toBeNull();
  });
  it('accepts a valid image and serves it publicly', async () => {
    const res = await admin.post('/api/v1/admin/uploads').attach('image', PNG, 'a.png').expect(201);
    expect(res.body.data.url).toMatch(/^\/uploads\/[a-f0-9]+\.png$/);
    expect((await request(app).get(res.body.data.url)).status).toBe(200);
  });
  it('rejects non-images (even with an image MIME type), oversize files, missing files and non-admins', async () => {
    const fake = await admin.post('/api/v1/admin/uploads').attach('image', Buffer.from('<script>alert(1)</script> padding padding'), { filename: 'x.png', contentType: 'image/png' });
    expect(fake.status).toBe(415);
    const big = await admin.post('/api/v1/admin/uploads').attach('image', Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]), 'big.png');
    expect(big.status).toBe(413);
    expect((await admin.post('/api/v1/admin/uploads')).status).toBe(400);
    const { agent } = await customerAgent(app);
    expect((await agent.post('/api/v1/admin/uploads').attach('image', PNG, 'a.png')).status).toBe(403);
  });
});

describe('payment evidence is private', () => {
  it('is never publicly reachable and only staff can open it', async () => {
    const a = await placeOrder(app, [['DEMO-GRF-004', 2]]);
    const sub = await a.agent.post(`/api/v1/orders/${a.order.id}/payment`).field('reference', 'REF-PRIV1').attach('receipt', PNG, 'r.png').expect(201);
    const payId = sub.body.data.payments[0].id;
    expect((await request(app).get(`/api/v1/admin/payments/${payId}/receipt`)).status).toBe(401);
    expect((await a.agent.get(`/api/v1/admin/payments/${payId}/receipt`)).status).toBe(403);
    const ok = await admin.get(`/api/v1/admin/payments/${payId}/receipt`);
    expect(ok.status).toBe(200);
    expect(ok.headers['cache-control']).toContain('no-store');
    const files = fs.readdirSync('.test-uploads/private');
    expect(files.length).toBeGreaterThan(0);
    expect((await request(app).get(`/uploads/${files[0]}`)).status).toBe(404); // private dir is not served
    const bad = await a.agent.post(`/api/v1/orders/${a.order.id}/payment`).field('reference', 'REF-PRIV2').attach('receipt', Buffer.from('not an image, just text content'), 'r.png');
    expect([415, 409]).toContain(bad.status);
  });
});
