import { repo } from '../store';
import { AppError, newId, notFound, round2, sum } from '../utils';
import { getSettings } from './settings';
import { audit, type Actor } from './audit';
import { publicUser } from './auth';
import type { Row } from '../repo/base';

const dayOf = (iso: string) => new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString().slice(0, 10); // Africa/Addis_Ababa (UTC+3)

/** Revenue = confirmed payments only. Unverified/under-review/rejected payments are never counted. */
export async function dashboardStats() {
  const [orders, payments, products, items, settings] = await Promise.all([
    repo().list('Orders'), repo().list('Payments'), repo().list('Products'), repo().list('OrderItems'), getSettings(),
  ]);
  const count = (f: (o: Row) => boolean) => orders.filter(f).length;
  const confirmedPay = payments.filter((p) => p.status === 'confirmed' || p.status === 'refunded'); // once confirmed
  const refunded = payments.filter((p) => p.status === 'refunded');
  const confirmedRevenue = round2(sum(confirmedPay.map((p) => p.amount)));
  const refunds = round2(sum(refunded.map((p) => p.amount)));
  const liveOrders = new Map(orders.filter((o) => o.paymentStatus === 'confirmed').map((o) => [o.id, o]));
  const deliveryFeesCollected = round2(sum([...liveOrders.values()].map((o) => o.deliveryFee)));

  const sold = new Map<string, { productId: string; nameEn: string; nameAm: string; quantity: number; revenue: number }>();
  for (const i of items) {
    if (!liveOrders.has(i.orderId)) continue;
    const e = sold.get(i.productId) ?? { productId: i.productId, nameEn: i.nameEn, nameAm: i.nameAm, quantity: 0, revenue: 0 };
    e.quantity += i.quantity; e.revenue = round2(e.revenue + i.lineTotal);
    sold.set(i.productId, e);
  }

  const days = Array.from({ length: 14 }, (_, k) => dayOf(new Date(Date.now() - (13 - k) * 86400_000).toISOString()));
  const daily = days.map((date) => ({
    date,
    orders: orders.filter((o) => dayOf(o.createdAt) === date).length,
    confirmed: round2(sum(confirmedPay.filter((p) => p.reviewedAt && dayOf(p.reviewedAt) === date).map((p) => p.amount))),
    refunded: round2(sum(refunded.filter((p) => p.refundedAt && dayOf(p.refundedAt) === date).map((p) => p.amount))),
  }));
  const months: string[] = [];
  for (let k = 11; k >= 0; k--) { const d = new Date(Date.now() + 3 * 3600_000); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - k); months.push(d.toISOString().slice(0, 7)); }
  const monthly = months.map((month) => ({
    month,
    orders: orders.filter((o) => dayOf(o.createdAt).startsWith(month)).length,
    confirmed: round2(sum(confirmedPay.filter((p) => p.reviewedAt && dayOf(p.reviewedAt).startsWith(month)).map((p) => p.amount))),
    refunded: round2(sum(refunded.filter((p) => p.refundedAt && dayOf(p.refundedAt).startsWith(month)).map((p) => p.amount))),
  }));

  const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8)
    .map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, paymentStatus: o.paymentStatus, total: o.total, createdAt: o.createdAt }));

  return {
    totals: {
      orders: orders.length,
      awaitingPayment: count((o) => o.status === 'awaiting_payment'),
      paymentsUnderReview: count((o) => o.status === 'payment_under_review'),
      confirmedPayments: confirmedPay.length,
      awaitingDelivery: count((o) => ['payment_confirmed', 'preparing', 'ready_for_dispatch', 'out_for_delivery'].includes(o.status)),
      delivered: count((o) => o.status === 'delivered'),
      orderValueAll: round2(sum(orders.map((o) => o.total))),
      confirmedRevenue, refunds, netRevenue: round2(confirmedRevenue - refunds), deliveryFeesCollected,
    },
    stockAlerts: products.filter((p) => p.stock <= settings.lowStockThreshold).sort((a, b) => a.stock - b.stock).slice(0, 20)
      .map((p) => ({ id: p.id, sku: p.sku, nameEn: p.nameEn, nameAm: p.nameAm, stock: p.stock, available: p.available })),
    bestSellers: [...sold.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5),
    recentOrders: recent, daily, monthly,
  };
}

