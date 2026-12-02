import { z } from 'zod';
export * from './types';

/* ------------------------------ constants ------------------------------ */
export const ORDER_STATUSES = [
  'placed', 'awaiting_payment', 'payment_under_review', 'payment_confirmed', 'preparing',
  'ready_for_dispatch', 'out_for_delivery', 'delivered', 'cancelled', 'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['none', 'under_review', 'confirmed', 'rejected', 'refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Allowed order status transitions. Payment-related moves are additionally guarded server-side. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  placed: ['awaiting_payment', 'cancelled'],
  awaiting_payment: ['payment_under_review', 'cancelled'],
  payment_under_review: ['payment_confirmed', 'awaiting_payment', 'cancelled'],
  payment_confirmed: ['preparing', 'cancelled', 'refunded'],
  preparing: ['ready_for_dispatch', 'cancelled', 'refunded'],
  ready_for_dispatch: ['out_for_delivery', 'cancelled', 'refunded'],
  out_for_delivery: ['delivered', 'ready_for_dispatch', 'cancelled'],
  delivered: ['refunded'],
  cancelled: ['refunded'],
  refunded: [],
};
export const canTransition = (from: OrderStatus, to: OrderStatus) => ORDER_TRANSITIONS[from].includes(to);
/** Statuses an administrator may set directly (payment/cancel/refund have dedicated, audited endpoints). */
export const MANUAL_FULFILMENT_STATUSES = ['preparing', 'ready_for_dispatch', 'out_for_delivery', 'delivered'] as const;
export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  'awaiting_payment', 'payment_under_review', 'payment_confirmed', 'preparing', 'ready_for_dispatch', 'out_for_delivery',
];

export const UNITS = ['piece', 'kg', 'g', 'liter', 'ml', 'pack', 'dozen', 'bottle'] as const;
export type Unit = (typeof UNITS)[number];

/* ------------------------------- phone --------------------------------- */
/** Accepts 09XXXXXXXX, 07XXXXXXXX, +2519XXXXXXXX, +2517XXXXXXXX (and 251...). Returns canonical +251XXXXXXXXX or null. */
export function normalizeEthiopianPhone(input: string): string | null {
  const s = String(input ?? '').replace(/[\s\-().]/g, '');
  const m = /^(?:\+251|251|0)([79]\d{8})$/.exec(s);
  return m ? `+251${m[1]}` : null;
}

/* ------------------------------- schemas ------------------------------- */
// Error messages are i18n keys; the client translates them.
export const phoneSchema = z
  .string({ required_error: 'validation.required' })
  .trim()
  .min(1, 'validation.required')
  .transform((v, ctx) => {
    const n = normalizeEthiopianPhone(v);
    if (!n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'validation.phone' });
      return z.NEVER;
    }
    return n;
  });

export const passwordSchema = z
  .string({ required_error: 'validation.required' })
  .min(8, 'validation.password_min')
  .max(128, 'validation.password_max')
  .regex(/[A-Za-z]/, 'validation.password_letter')
  .regex(/\d/, 'validation.password_digit');

export const registerSchema = z
  .object({
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z.string({ required_error: 'validation.required' }),
    name: z.string().trim().max(80).optional().default(''),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'validation.password_match' });

export const loginSchema = z.object({ phone: phoneSchema, password: z.string().min(1, 'validation.required').max(128) });

export const resetRequestSchema = z.object({ phone: phoneSchema });
export const resetConfirmSchema = z
  .object({
    phone: phoneSchema,
    code: z.string().trim().regex(/^\d{8}$/, 'validation.code'),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'validation.password_match' });

export const profileSchema = z.object({
  name: z.string().trim().max(80).optional(),
  language: z.enum(['am', 'en']).optional(),
});
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1), password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'validation.password_match' });

export const addressSchema = z
  .object({
    recipientName: z.string().trim().min(2, 'validation.required').max(80),
    recipientPhone: phoneSchema,
    city: z.string().trim().max(60).optional().default(''),
    zoneId: z.string().min(1, 'validation.required'),
    subArea: z.string().trim().max(80).optional().default(''),
    street: z.string().trim().max(120).optional().default(''),
    landmark: z.string().trim().max(160).optional().default(''),
    instructions: z.string().trim().max(300).optional().default(''),
    lat: z.number().min(-90).max(90).nullable().optional().default(null),
    lng: z.number().min(-180).max(180).nullable().optional().default(null),
    isDefault: z.boolean().optional().default(false),
  })
  .refine((d) => d.street || d.landmark, { path: ['landmark'], message: 'validation.address_detail' });

export const imageRefSchema = z.object({
  url: z.string().max(500).regex(/^(https:\/\/|\/uploads\/)/, 'validation.image_url'),
  publicId: z.string().max(200).optional(),
});

