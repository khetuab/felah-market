/** Worksheet definitions. Column syntax: name[:type]; types: s=string (default), n=number, b=boolean, j=JSON. */
export const SPEC = {
  Users: 'id phone passwordHash name role language phoneVerified:b status suspendReason tokenVersion:n createdAt updatedAt lastLoginAt',
  Categories: 'id slug nameEn nameAm sortOrder:n active:b createdAt updatedAt',
  Products: 'id sku nameEn nameAm descEn descAm categoryId price:n salePrice:n unit stock:n available:b featured:b images:j soldCount:n version:n createdAt updatedAt',
  Addresses: 'id userId recipientName recipientPhone city zoneId subArea street landmark instructions lat:n lng:n isDefault:b createdAt updatedAt',
  Orders: 'id orderNumber userId idempotencyKey status paymentStatus address:j subtotal:n discount:n deliveryFee:n total:n zoneId note cancelReason paymentDeadline history:j stockReserved:b version:n createdAt updatedAt',
  OrderItems: 'id orderId productId sku nameEn nameAm unit unitPrice:n listPrice:n quantity:n lineTotal:n',
  Payments: 'id orderId userId amount:n reference receiptRef status attempt:n submittedAt reviewedBy reviewedAt rejectReason refundedBy refundedAt refundNote createdAt updatedAt',
  DeliveryZones: 'id nameEn nameAm fee:n freeThreshold:n etaMinutes:n active:b createdAt updatedAt',
  Deliveries: 'id orderId courierName courierPhone status assignedBy assignedAt createdAt updatedAt',
  Reviews: 'id productId userId rating:n comment createdAt updatedAt',
  Notifications: 'id userId type params:j read:b createdAt',
  Promotions: 'id titleEn titleAm bodyEn bodyAm image link active:b startsAt endsAt createdAt updatedAt',
  Settings: 'key value updatedAt',
  AdminAuditLogs: 'id actorId actorRole action entity entityId details:j ip createdAt',
  Carts: 'id items:j updatedAt',
  PasswordResets: 'id userId codeHash attempts:n used:b expiresAt createdAt',
} as const;

export type TableName = keyof typeof SPEC;
export interface Col { name: string; type: 's' | 'n' | 'b' | 'j' }
export const TABLES = Object.keys(SPEC) as TableName[];
export const COLUMNS: Record<TableName, Col[]> = Object.fromEntries(
  TABLES.map((t) => [t, SPEC[t].split(/\s+/).map((c) => { const [name, type = 's'] = c.split(':'); return { name, type } as Col; })]),
) as Record<TableName, Col[]>;
export const keyOf = (t: TableName) => (t === 'Settings' ? 'key' : 'id');

export function toCell(type: Col['type'], v: unknown): string | number {
  if (v === null || v === undefined) return '';
  switch (type) {
    case 'n': return typeof v === 'number' ? v : Number(v);
    case 'b': return v ? 'TRUE' : 'FALSE';
    case 'j': return JSON.stringify(v);
    default: return String(v);
  }
}
export function fromCell(type: Col['type'], v: unknown): any {
  if (v === undefined || v === null || v === '') return type === 'b' ? false : type === 's' ? '' : null;
  switch (type) {
    case 'n': { const n = Number(v); return Number.isFinite(n) ? n : null; }
    case 'b': return v === true || String(v).toUpperCase() === 'TRUE';
    case 'j': try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
    default: return String(v);
  }
}
