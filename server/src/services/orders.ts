import { canTransition, type OrderStatus } from '@felah/shared';
import { repo } from '../store';
import { AppError, newId, notFound, now, randomDigits, round2, sum } from '../utils';
import type { Row } from '../repo/base';
import { getSettings, paymentInfo } from './settings';
import { notify, notifyAdmins } from './notifications';
import { audit, type Actor } from './audit';
import { uploadReceipt } from './media';
import { productView } from './catalog';

const SYSTEM: Actor = { id: 'system', role: 'system' };
const event = (status: OrderStatus, actor: Actor, note?: string) => ({ status, at: now(), actorId: actor.id, actorRole: actor.role, ...(note ? { note } : {}) });

/* ------------------------------ pricing ------------------------------ */
export function calcDeliveryFee(input: { net: number; zone: Row; flatFee: number | null; globalFreeThreshold: number | null }) {
  const threshold = input.zone.freeThreshold ?? input.globalFreeThreshold;
  if (threshold != null && threshold > 0 && input.net >= threshold) return { fee: 0 as number | null, free: true };
  const base = input.zone.fee ?? input.flatFee; // never invent a price: unset => null
  return { fee: base == null ? null : round2(base), free: false };
}

export async function computeQuote(rawItems: { productId: string; quantity: number }[], zoneId?: string) {
  const merged = new Map<string, number>();
  for (const i of rawItems) merged.set(i.productId, Math.min(99, (merged.get(i.productId) ?? 0) + i.quantity));
  const products = new Map((await repo().list('Products')).map((p) => [p.id, p]));
  const settings = await getSettings();
  const lines: any[] = [];
  const issues: any[] = [];
  for (const [productId, quantity] of merged) {
    const p = products.get(productId);
    if (!p) { issues.push({ productId, code: 'not_found' }); continue; }
    if (!p.available) issues.push({ productId, code: 'unavailable' });
    else if (p.stock < quantity) issues.push({ productId, code: 'stock_insufficient', available: p.stock });
    const unitPrice = p.salePrice ?? p.price;
    lines.push({ productId, quantity, product: productView(p), unitPrice, listPrice: p.price, lineTotal: round2(unitPrice * quantity) });
  }
  const subtotal = round2(sum(lines.map((l) => l.listPrice * l.quantity)));
  const discount = round2(sum(lines.map((l) => (l.listPrice - l.unitPrice) * l.quantity)));
  const net = round2(subtotal - discount);
  let deliveryFee: number | null = null, freeDelivery = false, etaMinutes: number | null = null;
  if (zoneId) {
    const zone = await repo().get('DeliveryZones', zoneId);
    if (!zone || !zone.active) throw new AppError(422, 'zone_unavailable', 'We do not deliver to this area yet');
    const r = calcDeliveryFee({ net, zone, flatFee: settings.flatDeliveryFee, globalFreeThreshold: settings.freeDeliveryThreshold });
    deliveryFee = r.fee; freeDelivery = r.free; etaMinutes = zone.etaMinutes;
  }
  const minOrderAmount = settings.minOrderAmount ?? 0;
  return {
    lines, subtotal, discount, net, deliveryFee, freeDelivery, etaMinutes,
    total: deliveryFee == null ? null : round2(net + deliveryFee),
    minOrderAmount, belowMinimum: net < minOrderAmount, issues,
  };
}

/* ------------------------------- views ------------------------------- */
async function hydrate(orders: Row[], opts: { detail: boolean; admin: boolean }) {
  if (!orders.length) return [];
  const ids = new Set(orders.map((o) => o.id));
  const items = await repo().list('OrderItems', (i) => ids.has(i.orderId));
  const payments = opts.detail ? await repo().list('Payments', (p) => ids.has(p.orderId)) : [];
  const settings = opts.detail ? await getSettings() : null;
  const users = opts.admin ? new Map((await repo().list('Users')).map((u) => [u.id, u])) : null;
  const deliveries = opts.admin && opts.detail ? await repo().list('Deliveries', (d) => ids.has(d.orderId)) : [];
  return orders.map((o) => {
    const { idempotencyKey: _i, stockReserved: _s, version: _v, ...base } = o;
    const its = items.filter((i) => i.orderId === o.id);
    const out: Row = { ...base, itemCount: its.reduce((n, i) => n + i.quantity, 0) };
    if (opts.detail) {
      out.items = its;
      out.payments = payments.filter((p) => p.orderId === o.id).sort((a, b) => a.attempt - b.attempt).map(({ receiptRef, ...p }) => ({ ...p, hasReceipt: Boolean(receiptRef) }));
      out.paymentInfo = !opts.admin && ['awaiting_payment', 'payment_under_review'].includes(o.status) ? paymentInfo(settings!) : null;
    }
    if (users) { const u = users.get(o.userId); out.customer = u ? { id: u.id, phone: u.phone, name: u.name } : null; }
    if (opts.admin && opts.detail) { const d = deliveries.find((x) => x.orderId === o.id); out.delivery = d ? { courierName: d.courierName, courierPhone: d.courierPhone, status: d.status } : null; }
    return out;
  });
}