export const productInputSchema = z
  .object({
    sku: z.string().trim().min(2, 'validation.required').max(40),
    nameEn: z.string().trim().min(1, 'validation.required').max(120),
    nameAm: z.string().trim().max(120).optional().default(''),
    descEn: z.string().trim().max(2000).optional().default(''),
    descAm: z.string().trim().max(2000).optional().default(''),
    categoryId: z.string().min(1, 'validation.required'),
    price: z.number({ invalid_type_error: 'validation.number' }).positive('validation.price_positive').max(10_000_000),
    salePrice: z.number().positive('validation.price_positive').nullable().optional().default(null),
    unit: z.enum(UNITS),
    stock: z.number({ invalid_type_error: 'validation.number' }).int('validation.integer').min(0, 'validation.min_zero').max(1_000_000),
    available: z.boolean().optional().default(true),
    featured: z.boolean().optional().default(false),
    images: z.array(imageRefSchema).max(8).optional().default([]),
  })
  .refine((d) => d.salePrice == null || d.salePrice < d.price, { path: ['salePrice'], message: 'validation.sale_lt_price' });

export const categoryInputSchema = z.object({
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/, 'validation.slug'),
  nameEn: z.string().trim().min(1, 'validation.required').max(80),
  nameAm: z.string().trim().max(80).optional().default(''),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  active: z.boolean().optional().default(true),
});

export const zoneInputSchema = z.object({
  nameEn: z.string().trim().min(1, 'validation.required').max(80),
  nameAm: z.string().trim().max(80).optional().default(''),
  fee: z.number().min(0).nullable().optional().default(null),
  freeThreshold: z.number().min(0).nullable().optional().default(null),
  etaMinutes: z.number().int().min(5).max(10080).nullable().optional().default(null),
  active: z.boolean().optional().default(true),
});

export const promotionInputSchema = z.object({
  titleEn: z.string().trim().min(1, 'validation.required').max(120),
  titleAm: z.string().trim().max(120).optional().default(''),
  bodyEn: z.string().trim().max(300).optional().default(''),
  bodyAm: z.string().trim().max(300).optional().default(''),
  image: z.string().max(500).regex(/^(https:\/\/|\/uploads\/|)$/, 'validation.image_url').optional().default(''),
  link: z.string().max(300).regex(/^(\/|https:\/\/|)/).optional().default(''),
  active: z.boolean().optional().default(true),
  startsAt: z.string().max(40).optional().default(''),
  endsAt: z.string().max(40).optional().default(''),
});

export const cartItemsSchema = z
  .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
  .max(60);
export const quoteSchema = z.object({ items: cartItemsSchema, zoneId: z.string().optional() });
export const checkoutSchema = z.object({
  items: cartItemsSchema.min(1, 'validation.cart_empty'),
  addressId: z.string().min(1, 'validation.required'),
  note: z.string().trim().max(300).optional().default(''),
});
export const paymentSubmitSchema = z.object({
  reference: z.string().trim().min(4, 'validation.reference').max(64, 'validation.reference').regex(/^[A-Za-z0-9\-_/.]+$/, 'validation.reference'),
});
export const paymentApproveSchema = z.object({ verified: z.literal(true, { errorMap: () => ({ message: 'validation.confirm_verified' }) }) });
export const reasonSchema = z.object({ reason: z.string().trim().min(3, 'validation.reason').max(300) });
export const messageSchema = z.object({ message: z.string().trim().min(3, 'validation.reason').max(300) });
export const refundSchema = z.object({ note: z.string().trim().min(3, 'validation.reason').max(300) });
export const orderStatusSchema = z.object({ status: z.enum(MANUAL_FULFILMENT_STATUSES), note: z.string().trim().max(300).optional() });
export const assignSchema = z.object({ courierName: z.string().trim().min(2).max(80), courierPhone: phoneSchema });
export const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional().default('') });

const str = z.string().max(5000);
export const settingsSchema = z
  .object({
    storeNameEn: z.string().trim().min(1).max(80), storeNameAm: z.string().trim().max(80), logoUrl: z.string().max(500),
    defaultLanguage: z.enum(['am', 'en']), supportPhone: str, supportEmail: z.string().max(120), storeAddress: str, businessHours: str,
    bankName: str, accountHolder: str, accountNumber: str, extraPaymentDetails: str,
    paymentInstructionsEn: str, paymentInstructionsAm: str,
    paymentDeadlineHours: z.number().min(1).max(168),
    minOrderAmount: z.number().min(0), flatDeliveryFee: z.number().min(0).nullable(), freeDeliveryThreshold: z.number().min(0).nullable(),
    lowStockThreshold: z.number().int().min(0).max(100000),
    maintenanceMode: z.boolean(), maintenanceMessage: str, serviceInterruption: str,
    cancellationPolicyEn: str, cancellationPolicyAm: str, privacyPolicyEn: str, privacyPolicyAm: str,
    termsEn: str, termsAm: str, refundPolicyEn: str, refundPolicyAm: str,
    couriers: z.array(z.object({ name: z.string().trim().min(2).max(80), phone: z.string().max(20) })).max(50),
  })
  .partial()
  .strict();
export type Settings = Required<z.infer<typeof settingsSchema>>;

export const productQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().max(80).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'popular', 'price_asc', 'price_desc']).optional().default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(20),
});
