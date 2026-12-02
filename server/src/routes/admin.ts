import fs from 'node:fs';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  assignSchema, categoryInputSchema, messageSchema, orderStatusSchema, paymentApproveSchema, productInputSchema,
  promotionInputSchema, reasonSchema, refundSchema, settingsSchema, zoneInputSchema, ORDER_STATUSES, PAYMENT_STATUSES,
} from '@felah/shared';
import { ah, adminOnly, ok, requireAuth, staff, validate } from '../http/middleware';
import { AppError } from '../utils';
import * as admin from '../services/admin';
import * as catalog from '../services/catalog';
import * as orders from '../services/orders';
import * as auth from '../services/auth';
import * as commerce from '../services/commerce';
import { getSettings, updateSettings } from '../services/settings';
import { listAudit } from '../services/audit';
import { listNotifications, markAllRead } from '../services/notifications';
import { MAX_IMAGE_BYTES, resolveReceipt, uploadPublicImage } from '../services/media';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } });
const page = z.object({ page: z.coerce.number().int().min(1).optional().default(1), pageSize: z.coerce.number().int().min(1).max(100).optional().default(20) });
const actor = (req: any) => ({ id: req.user.id as string, role: req.user.role as string });

export function adminRouter() {
  const r = Router();
  r.use('/admin', requireAuth, staff);

  r.get('/admin/stats', ah(async (_req, res) => ok(res, await admin.dashboardStats())));
  r.get('/admin/notifications', ah(async (_req, res) => ok(res, await listNotifications('admin'))));
  r.post('/admin/notifications/read-all', ah(async (_req, res) => ok(res, { count: await markAllRead('admin') })));

  // products
  r.get('/admin/products', validate(page.extend({ q: z.string().max(80).optional(), category: z.string().optional(), sort: z.string().optional(), lowStock: z.enum(['true']).optional() }), 'query'),
    ah(async (req, res) => ok(res, await catalog.adminListProducts({ ...req.validated, lowStock: req.validated.lowStock === 'true' }, (await getSettings()).lowStockThreshold))));
  r.post('/admin/products', validate(productInputSchema), ah(async (req, res) => ok(res, await catalog.createProduct(req.body, actor(req), req.ip), 201)));
  r.put('/admin/products/:id', validate(productInputSchema), ah(async (req, res) => ok(res, await catalog.updateProduct(req.params.id, req.body, actor(req), req.ip))));
  r.delete('/admin/products/:id', adminOnly, ah(async (req, res) => { await catalog.deleteProduct(req.params.id, actor(req), req.ip); ok(res, { ok: true }); }));
  r.post('/admin/uploads', upload.single('image'), ah(async (req, res) => ok(res, await uploadPublicImage(req.file?.buffer as Buffer), 201)));

  // categories
  r.get('/admin/categories', ah(async (_req, res) => ok(res, await catalog.listCategories(true))));
  r.post('/admin/categories', adminOnly, validate(categoryInputSchema), ah(async (req, res) => ok(res, await admin.createCategory(req.body, actor(req), req.ip), 201)));
  r.put('/admin/categories/:id', adminOnly, validate(categoryInputSchema), ah(async (req, res) => ok(res, await admin.updateCategory(req.params.id, req.body, actor(req), req.ip))));
  r.delete('/admin/categories/:id', adminOnly, ah(async (req, res) => { await admin.deleteCategory(req.params.id, actor(req), req.ip); ok(res, { ok: true }); }));

  // orders & payments
  r.get('/admin/orders', validate(page.extend({
    status: z.enum(ORDER_STATUSES).optional(), paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
    from: z.string().max(30).optional(), to: z.string().max(30).optional(), q: z.string().max(60).optional(),
  }), 'query'), ah(async (req, res) => ok(res, await orders.listOrdersAdmin(req.validated))));
  r.get('/admin/orders/:id', ah(async (req, res) => ok(res, await orders.getOrderAdmin(req.params.id))));
  r.post('/admin/orders/:id/status', validate(orderStatusSchema), ah(async (req, res) => ok(res, await orders.setFulfilmentStatus(req.params.id, req.body.status, req.body.note, actor(req)))));
  r.post('/admin/orders/:id/cancel', validate(reasonSchema), ah(async (req, res) => ok(res, await orders.cancelOrderAdmin(req.params.id, req.body.reason, actor(req), req.ip))));
  r.post('/admin/orders/:id/refund', adminOnly, validate(refundSchema), ah(async (req, res) => ok(res, await orders.refundOrder(req.params.id, req.body.note, actor(req), req.ip))));
  r.post('/admin/orders/:id/assign', validate(assignSchema), ah(async (req, res) => ok(res, await orders.assignCourier(req.params.id, req.body.courierName, req.body.courierPhone, actor(req), req.ip))));
  r.post('/admin/payments/:id/approve', validate(paymentApproveSchema), ah(async (req, res) => ok(res, await orders.approvePayment(req.params.id, actor(req), req.ip))));
  r.post('/admin/payments/:id/reject', validate(reasonSchema), ah(async (req, res) => ok(res, await orders.rejectPayment(req.params.id, req.body.reason, actor(req), req.ip))));
  r.post('/admin/payments/:id/clarify', validate(messageSchema), ah(async (req, res) => ok(res, await orders.requestClarification(req.params.id, req.body.message, actor(req), req.ip))));
  // Payment evidence is only ever served to authenticated staff, never from a public URL.
  r.get('/admin/payments/:id/receipt', ah(async (req, res) => {
    const target = resolveReceipt(await orders.resolveReceiptRef(req.params.id));
    res.setHeader('Cache-Control', 'private, no-store');
    if (target.redirect) return res.redirect(302, target.redirect);
    if (!target.file || !fs.existsSync(target.file)) throw new AppError(404, 'not_found', 'Receipt not found');
    res.sendFile(target.file);
  }));

  // customers
  r.get('/admin/customers', validate(page.extend({ q: z.string().max(40).optional() }), 'query'), ah(async (req, res) => ok(res, await admin.listCustomers(req.validated))));
  r.get('/admin/customers/:id', ah(async (req, res) => ok(res, await admin.getCustomer(req.params.id))));
  r.post('/admin/customers/:id/suspend', adminOnly, validate(reasonSchema), ah(async (req, res) => ok(res, await admin.suspendCustomer(req.params.id, req.body.reason, actor(req), req.ip))));
  r.post('/admin/customers/:id/reactivate', adminOnly, ah(async (req, res) => ok(res, await admin.reactivateCustomer(req.params.id, actor(req), req.ip))));
  r.post('/admin/customers/:id/reset-code', adminOnly, ah(async (req, res) => ok(res, await auth.issueResetCode(req.params.id, actor(req), req.ip), 201)));

  // delivery zones
  r.get('/admin/zones', ah(async (_req, res) => ok(res, await commerce.listZones(true))));
  r.post('/admin/zones', adminOnly, validate(zoneInputSchema), ah(async (req, res) => ok(res, await admin.createZone(req.body, actor(req), req.ip), 201)));
  r.put('/admin/zones/:id', adminOnly, validate(zoneInputSchema), ah(async (req, res) => ok(res, await admin.updateZone(req.params.id, req.body, actor(req), req.ip))));
  r.delete('/admin/zones/:id', adminOnly, ah(async (req, res) => { await admin.deleteZone(req.params.id, actor(req), req.ip); ok(res, { ok: true }); }));

  // promotions
  r.get('/admin/promotions', ah(async (_req, res) => ok(res, await admin.listPromotions())));
  r.post('/admin/promotions', adminOnly, validate(promotionInputSchema), ah(async (req, res) => ok(res, await admin.createPromotion(req.body, actor(req), req.ip), 201)));
  r.put('/admin/promotions/:id', adminOnly, validate(promotionInputSchema), ah(async (req, res) => ok(res, await admin.updatePromotion(req.params.id, req.body, actor(req), req.ip))));
  r.delete('/admin/promotions/:id', adminOnly, ah(async (req, res) => { await admin.deletePromotion(req.params.id, actor(req), req.ip); ok(res, { ok: true }); }));

  // settings & audit (administrators only)
  r.get('/admin/settings', adminOnly, ah(async (_req, res) => ok(res, await getSettings())));
  r.put('/admin/settings', adminOnly, validate(settingsSchema), ah(async (req, res) => ok(res, await updateSettings(req.body, actor(req), req.ip))));
  r.get('/admin/audit', adminOnly, validate(page.extend({ action: z.string().max(60).optional() }), 'query'), ah(async (req, res) => ok(res, await listAudit(req.validated))));
  return r;
}
