import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Minus, Plus, Star, Truck } from 'lucide-react';
import type { Product } from '@felah/shared';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { useToast } from '../lib/toast';
import { ErrorState, Skeleton } from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import { ProductCard, isPurchasable } from '../components/ProductCard';

export default function ProductPage() {
  const { id = '' } = useParams();
  const { t, pick, money } = useI18n();
  const cart = useCart(); const toast = useToast();
  const [qty, setQty] = useState(1); const [img, setImg] = useState(0);
  const q = useQuery({ queryKey: ['product', id], queryFn: () => api.get<Product>(`/products/${id}`) });
  const related = useQuery({ queryKey: ['related', id], queryFn: () => api.get<Product[]>(`/products/${id}/related`), enabled: !!q.data });
  const reviews = useQuery({ queryKey: ['reviews', id], queryFn: () => api.get<{ items: any[]; average: number | null; count: number }>(`/products/${id}/reviews`), enabled: !!q.data });
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  useEffect(() => { if (q.data) { try { const r: string[] = JSON.parse(localStorage.getItem('fm_recent') ?? '[]'); localStorage.setItem('fm_recent', JSON.stringify([q.data.id, ...r.filter((x) => x !== q.data!.id)].slice(0, 8))); } catch { /* ignore */ } } }, [q.data]);
  useEffect(() => { setQty(1); setImg(0); }, [id]);
  if (q.isLoading) return <div className="grid gap-4 md:grid-cols-2"><Skeleton className="aspect-square" /><Skeleton className="h-64" /></div>;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data!;
  const ok = isPurchasable(p);
  const inCart = cart.items.find((i) => i.productId === p.id)?.quantity ?? 0;
  const maxMore = Math.max(0, p.stock - inCart);
  return (
    <div>
      <nav className="mb-3 text-sm"><Link to="/shop" className="font-semibold text-brand-700 underline">{t('shop.title')}</Link></nav>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <div className="card overflow-hidden"><ProductImage url={p.images[img]?.url} alt={pick(p, 'name')} width={720} eager /></div>
          {p.images.length > 1 && <ul className="mt-2 flex gap-2 overflow-x-auto">{p.images.map((im, i) => <li key={im.url}><button onClick={() => setImg(i)} aria-label={`${t('product.image')} ${i + 1}`} className={`overflow-hidden rounded-xl border-2 ${i === img ? 'border-brand-600' : 'border-transparent'}`}><ProductImage url={im.url} alt="" width={160} className="h-16 w-16" /></button></li>)}</ul>}
        </div>
        <div className="card p-4">
          <h1 className="text-2xl font-bold">{pick(p, 'name')}</h1>
          <p className="text-sm text-ink-soft">SKU: {p.sku}</p>
          {reviews.data?.average != null && <p className="mt-1 flex items-center gap-1 text-sm"><Star size={16} className="fill-accent text-accent" aria-hidden />{reviews.data.average} ({reviews.data.count})</p>}
          <div className="mt-3 flex items-baseline gap-3"><span className="text-3xl font-bold text-brand-700">{money(p.salePrice ?? p.price)}</span>{p.salePrice != null && <span className="text-ink-soft line-through">{money(p.price)}</span>}<span className="text-sm text-ink-soft">/ {t(`unit.${p.unit}`)}</span></div>
          <p className={`mt-2 text-sm font-semibold ${ok ? 'text-brand-700' : 'text-red-700'}`}>{ok ? t('product.in_stock', { n: p.stock }) : t('product.out_of_stock')}</p>
          {pick(p, 'desc') && <p className="mt-3 whitespace-pre-line text-ink-soft">{pick(p, 'desc')}</p>}
          <div className="mt-4 flex items-center gap-3">
            <div className="flex items-center rounded-xl border border-cream-200" role="group" aria-label={t('product.quantity')}>
              <button className="btn btn-ghost !px-3" onClick={() => setQty((x) => Math.max(1, x - 1))} aria-label="−" disabled={!ok}><Minus size={18} /></button>
              <span className="w-10 text-center font-semibold" aria-live="polite">{qty}</span>
              <button className="btn btn-ghost !px-3" onClick={() => setQty((x) => Math.min(Math.max(1, maxMore), x + 1))} aria-label="+" disabled={!ok || qty >= maxMore}><Plus size={18} /></button>
            </div>
            <button className="btn btn-primary flex-1" disabled={!ok || maxMore < 1} onClick={() => { cart.add(p.id, Math.min(qty, maxMore), p.stock); toast(t('cart.added')); }}>{t('product.add_to_cart')}</button>
          </div>
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-accent-light p-3 text-sm text-accent-dark"><Truck size={18} className="mt-0.5 shrink-0" aria-hidden /><span>{t('home.delivery_text')} {settings.data?.businessHours}</span></p>
        </div>
      </div>
      {!!reviews.data?.items.length && (
        <section className="mt-6"><h2 className="mb-2 text-lg font-bold">{t('product.reviews')}</h2>
          <ul className="grid gap-2">{reviews.data.items.map((r) => <li key={r.id} className="card p-3 text-sm"><p className="flex items-center gap-1 font-semibold"><Star size={14} className="fill-accent text-accent" aria-hidden />{r.rating} · {r.author}</p>{r.comment && <p className="text-ink-soft">{r.comment}</p>}</li>)}</ul></section>
      )}
      {!!related.data?.length && <section className="mt-6"><h2 className="mb-2 text-lg font-bold">{t('product.related')}</h2><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{related.data.slice(0, 4).map((r) => <ProductCard key={r.id} p={r} />)}</div></section>}
    </div>
  );
}
