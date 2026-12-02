import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { Quote } from '@felah/shared';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { EmptyState, ErrorState, PageTitle, Skeleton } from '../components/ui';
import { ProductImage } from '../components/ProductImage';

export function useQuote(items: { productId: string; quantity: number }[], zoneId?: string) {
  return useQuery({
    queryKey: ['quote', items, zoneId], enabled: items.length > 0, placeholderData: (p) => p,
    queryFn: () => api.post<Quote>('/cart/quote', { items, zoneId: zoneId || undefined }),
  });
}
export function Totals({ q, showFee = true }: { q: Quote; showFee?: boolean }) {
  const { t, money } = useI18n();
  return (
    <dl className="grid gap-1 text-sm">
      <div className="flex justify-between"><dt>{t('cart.subtotal')}</dt><dd>{money(q.subtotal)}</dd></div>
      {q.discount > 0 && <div className="flex justify-between text-brand-700"><dt>{t('cart.discount')}</dt><dd>−{money(q.discount)}</dd></div>}
      {showFee && <div className="flex justify-between"><dt>{t('cart.delivery_fee')}</dt><dd>{q.deliveryFee === null ? t('cart.fee_at_checkout') : q.freeDelivery ? t('cart.free') : money(q.deliveryFee)}</dd></div>}
      <div className="mt-1 flex justify-between border-t border-cream-200 pt-2 text-lg font-bold"><dt>{t('cart.total')}</dt><dd>{q.total === null ? money(q.net) : money(q.total)}</dd></div>
    </dl>
  );
}

export default function Cart() {
  const { t, pick, money } = useI18n();
  const cart = useCart(); const nav = useNavigate();
  const q = useQuote(cart.items);
  if (!cart.items.length) return <><PageTitle>{t('cart.title')}</PageTitle><EmptyState title={t('cart.empty_title')} text={t('cart.empty_text')} action={<Link to="/shop" className="btn btn-primary">{t('home.shop_now')}</Link>} /></>;
  const issues = new Map((q.data?.issues ?? []).map((i) => [i.productId, i]));
  const blocked = !q.data || issues.size > 0 || q.data.belowMinimum;
  return (
    <div>
      <PageTitle>{t('cart.title')}</PageTitle>
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isLoading && <Skeleton className="h-40" />}
      {q.data && (
        <div className="grid gap-4 md:grid-cols-[1fr_320px]">
          <ul className="grid gap-3">
            {q.data.lines.map((l) => {
              const issue = issues.get(l.productId);
              return (
                <li key={l.productId} className="card flex gap-3 p-3">
                  <div className="w-20 shrink-0 overflow-hidden rounded-xl"><ProductImage url={l.product.images[0]?.url} alt="" width={160} /></div>
                  <div className="flex flex-1 flex-col gap-1">
                    <Link to={`/product/${l.productId}`} className="font-semibold leading-snug">{pick(l.product, 'name')}</Link>
                    <p className="text-sm text-ink-soft">{money(l.unitPrice)} / {t(`unit.${l.product.unit}`)}</p>
                    {issue && <p role="alert" className="text-sm font-semibold text-red-700">{issue.code === 'stock_insufficient' ? t('cart.stock_issue', { n: issue.available ?? 0 }) : t('cart.unavailable')}</p>}
                    <div className="mt-auto flex items-center justify-between">
                      <div className="flex items-center rounded-xl border border-cream-200">
                        <button className="btn btn-ghost !px-3" aria-label="−" onClick={() => (l.quantity > 1 ? cart.setQty(l.productId, l.quantity - 1) : cart.remove(l.productId))}><Minus size={16} /></button>
                        <span className="w-8 text-center font-semibold">{l.quantity}</span>
                        <button className="btn btn-ghost !px-3" aria-label="+" disabled={l.quantity >= l.product.stock} onClick={() => cart.setQty(l.productId, l.quantity + 1, l.product.stock)}><Plus size={16} /></button>
                      </div>
                      <p className="font-bold">{money(l.lineTotal)}</p>
                      <button className="btn btn-ghost !px-2 text-red-700" aria-label={t('cart.remove')} onClick={() => cart.remove(l.productId)}><Trash2 size={18} /></button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <aside className="card h-fit p-4 md:sticky md:top-28">
            <h2 className="mb-2 font-bold">{t('cart.summary')}</h2>
            <Totals q={q.data} />
            {q.data.belowMinimum && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{t('cart.below_min', { amount: money(q.data.minOrderAmount) })}</p>}
            <button className="btn btn-primary mt-3 w-full" disabled={blocked} onClick={() => nav('/checkout')}>{t('cart.checkout')}</button>
          </aside>
        </div>
      )}
    </div>
  );
}