/* ------------------------------ customers ------------------------------ */
export async function listCustomers(q: { q?: string; page: number; pageSize: number }) {
  let users = await repo().list('Users', (u) => u.role === 'customer');
  if (q.q) { const n = q.q.replace(/[\s-]/g, '').toLowerCase(); users = users.filter((u) => u.phone.includes(n) || u.phone.replace('+251', '0').includes(n) || u.name.toLowerCase().includes(q.q!.toLowerCase())); }
  users.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const orders = await repo().list('Orders');
  const page = users.slice((q.page - 1) * q.pageSize, q.page * q.pageSize).map((u) => ({
    ...publicUser(u), suspendReason: u.suspendReason, lastLoginAt: u.lastLoginAt,
    orderCount: orders.filter((o) => o.userId === u.id).length,
  }));
  return { items: page, page: q.page, pageSize: q.pageSize, total: users.length };
}
export async function getCustomer(id: string) {
  const u = await repo().get('Users', id);
  if (!u || u.role !== 'customer') throw notFound('customer');
  const orders = (await repo().list('Orders', (o) => o.userId === id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, paymentStatus: o.paymentStatus, total: o.total, createdAt: o.createdAt }));
  return { ...publicUser(u), suspendReason: u.suspendReason, lastLoginAt: u.lastLoginAt, orders };
}
export async function suspendCustomer(id: string, reason: string, actor: Actor, ip?: string) {
  const u = await repo().get('Users', id);
  if (!u || u.role !== 'customer') throw notFound('customer');
  await repo().update('Users', id, { status: 'suspended', suspendReason: reason, tokenVersion: (u.tokenVersion ?? 0) + 1 }); // also ends active sessions
  await audit(actor, 'customer.suspended', 'user', id, { reason }, ip);
  return getCustomer(id);
}
export async function reactivateCustomer(id: string, actor: Actor, ip?: string) {
  const u = await repo().get('Users', id);
  if (!u || u.role !== 'customer') throw notFound('customer');
  await repo().update('Users', id, { status: 'active', suspendReason: '' });
  await audit(actor, 'customer.reactivated', 'user', id, {}, ip);
  return getCustomer(id);
}

/* ------------------- categories / zones / promotions CRUD ------------------- */
export async function createCategory(input: Row, actor: Actor, ip?: string) {
  return repo().lock(async () => {
    if ((await repo().list('Categories', (c) => c.slug === input.slug)).length) throw new AppError(409, 'slug_taken', 'Slug already in use', { slug: 'validation.slug_taken' });
    const row = await repo().insert('Categories', { ...input, id: newId('cat') });
    await audit(actor, 'category.created', 'category', row.id, { slug: row.slug }, ip);
    return row;
  });
}
export async function updateCategory(id: string, input: Row, actor: Actor, ip?: string) {
  return repo().lock(async () => {
    if (!(await repo().get('Categories', id))) throw notFound('category');
    if ((await repo().list('Categories', (c) => c.slug === input.slug && c.id !== id)).length) throw new AppError(409, 'slug_taken', 'Slug already in use', { slug: 'validation.slug_taken' });
    const row = await repo().update('Categories', id, input);
    await audit(actor, 'category.updated', 'category', id, {}, ip);
    return row;
  });
}
export async function deleteCategory(id: string, actor: Actor, ip?: string) {
  await repo().lock(async () => {
    if (!(await repo().get('Categories', id))) throw notFound('category');
    if ((await repo().list('Products', (p) => p.categoryId === id)).length) throw new AppError(409, 'category_in_use', 'Category still has products. Move them or deactivate the category.');
    await repo().remove('Categories', id);
    await audit(actor, 'category.deleted', 'category', id, {}, ip);
  });
}
export async function createZone(input: Row, actor: Actor, ip?: string) {
  const row = await repo().insert('DeliveryZones', { ...input, id: newId('zon') });
  await audit(actor, 'zone.created', 'zone', row.id, { fee: row.fee }, ip);
  return row;
}
export async function updateZone(id: string, input: Row, actor: Actor, ip?: string) {
  if (!(await repo().get('DeliveryZones', id))) throw notFound('zone');
  const row = await repo().update('DeliveryZones', id, input);
  await audit(actor, 'zone.updated', 'zone', id, { fee: row.fee, freeThreshold: row.freeThreshold, active: row.active }, ip);
  return row;
}
export async function deleteZone(id: string, actor: Actor, ip?: string) {
  if (!(await repo().get('DeliveryZones', id))) throw notFound('zone');
  if ((await repo().list('Addresses', (a) => a.zoneId === id)).length || (await repo().list('Orders', (o) => o.zoneId === id)).length)
    throw new AppError(409, 'zone_in_use', 'This area is used by addresses or orders. Deactivate it instead.');
  await repo().remove('DeliveryZones', id);
  await audit(actor, 'zone.deleted', 'zone', id, {}, ip);
}
export async function listPromotions() { return (await repo().list('Promotions')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
export async function createPromotion(input: Row, actor: Actor, ip?: string) {
  const row = await repo().insert('Promotions', { ...input, id: newId('pro') });
  await audit(actor, 'promotion.created', 'promotion', row.id, {}, ip);
  return row;
}
export async function updatePromotion(id: string, input: Row, actor: Actor, ip?: string) {
  if (!(await repo().get('Promotions', id))) throw notFound('promotion');
  const row = await repo().update('Promotions', id, input);
  await audit(actor, 'promotion.updated', 'promotion', id, {}, ip);
  return row;
}
export async function deletePromotion(id: string, actor: Actor, ip?: string) {
  if (!(await repo().get('Promotions', id))) throw notFound('promotion');
  await repo().remove('Promotions', id);
  await audit(actor, 'promotion.deleted', 'promotion', id, {}, ip);
}
