import { repo } from '../store';
import { AppError, newId, notFound, now, round2 } from '../utils';
import { audit, type Actor } from './audit';
import { destroyImages } from './media';
import type { Row } from '../repo/base';

export const productView = (p: Row) => {
  const { version: _v, ...rest } = p;
  return { ...rest, images: p.images ?? [] };
};
const norm = (s: string) => s.toLowerCase().normalize('NFKC');

export async function listCategories(all = false) {
  const rows = await repo().list('Categories', (c) => all || c.active);
  return rows.sort((a, b) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn));
}

export async function listProducts(q: { q?: string; category?: string; minPrice?: number; maxPrice?: number; inStock?: string; sort: string; page: number; pageSize: number }) {
  let rows = await repo().list('Products');
  if (q.category) {
    const cats = await repo().list('Categories');
    const cat = cats.find((c) => c.id === q.category || c.slug === q.category);
    rows = rows.filter((p) => cat && p.categoryId === cat.id);
  }
  if (q.q) {
    const needle = norm(q.q);
    rows = rows.filter((p) => [p.nameEn, p.nameAm, p.sku].some((f) => norm(f ?? '').includes(needle)));
  }
  const eff = (p: Row) => p.salePrice ?? p.price;
  if (q.minPrice !== undefined) rows = rows.filter((p) => eff(p) >= q.minPrice!);
  if (q.maxPrice !== undefined) rows = rows.filter((p) => eff(p) <= q.maxPrice!);
  if (q.inStock === 'true') rows = rows.filter((p) => p.available && p.stock > 0);
  rows.sort({
    price_asc: (a: Row, b: Row) => eff(a) - eff(b),
    price_desc: (a: Row, b: Row) => eff(b) - eff(a),
    popular: (a: Row, b: Row) => b.soldCount - a.soldCount || b.createdAt.localeCompare(a.createdAt),
    newest: (a: Row, b: Row) => b.createdAt.localeCompare(a.createdAt),
  }[q.sort] ?? ((a: Row, b: Row) => b.createdAt.localeCompare(a.createdAt)));
  const total = rows.length;
  const items = rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize).map(productView);
  return { items, page: q.page, pageSize: q.pageSize, total };
}

export async function getProduct(idOrSku: string) {
  const p = (await repo().get('Products', idOrSku)) ?? (await repo().list('Products', (x) => x.sku === idOrSku))[0];
  if (!p) throw notFound('product');
  return productView(p);
}
export async function relatedProducts(id: string, limit = 6) {
  const p = await repo().get('Products', id);
  if (!p) throw notFound('product');
  const rows = await repo().list('Products', (x) => x.categoryId === p.categoryId && x.id !== id && x.available);
  return rows.sort((a, b) => b.soldCount - a.soldCount).slice(0, limit).map(productView);
}

export async function homeData() {
  const all = await repo().list('Products');
  const visible = all.filter((p) => p.available);
  const top = (arr: Row[], n = 8) => arr.slice(0, n).map(productView);
  const t = now();
  const promos = (await repo().list('Promotions', (p) => p.active && (!p.startsAt || p.startsAt <= t) && (!p.endsAt || p.endsAt >= t)));
  return {
    categories: await listCategories(),
    featured: top(visible.filter((p) => p.featured)),
    popular: top([...visible].sort((a, b) => b.soldCount - a.soldCount || b.createdAt.localeCompare(a.createdAt))),
    newArrivals: top([...visible].sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    offers: top(visible.filter((p) => p.salePrice != null)),
    promotions: promos,
  };
}

/* ------------------------------- admin ------------------------------- */
export async function adminListProducts(q: { q?: string; category?: string; sort?: string; page: number; pageSize: number; lowStock?: boolean }, lowStockThreshold: number) {
  let rows = await repo().list('Products');
  if (q.category) rows = rows.filter((p) => p.categoryId === q.category);
  if (q.q) { const n = norm(q.q); rows = rows.filter((p) => [p.nameEn, p.nameAm, p.sku].some((f) => norm(f ?? '').includes(n))); }
  if (q.lowStock) rows = rows.filter((p) => p.stock <= lowStockThreshold);
  rows.sort((a, b) => (q.sort === 'stock' ? a.stock - b.stock : q.sort === 'price' ? a.price - b.price : b.updatedAt.localeCompare(a.updatedAt)));
  return { items: rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize).map(productView), page: q.page, pageSize: q.pageSize, total: rows.length };
}

