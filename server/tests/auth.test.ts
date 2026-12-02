import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { normalizeEthiopianPhone } from '@felah/shared';
import { adminAgent, customerAgent, setup, ADMIN } from './helpers';

let app: any;
beforeEach(async () => { ({ app } = await setup()); });

describe('phone normalisation', () => {
  it('accepts supported formats and rejects others', () => {
    for (const p of ['0911234567', '0711234567', '+251911234567', '+251711234567', '251911234567', '09 11-23 45 67'])
      expect(normalizeEthiopianPhone(p)).toMatch(/^\+251[79]\d{8}$/);
    for (const p of ['0511234567', '091123456', '+25191123456789', 'abc', '']) expect(normalizeEthiopianPhone(p)).toBeNull();
  });
});

describe('registration & login', () => {
  it('registers with phone+password only, sets an HTTP-only cookie, and flags the account unverified', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ phone: '0912000001', password: 'Secret123', confirmPassword: 'Secret123' });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ phone: '+251912000001', role: 'customer', phoneVerified: false });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
  });
  it('prevents duplicate phone numbers across formats', async () => {
    await request(app).post('/api/v1/auth/register').send({ phone: '0912000002', password: 'Secret123', confirmPassword: 'Secret123' }).expect(201);
    const dup = await request(app).post('/api/v1/auth/register').send({ phone: '+251912000002', password: 'Secret123', confirmPassword: 'Secret123' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('phone_taken');
  });
  it('validates phone, password strength and confirmation', async () => {
    const bad = await request(app).post('/api/v1/auth/register').send({ phone: '12345', password: 'short', confirmPassword: 'other' });
    expect(bad.status).toBe(422);
    expect(bad.body.error.details).toMatchObject({ phone: 'validation.phone', password: 'validation.password_min', confirmPassword: 'validation.password_match' });
  });
  it('logs in, rejects wrong passwords generically, and logout invalidates the session server-side', async () => {
    const { phone } = await customerAgent(app);
    const wrong = await request(app).post('/api/v1/auth/login').send({ phone, password: 'Nope12345' });
    expect(wrong.status).toBe(401);
    const unknown = await request(app).post('/api/v1/auth/login').send({ phone: '0999999999', password: 'Nope12345' });
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
    const login = await request(app).post('/api/v1/auth/login').send({ phone, password: 'Secret123' }).expect(200);
    const cookie = login.headers['set-cookie'];
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).body.data.user.phone).toBe(phone.replace(/^0/, '+251'));
    await request(app).post('/api/v1/auth/logout').set('Cookie', cookie).expect(200);
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).body.data.user).toBeNull(); // old token is dead
  });
  it('rate-limits repeated login attempts', async () => {
    ({ app } = await setup({ loginLimit: 3 }));
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await request(app).post('/api/v1/auth/login').send({ phone: '0912000009', password: 'Wrong12345' })).status);
    expect(codes.slice(0, 3)).toEqual([401, 401, 401]);
    expect(codes.slice(3)).toEqual([429, 429]);
  });
  it('rejects cross-origin writes', async () => {
    const res = await request(app).post('/api/v1/auth/login').set('Origin', 'https://evil.example').send(ADMIN);
    expect(res.status).toBe(403);
  });
});

describe('authorization', () => {
  it('blocks anonymous users and customers from admin APIs; allows admin', async () => {
    expect((await request(app).get('/api/v1/admin/stats')).status).toBe(401);
    const { agent } = await customerAgent(app);
    expect((await agent.get('/api/v1/admin/stats')).status).toBe(403);
    expect((await agent.get('/api/v1/admin/settings')).status).toBe(403);
    expect((await agent.get('/api/v1/admin/audit')).status).toBe(403);
    const admin = await adminAgent(app);
    expect((await admin.get('/api/v1/admin/stats')).status).toBe(200);
  });
  it('has no public admin registration: registering always yields a customer', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ phone: '0912000003', password: 'Secret123', confirmPassword: 'Secret123', role: 'admin' });
    expect(res.body.data.user.role).toBe('customer');
  });
  it('requires auth for orders and addresses', async () => {
    expect((await request(app).get('/api/v1/orders')).status).toBe(401);
    expect((await request(app).get('/api/v1/addresses')).status).toBe(401);
  });
});

describe('account suspension and recovery', () => {
  it('suspension ends sessions and blocks login until reactivation', async () => {
    const { agent, user, phone } = await customerAgent(app);
    const admin = await adminAgent(app);
    await admin.post(`/api/v1/admin/customers/${user.id}/suspend`).send({ reason: 'fraud check' }).expect(200);
    expect((await agent.get('/api/v1/orders')).status).toBe(401);
    const login = await request(app).post('/api/v1/auth/login').send({ phone, password: 'Secret123' });
    expect(login.body.error.code).toBe('account_suspended');
    await admin.post(`/api/v1/admin/customers/${user.id}/reactivate`).expect(200);
    await request(app).post('/api/v1/auth/login').send({ phone, password: 'Secret123' }).expect(200);
  });
  it('admin-assisted password reset: one-time code, new password works, old one does not', async () => {
    const { user, phone } = await customerAgent(app);
    await request(app).post('/api/v1/auth/password-reset/request').send({ phone }).expect(202);
    const admin = await adminAgent(app);
    const { code } = (await admin.post(`/api/v1/admin/customers/${user.id}/reset-code`).expect(201)).body.data;
    const bad = await request(app).post('/api/v1/auth/password-reset/confirm').send({ phone, code: '00000000', password: 'NewSecret1', confirmPassword: 'NewSecret1' });
    expect(bad.status).toBe(400);
    await request(app).post('/api/v1/auth/password-reset/confirm').send({ phone, code, password: 'NewSecret1', confirmPassword: 'NewSecret1' }).expect(200);
    await request(app).post('/api/v1/auth/password-reset/confirm').send({ phone, code, password: 'Another123', confirmPassword: 'Another123' }).expect(400); // single use
    await request(app).post('/api/v1/auth/login').send({ phone, password: 'Secret123' }).expect(401);
    await request(app).post('/api/v1/auth/login').send({ phone, password: 'NewSecret1' }).expect(200);
  });
});