export async function listMyOrders(userId: string) {
  const rows = (await repo().list('Orders', (o) => o.userId === userId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return hydrate(rows, { detail: false, admin: false });
}
export async function getMyOrder(userId: string, id: string) {
  const o = await repo().get('Orders', id);
  if (!o || o.userId !== userId) throw notFound('order');
  return (await hydrate([o], { detail: true, admin: false }))[0];
}
export async function getOrderAdmin(id: string) {
  const o = await repo().get('Orders', id);
  if (!o) throw notFound('order');
  return (await hydrate([o], { detail: true, admin: true }))[0];
}
export async function listOrdersAdmin(q: { status?: string; paymentStatus?: string; from?: string; to?: string; q?: string; page: number; pageSize: number }) {
  let rows = await repo().list('Orders');
  if (q.status) rows = rows.filter((o) => o.status === q.status);
  if (q.paymentStatus) rows = rows.filter((o) => o.paymentStatus === q.paymentStatus);
  if (q.from) rows = rows.filter((o) => o.createdAt >= q.from!);
  if (q.to) rows = rows.filter((o) => o.createdAt <= q.to! + (q.to!.length === 10 ? 'T23:59:59.999Z' : ''));
  if (q.q) {
    const needle = q.q.toLowerCase();
    const users = new Map((await repo().list('Users')).map((u) => [u.id, u]));
    rows = rows.filter((o) => o.orderNumber.toLowerCase().includes(needle) || (users.get(o.userId)?.phone ?? '').includes(needle) || (users.get(o.userId)?.name ?? '').toLowerCase().includes(needle));
  }
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = rows.length;
  const items = await hydrate(rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize), { detail: false, admin: true });
  return { items, page: q.page, pageSize: q.pageSize, total };
}

/* ------------------------------ checkout ------------------------------ */
async function uniqueOrderNumber() {
  const d = new Date(Date.now() + 3 * 3600_000).toISOString().slice(2, 10).replace(/-/g, '');
  for (;;) {
    const n = `FM-${d}-${randomDigits(4)}`;
    if (!(await repo().list('Orders', (o) => o.orderNumber === n)).length) return n;
  }
}

/** Creates an order atomically within this process: re-prices from the database, validates stock, reserves stock. Idempotent per (user, key). */
export async function createOrder(user: Row, body: { items: { productId: string; quantity: number }[]; addressId: string; note: string }, idempotencyKey?: string) {
  const orderId = await repo().lock(async () => {
    const settings = await getSettings();
    if (settings.maintenanceMode) throw new AppError(503, 'maintenance', settings.maintenanceMessage || 'The store is temporarily closed');
    if (idempotencyKey) {
      const dup = (await repo().list('Orders', (o) => o.userId === user.id && o.idempotencyKey === idempotencyKey))[0];
      if (dup) return dup.id as string;
    }
    const address = await repo().get('Addresses', body.addressId);
    if (!address || address.userId !== user.id) throw notFound('address');
    const q = await computeQuote(body.items, address.zoneId);
    if (q.issues.length) throw new AppError(409, 'cart_issues', 'Some items cannot be ordered', q.issues);
    if (q.belowMinimum) throw new AppError(422, 'below_minimum_order', 'Order is below the minimum amount', { minOrderAmount: q.minOrderAmount });
    if (q.deliveryFee == null || q.total == null) throw new AppError(422, 'delivery_fee_not_configured', 'Delivery fee for this area is not configured yet');

    const id = newId('ord');
    const t = now();
    for (const l of q.lines) {
      const p = await repo().get('Products', l.productId);
      await repo().update('Products', l.productId, { stock: p!.stock - l.quantity, version: (p!.version ?? 1) + 1 });
    }
    const { id: _a, userId: _u, isDefault: _d, createdAt: _c, updatedAt: _up, ...snapshot } = address;
    await repo().insert('Orders', {
      id, orderNumber: await uniqueOrderNumber(), userId: user.id, idempotencyKey: idempotencyKey ?? '',
      status: 'awaiting_payment', paymentStatus: 'none', address: snapshot,
      subtotal: q.subtotal, discount: q.discount, deliveryFee: q.deliveryFee, total: q.total, zoneId: address.zoneId, note: body.note,
      paymentDeadline: new Date(Date.now() + settings.paymentDeadlineHours * 3600_000).toISOString(),
      history: [event('placed', { id: user.id, role: 'customer' }), event('awaiting_payment', SYSTEM)],
      stockReserved: true, version: 1, createdAt: t,
    });
    for (const l of q.lines) {
      await repo().insert('OrderItems', {
        id: newId('itm'), orderId: id, productId: l.productId, sku: l.product.sku, nameEn: l.product.nameEn, nameAm: l.product.nameAm,
        unit: l.product.unit, unitPrice: l.unitPrice, listPrice: l.listPrice, quantity: l.quantity, lineTotal: l.lineTotal,
      });
    }
    const order = (await repo().get('Orders', id))!;
    await notify(user.id, 'order_created', { orderNumber: order.orderNumber, orderId: id });
    await notify(user.id, 'payment_instructions', { orderNumber: order.orderNumber, orderId: id });
    await notifyAdmins('new_order', { orderNumber: order.orderNumber, orderId: id });
    return id;
  });
  return getMyOrder(user.id, orderId);
}

/* ------------------- cancellation & expiry (call inside lock) ------------------- */
async function restoreStock(orderId: string) {
  for (const i of await repo().list('OrderItems', (x) => x.orderId === orderId)) {
    const p = await repo().get('Products', i.productId);
    if (p) await repo().update('Products', p.id, { stock: p.stock + i.quantity, version: (p.version ?? 1) + 1 });
  }
}
async function cancelInternal(order: Row, actor: Actor, reason: string) {
  if (!canTransition(order.status, 'cancelled')) throw new AppError(409, 'invalid_transition', `Cannot cancel an order that is ${order.status}`);
  if (order.stockReserved) await restoreStock(order.id);
  if (order.paymentStatus === 'under_review') {
    for (const p of await repo().list('Payments', (x) => x.orderId === order.id && x.status === 'under_review')) {
      await repo().update('Payments', p.id, { status: 'rejected', rejectReason: 'order_cancelled', reviewedAt: now(), reviewedBy: actor.id });
    }
  }
  const paid = order.paymentStatus === 'confirmed';
  const updated = await repo().update('Orders', order.id, {
    status: 'cancelled', cancelReason: reason, stockReserved: false, paymentStatus: order.paymentStatus === 'under_review' ? 'rejected' : order.paymentStatus,
    history: [...(order.history ?? []), event('cancelled', actor, reason)], version: (order.version ?? 1) + 1,
  });
  await notify(order.userId, paid ? 'order_cancelled_refund_pending' : 'order_cancelled', { orderNumber: order.orderNumber, orderId: order.id, reason });
  return updated;
}

export async function cancelMyOrder(userId: string, id: string) {
  await repo().lock(async () => {
    const o = await repo().get('Orders', id);
    if (!o || o.userId !== userId) throw notFound('order');
    if (o.status !== 'awaiting_payment') throw new AppError(409, 'not_cancellable', 'Only orders awaiting payment can be cancelled online. Please contact the store.');
    await cancelInternal(o, { id: userId, role: 'customer' }, 'customer_cancelled');
  });
  return getMyOrder(userId, id);
}
export async function cancelOrderAdmin(id: string, reason: string, actor: Actor, ip?: string) {
  await repo().lock(async () => {
    const o = await repo().get('Orders', id);
    if (!o) throw notFound('order');
    await cancelInternal(o, actor, reason);
    await audit(actor, 'order.cancelled', 'order', id, { reason, paymentStatus: o.paymentStatus }, ip);
  });
  return getOrderAdmin(id);
}
/** Cancels unpaid orders past their deadline and returns their stock. Safe to call repeatedly. */
export async function expireUnpaidOrders() {
  return repo().lock(async () => {
    const stale = await repo().list('Orders', (o) => o.status === 'awaiting_payment' && o.paymentDeadline && o.paymentDeadline < now());
    for (const o of stale) await cancelInternal(o, SYSTEM, 'payment_deadline_passed');
    return stale.length;
  });
}

/* ------------------------------- payments ------------------------------- */
export async function submitPayment(userId: string, orderId: string, reference: string, receipt?: Buffer) {
  const pre = await repo().get('Orders', orderId);
  if (!pre || pre.userId !== userId) throw notFound('order');
  if (pre.status !== 'awaiting_payment') throw new AppError(409, 'invalid_state', 'Payment cannot be submitted for this order right now');
  const receiptRef = receipt ? await uploadReceipt(receipt) : '';
  await repo().lock(async () => {
    const o = await repo().get('Orders', orderId);
    if (!o || o.userId !== userId) throw notFound('order');
    if (o.status !== 'awaiting_payment') throw new AppError(409, 'invalid_state', 'Payment cannot be submitted for this order right now');
    if (o.paymentDeadline && o.paymentDeadline < now()) throw new AppError(409, 'payment_deadline_passed', 'The payment deadline for this order has passed');
    const ref = reference.toLowerCase();
    const clash = await repo().list('Payments', (p) => p.reference.toLowerCase() === ref && ['under_review', 'confirmed'].includes(p.status));
    if (clash.length) throw new AppError(409, 'duplicate_reference', 'This transaction reference was already submitted', { reference: 'validation.reference_used' });
    const attempt = (await repo().list('Payments', (p) => p.orderId === orderId)).length + 1;
    await repo().insert('Payments', {
      id: newId('pay'), orderId, userId, amount: o.total, reference, receiptRef, status: 'under_review', attempt, submittedAt: now(),
    });
    await repo().update('Orders', orderId, {
      status: 'payment_under_review', paymentStatus: 'under_review',
      history: [...o.history, event('payment_under_review', { id: userId, role: 'customer' }, reference)], version: (o.version ?? 1) + 1,
    });
    await notifyAdmins('payment_submitted', { orderNumber: o.orderNumber, orderId });
  });
  return getMyOrder(userId, orderId);
}

async function loadPaymentForReview(paymentId: string) {
  const p = await repo().get('Payments', paymentId);
  if (!p) throw notFound('payment');
  const o = await repo().get('Orders', p.orderId);
  if (!o) throw notFound('order');
  // Guards against double approval / double fulfilment: only a payment that is still under review on an order that is still under review can be decided.
  if (p.status !== 'under_review' || o.status !== 'payment_under_review') throw new AppError(409, 'already_processed', 'This payment has already been processed');
  return { p, o };
}

export async function approvePayment(paymentId: string, actor: Actor, ip?: string) {
  const orderId = await repo().lock(async () => {
    const { p, o } = await loadPaymentForReview(paymentId);
    await repo().update('Payments', p.id, { status: 'confirmed', reviewedBy: actor.id, reviewedAt: now() });
    await repo().update('Orders', o.id, {
      status: 'payment_confirmed', paymentStatus: 'confirmed', history: [...o.history, event('payment_confirmed', actor)], version: (o.version ?? 1) + 1,
    });
    for (const i of await repo().list('OrderItems', (x) => x.orderId === o.id)) {
      const prod = await repo().get('Products', i.productId);
      if (prod) await repo().update('Products', prod.id, { soldCount: (prod.soldCount ?? 0) + i.quantity });
    }
    await notify(o.userId, 'payment_confirmed', { orderNumber: o.orderNumber, orderId: o.id });
    await audit(actor, 'payment.approved', 'payment', p.id, { orderId: o.id, amount: p.amount, reference: p.reference }, ip);
    return o.id as string;
  });
  return getOrderAdmin(orderId);
}
export async function rejectPayment(paymentId: string, reason: string, actor: Actor, ip?: string) {
  const settings = await getSettings();
  const orderId = await repo().lock(async () => {
    const { p, o } = await loadPaymentForReview(paymentId);
    await repo().update('Payments', p.id, { status: 'rejected', rejectReason: reason, reviewedBy: actor.id, reviewedAt: now() });
    const extended = new Date(Date.now() + settings.paymentDeadlineHours * 3600_000).toISOString();
    await repo().update('Orders', o.id, {
      status: 'awaiting_payment', paymentStatus: 'rejected', paymentDeadline: extended > (o.paymentDeadline ?? '') ? extended : o.paymentDeadline,
      history: [...o.history, event('awaiting_payment', actor, `payment rejected: ${reason}`)], version: (o.version ?? 1) + 1,
    });
    await notify(o.userId, 'payment_rejected', { orderNumber: o.orderNumber, orderId: o.id, reason });
    await audit(actor, 'payment.rejected', 'payment', p.id, { orderId: o.id, reason }, ip);
    return o.id as string;
  });
  return getOrderAdmin(orderId);
}
export async function requestClarification(paymentId: string, message: string, actor: Actor, ip?: string) {
  const p = await repo().get('Payments', paymentId);
  if (!p) throw notFound('payment');
  const o = await repo().get('Orders', p.orderId);
  if (!o) throw notFound('order');
  await notify(o.userId, 'payment_clarification', { orderNumber: o.orderNumber, orderId: o.id, message });
  await audit(actor, 'payment.clarification_requested', 'payment', paymentId, { message }, ip);
  return { sent: true };
}

/** Manual refund workflow: the admin returns the money outside the system (bank transfer), then records it here. */
export async function refundOrder(orderId: string, note: string, actor: Actor, ip?: string) {
  await repo().lock(async () => {
    const o = await repo().get('Orders', orderId);
    if (!o) throw notFound('order');
    if (o.paymentStatus !== 'confirmed') throw new AppError(409, 'not_refundable', 'Only orders with a confirmed payment can be refunded');
    if (!canTransition(o.status, 'refunded')) throw new AppError(409, 'invalid_transition', `Cannot refund an order that is ${o.status}`);
    if (o.stockReserved && o.status !== 'delivered') await restoreStock(o.id);
    for (const p of await repo().list('Payments', (x) => x.orderId === o.id && x.status === 'confirmed')) {
      await repo().update('Payments', p.id, { status: 'refunded', refundedBy: actor.id, refundedAt: now(), refundNote: note });
    }
    await repo().update('Orders', o.id, { status: 'refunded', paymentStatus: 'refunded', stockReserved: false, history: [...o.history, event('refunded', actor, note)], version: (o.version ?? 1) + 1 });
    await notify(o.userId, 'order_refunded', { orderNumber: o.orderNumber, orderId: o.id });
    await audit(actor, 'order.refunded', 'order', o.id, { note, amount: o.total }, ip);
  });
  return getOrderAdmin(orderId);
}

/* --------------------------- fulfilment & delivery --------------------------- */
export async function setFulfilmentStatus(orderId: string, status: OrderStatus, note: string | undefined, actor: Actor) {
  await repo().lock(async () => {
    const o = await repo().get('Orders', orderId);
    if (!o) throw notFound('order');
    if (o.paymentStatus !== 'confirmed') throw new AppError(409, 'payment_not_confirmed', 'Fulfilment can only start after the payment is confirmed');
    if (!canTransition(o.status, status)) throw new AppError(409, 'invalid_transition', `Cannot change an order from ${o.status} to ${status}`);
    await repo().update('Orders', orderId, { status, history: [...o.history, event(status, actor, note)], version: (o.version ?? 1) + 1 });
    const d = (await repo().list('Deliveries', (x) => x.orderId === orderId))[0];
    if (d && status === 'delivered') await repo().update('Deliveries', d.id, { status: 'delivered' });
    await notify(o.userId, `order_${status}`, { orderNumber: o.orderNumber, orderId: orderId });
  });
  return getOrderAdmin(orderId);
}
export async function assignCourier(orderId: string, courierName: string, courierPhone: string, actor: Actor, ip?: string) {
  await repo().lock(async () => {
    const o = await repo().get('Orders', orderId);
    if (!o) throw notFound('order');
    if (['cancelled', 'refunded', 'delivered'].includes(o.status)) throw new AppError(409, 'invalid_state', 'Cannot assign a courier to this order');
    const d = (await repo().list('Deliveries', (x) => x.orderId === orderId))[0];
    const patch = { courierName, courierPhone, status: 'assigned', assignedBy: actor.id, assignedAt: now() };
    if (d) await repo().update('Deliveries', d.id, patch); else await repo().insert('Deliveries', { id: newId('dlv'), orderId, ...patch });
    await audit(actor, 'delivery.assigned', 'order', orderId, { courierName }, ip);
  });
  return getOrderAdmin(orderId);
}
export async function resolveReceiptRef(paymentId: string) {
  const p = await repo().get('Payments', paymentId);
  if (!p || !p.receiptRef) throw notFound('receipt');
  return p.receiptRef as string;
}