export async function createProduct(input: Record<string, any>, actor: Actor, ip?: string) {
  return repo().lock(async () => {
    if (!(await repo().get('Categories', input.categoryId))) throw new AppError(422, 'validation_failed', 'Unknown category', { categoryId: 'validation.unknown_category' });
    if ((await repo().list('Products', (p) => p.sku.toLowerCase() === input.sku.toLowerCase())).length) throw new AppError(409, 'sku_taken', 'SKU already exists', { sku: 'validation.sku_taken' });
    const row = await repo().insert('Products', { ...input, id: newId('prd'), soldCount: 0, version: 1 });
    await audit(actor, 'product.created', 'product', row.id, { sku: row.sku, price: row.price, stock: row.stock }, ip);
    return productView(row);
  });
}

export async function updateProduct(id: string, input: Record<string, any>, actor: Actor, ip?: string) {
  const { removed, row } = await repo().lock(async () => {
    const old = await repo().get('Products', id);
    if (!old) throw notFound('product');
    if (!(await repo().get('Categories', input.categoryId))) throw new AppError(422, 'validation_failed', 'Unknown category', { categoryId: 'validation.unknown_category' });
    if ((await repo().list('Products', (p) => p.id !== id && p.sku.toLowerCase() === input.sku.toLowerCase())).length) throw new AppError(409, 'sku_taken', 'SKU already exists', { sku: 'validation.sku_taken' });
    const row = await repo().update('Products', id, { ...input, version: (old.version ?? 1) + 1 });
    if (old.price !== row.price || old.salePrice !== row.salePrice) await audit(actor, 'product.price_changed', 'product', id, { price: [old.price, row.price], salePrice: [old.salePrice, row.salePrice] }, ip);
    if (old.stock !== row.stock) await audit(actor, 'product.stock_changed', 'product', id, { stock: [old.stock, row.stock] }, ip);
    const keep = new Set((row.images ?? []).map((i: any) => i.publicId).filter(Boolean));
    const removed = (old.images ?? []).map((i: any) => i.publicId).filter((p: string | undefined) => p && !keep.has(p)) as string[];
    return { removed, row };
  });
  if (removed.length) void destroyImages(removed);
  return productView(row);
}

export async function deleteProduct(id: string, actor: Actor, ip?: string) {
  const removed = await repo().lock(async () => {
    const p = await repo().get('Products', id);
    if (!p) throw notFound('product');
    const used = await repo().list('OrderItems', (i) => i.productId === id);
    if (used.length) throw new AppError(409, 'product_has_orders', 'This product appears in past orders. Mark it unavailable instead of deleting it.');
    await repo().remove('Products', id);
    await audit(actor, 'product.deleted', 'product', id, { sku: p.sku }, ip);
    return (p.images ?? []).map((i: any) => i.publicId).filter(Boolean) as string[];
  });
  void destroyImages(removed);
}

/* ------------------------------- reviews ------------------------------- */
export async function listReviews(productId: string) {
  const rows = (await repo().list('Reviews', (r) => r.productId === productId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const users = new Map((await repo().list('Users')).map((u) => [u.id, u]));
  const items = rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, author: (users.get(r.userId)?.name || '').split(' ')[0] || '•••' }));
  const average = items.length ? round2(items.reduce((s, r) => s + r.rating, 0) / items.length) : null;
  return { items, average, count: items.length };
}
export async function upsertReview(userId: string, productId: string, input: { rating: number; comment: string }) {
  return repo().lock(async () => {
    if (!(await repo().get('Products', productId))) throw notFound('product');
    const orders = await repo().list('Orders', (o) => o.userId === userId && o.status === 'delivered');
    const items = await repo().list('OrderItems', (i) => i.productId === productId && orders.some((o) => o.id === i.orderId));
    if (!items.length) throw new AppError(403, 'review_requires_purchase', 'Only customers who received this product can review it');
    const existing = (await repo().list('Reviews', (r) => r.userId === userId && r.productId === productId))[0];
    if (existing) return repo().update('Reviews', existing.id, input);
    return repo().insert('Reviews', { id: newId('rev'), productId, userId, ...input });
  });
}
