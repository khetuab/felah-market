# Google Sheets schema

Generated from server/src/repo/schema.ts. The server creates every worksheet and header row automatically on first start (STORAGE_DRIVER=sheets), so you normally never edit this by hand. **Do not rename worksheets, reorder/rename header cells, or edit rows while customers are ordering** - make changes through the admin dashboard.

IDs are stable random strings (e.g. ord_9f3a...), timestamps are ISO-8601 UTC, money is ETB as a number, statuses are explicit lowercase identifiers (never translated; the UI translates them).

## Users

Customers, staff and admins. passwordHash is a bcrypt hash; tokenVersion invalidates sessions.

| Column | Type |
|---|---|
| id | text |
| phone | text |
| passwordHash | text |
| name | text |
| role | text |
| language | text |
| phoneVerified | TRUE/FALSE |
| status | text |
| suspendReason | text |
| tokenVersion | number |
| createdAt | text |
| updatedAt | text |
| lastLoginAt | text |

## Categories

Editable product categories (bilingual names).

| Column | Type |
|---|---|
| id | text |
| slug | text |
| nameEn | text |
| nameAm | text |
| sortOrder | number |
| active | TRUE/FALSE |
| createdAt | text |
| updatedAt | text |

## Products

Catalogue. images = JSON list of {url, publicId}; version increments on every change.

| Column | Type |
|---|---|
| id | text |
| sku | text |
| nameEn | text |
| nameAm | text |
| descEn | text |
| descAm | text |
| categoryId | text |
| price | number |
| salePrice | number |
| unit | text |
| stock | number |
| available | TRUE/FALSE |
| featured | TRUE/FALSE |
| images | JSON |
| soldCount | number |
| version | number |
| createdAt | text |
| updatedAt | text |

## Addresses

Saved customer delivery addresses (zoneId -> DeliveryZones).

| Column | Type |
|---|---|
| id | text |
| userId | text |
| recipientName | text |
| recipientPhone | text |
| city | text |
| zoneId | text |
| subArea | text |
| street | text |
| landmark | text |
| instructions | text |
| lat | number |
| lng | number |
| isDefault | TRUE/FALSE |
| createdAt | text |
| updatedAt | text |

## Orders

One row per order. address is a JSON snapshot, history a JSON list of status events with actor and timestamp; stockReserved is true while stock is held.

| Column | Type |
|---|---|
| id | text |
| orderNumber | text |
| userId | text |
| idempotencyKey | text |
| status | text |
| paymentStatus | text |
| address | JSON |
| subtotal | number |
| discount | number |
| deliveryFee | number |
| total | number |
| zoneId | text |
| note | text |
| cancelReason | text |
| paymentDeadline | text |
| history | JSON |
| stockReserved | TRUE/FALSE |
| version | number |
| createdAt | text |
| updatedAt | text |

## OrderItems

Line items with price snapshots taken at order time.

| Column | Type |
|---|---|
| id | text |
| orderId | text |
| productId | text |
| sku | text |
| nameEn | text |
| nameAm | text |
| unit | text |
| unitPrice | number |
| listPrice | number |
| quantity | number |
| lineTotal | number |

## Payments

One row per payment submission (attempt). receiptRef is an opaque private reference, never a public URL.

| Column | Type |
|---|---|
| id | text |
| orderId | text |
| userId | text |
| amount | number |
| reference | text |
| receiptRef | text |
| status | text |
| attempt | number |
| submittedAt | text |
| reviewedBy | text |
| reviewedAt | text |
| rejectReason | text |
| refundedBy | text |
| refundedAt | text |
| refundNote | text |
| createdAt | text |
| updatedAt | text |

## DeliveryZones

Delivery areas with fee, free-delivery threshold and ETA. Empty fee = use the flat-fee setting.

| Column | Type |
|---|---|
| id | text |
| nameEn | text |
| nameAm | text |
| fee | number |
| freeThreshold | number |
| etaMinutes | number |
| active | TRUE/FALSE |
| createdAt | text |
| updatedAt | text |

## Deliveries

Courier assignment per order.

| Column | Type |
|---|---|
| id | text |
| orderId | text |
| courierName | text |
| courierPhone | text |
| status | text |
| assignedBy | text |
| assignedAt | text |
| createdAt | text |
| updatedAt | text |

## Reviews

Product reviews (delivered purchases only).

| Column | Type |
|---|---|
| id | text |
| productId | text |
| userId | text |
| rating | number |
| comment | text |
| createdAt | text |
| updatedAt | text |

## Notifications

In-app notifications. userId=admin is the staff inbox.

| Column | Type |
|---|---|
| id | text |
| userId | text |
| type | text |
| params | JSON |
| read | TRUE/FALSE |
| createdAt | text |

## Promotions

Homepage promotion banners.

| Column | Type |
|---|---|
| id | text |
| titleEn | text |
| titleAm | text |
| bodyEn | text |
| bodyAm | text |
| image | text |
| link | text |
| active | TRUE/FALSE |
| startsAt | text |
| endsAt | text |
| createdAt | text |
| updatedAt | text |

## Settings

Key/value store (value = JSON). Bank details live here.

| Column | Type |
|---|---|
| key | text |
| value | text |
| updatedAt | text |

## AdminAuditLogs

Append-only log of sensitive actions.

| Column | Type |
|---|---|
| id | text |
| actorId | text |
| actorRole | text |
| action | text |
| entity | text |
| entityId | text |
| details | JSON |
| ip | text |
| createdAt | text |

## Carts

Saved carts (id = userId).

| Column | Type |
|---|---|
| id | text |
| items | JSON |
| updatedAt | text |

## PasswordResets

Admin-issued one-time reset codes (hashed).

| Column | Type |
|---|---|
| id | text |
| userId | text |
| codeHash | text |
| attempts | number |
| used | TRUE/FALSE |
| expiresAt | text |
| createdAt | text |

