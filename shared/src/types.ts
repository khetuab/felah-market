import type { OrderStatus, PaymentStatus, Unit } from './index';

export type Role = 'customer' | 'staff' | 'admin';
export type Lang = 'am' | 'en';

export interface PublicUser {
  id: string; phone: string; name: string; role: Role; language: Lang;
  phoneVerified: boolean; status: 'active' | 'suspended'; createdAt: string;
}
export interface ProductImage { url: string; publicId?: string }
export interface Category { id: string; slug: string; nameEn: string; nameAm: string; sortOrder: number; active: boolean }
export interface Product {
  id: string; sku: string; nameEn: string; nameAm: string; descEn: string; descAm: string;
  categoryId: string; price: number; salePrice: number | null; unit: Unit; stock: number;
  available: boolean; featured: boolean; images: ProductImage[]; soldCount: number;
  createdAt: string; updatedAt: string;
}
export interface DeliveryZone {
  id: string; nameEn: string; nameAm: string; fee: number | null; freeThreshold: number | null;
  etaMinutes: number | null; active: boolean;
}
export interface Address {
  id: string; userId: string; recipientName: string; recipientPhone: string; city: string; zoneId: string;
  subArea: string; street: string; landmark: string; instructions: string;
  lat: number | null; lng: number | null; isDefault: boolean;
}
export interface OrderItem {
  id: string; orderId: string; productId: string; sku: string; nameEn: string; nameAm: string; unit: Unit;
  unitPrice: number; listPrice: number; quantity: number; lineTotal: number;
}
export interface StatusEvent { status: OrderStatus; at: string; actorId: string; actorRole: string; note?: string }
export interface PaymentView {
  id: string; orderId: string; amount: number; reference: string; hasReceipt: boolean; status: PaymentStatus | string;
  attempt: number; submittedAt: string; reviewedAt: string; rejectReason: string; refundNote: string;
}
export interface PaymentInfo {
  bankName: string; accountHolder: string; accountNumber: string; extraPaymentDetails: string;
  instructionsEn: string; instructionsAm: string; supportPhone: string;
}
export interface Order {
  id: string; orderNumber: string; userId: string; status: OrderStatus; paymentStatus: PaymentStatus | string;
  address: Omit<Address, 'id' | 'userId' | 'isDefault'>; subtotal: number; discount: number; deliveryFee: number; total: number;
  note: string; cancelReason: string; paymentDeadline: string; history: StatusEvent[]; createdAt: string; updatedAt: string;
  items?: OrderItem[]; itemCount?: number; payments?: PaymentView[]; paymentInfo?: PaymentInfo | null;
  customer?: { id: string; phone: string; name: string };
  delivery?: { courierName: string; courierPhone: string; status: string } | null;
}
export interface QuoteLine { productId: string; quantity: number; product: Product; unitPrice: number; listPrice: number; lineTotal: number }
export interface QuoteIssue { productId: string; code: 'not_found' | 'unavailable' | 'stock_insufficient'; available?: number }
export interface Quote {
  lines: QuoteLine[]; subtotal: number; discount: number; net: number;
  deliveryFee: number | null; freeDelivery: boolean; total: number | null;
  minOrderAmount: number; belowMinimum: boolean; etaMinutes: number | null; issues: QuoteIssue[];
}
export interface Notification { id: string; type: string; params: Record<string, any> | null; read: boolean; createdAt: string }
export interface Promotion { id: string; titleEn: string; titleAm: string; bodyEn: string; bodyAm: string; image: string; link: string; active: boolean; startsAt: string; endsAt: string }
export interface Paged<T> { items: T[]; page: number; pageSize: number; total: number }
