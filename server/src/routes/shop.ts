import { Router } from 'express';
import multer from 'multer';
import {
  addressSchema, cartItemsSchema, checkoutSchema, paymentSubmitSchema, productQuerySchema, quoteSchema, reviewSchema,
} from '@felah/shared';
import { ah, ok, requireAuth, validate } from '../http/middleware';
import { AppError } from '../utils';
import * as catalog from '../services/catalog';
import * as commerce from '../services/commerce';
import * as orders from '../services/orders';
import * as notifications from '../services/notifications';
import { getSettings, publicSettings } from '../services/settings';
import { MAX_IMAGE_BYTES } from '../services/media';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } });

export function shopRouter() {
  const r = Router();

  r.get('/settings/public', ah(async (_req, res) => ok(res, publicSettings(await getSettings()))));
  r.get('/home', ah(async (_req, res) => ok(res, await catalog.homeData())));
  r.get('/categories', ah(async (_req, res) => ok(res, await catalog.listCategories())));
  r.get('/delivery/zones', ah(async (_req, res) => ok(res, await commerce.listZones(false))));
  r.get('/products', validate(productQuerySchema, 'query'), ah(async (req, res) => ok(res, await catalog.listProducts(req.validated))));
  r.get('/search', validate(productQuerySchema, 'query'), ah(async (req, res) => ok(res, await catalog.listProducts(req.validated))));
  r.get('/products/:id', ah(async (req, res) => ok(res, await catalog.getProduct(req.params.id))));
  r.get('/products/:id/related', ah(async (req, res) => ok(res, await catalog.relatedProducts(req.params.id))));
  r.get('/products/:id/reviews', ah(async (req, res) => ok(res, await catalog.listReviews(req.params.id))));
  r.post('/products/:id/reviews', requireAuth, validate(reviewSchema), ah(async (req, res) => ok(res, await catalog.upsertReview(req.user!.id, req.params.id, req.body), 201)));

  // Cart: pricing is always recomputed on the server; the client only ever sends product ids and quantities.
  r.post('/cart/quote', validate(quoteSchema), ah(async (req, res) => ok(res, await orders.computeQuote(req.body.items, req.body.zoneId))));
  r.get('/cart', requireAuth, ah(async (req, res) => ok(res, await commerce.getCart(req.user!.id))));
  r.put('/cart', requireAuth, validate(quoteSchema.pick({ items: true })), ah(async (req, res) => ok(res, await commerce.saveCart(req.user!.id, req.body.items))));

  r.get('/addresses', requireAuth, ah(async (req, res) => ok(res, await commerce.listAddresses(req.user!.id))));
  r.post('/addresses', requireAuth, validate(addressSchema), ah(async (req, res) => ok(res, await commerce.createAddress(req.user!.id, req.body), 201)));
  r.put('/addresses/:id', requireAuth, validate(addressSchema), ah(async (req, res) => ok(res, await commerce.updateAddress(req.user!.id, req.params.id, req.body))));
  r.delete('/addresses/:id', requireAuth, ah(async (req, res) => { await commerce.deleteAddress(req.user!.id, req.params.id); ok(res, { ok: true }); }));

  r.post('/checkout', requireAuth, validate(checkoutSchema), ah(async (req, res) => {
    const key = String(req.header('Idempotency-Key') ?? '').slice(0, 80) || undefined;
    ok(res, await orders.createOrder(req.user!, req.body, key), 201);
  }));
  r.get('/orders', requireAuth, ah(async (req, res) => ok(res, await orders.listMyOrders(req.user!.id))));
  r.get('/orders/:id', requireAuth, ah(async (req, res) => ok(res, await orders.getMyOrder(req.user!.id, req.params.id))));
  r.post('/orders/:id/cancel', requireAuth, ah(async (req, res) => ok(res, await orders.cancelMyOrder(req.user!.id, req.params.id))));
  r.post('/orders/:id/payment', requireAuth, upload.single('receipt'), ah(async (req, res) => {
    const parsed = paymentSubmitSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(422, 'validation_failed', 'Validation failed', { reference: parsed.error.issues[0]?.message ?? 'validation.reference' });
    ok(res, await orders.submitPayment(req.user!.id, req.params.id, parsed.data.reference, req.file?.buffer), 201);
  }));

  r.get('/notifications', requireAuth, ah(async (req, res) => ok(res, await notifications.listNotifications(req.user!.id))));
  r.post('/notifications/read-all', requireAuth, ah(async (req, res) => ok(res, { count: await notifications.markAllRead(req.user!.id) })));
  r.post('/notifications/:id/read', requireAuth, ah(async (req, res) => ok(res, await notifications.markRead(req.user!.id, req.params.id))));
  void cartItemsSchema;
  return r;
}
