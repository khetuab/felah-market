import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import type { Product } from '@felah/shared';
import { useI18n } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { useToast } from '../lib/toast';
import { ProductImage } from './ProductImage';

export const isPurchasable = (p: Pick<Product, 'available' | 'stock'>) => p.available && p.stock > 0;

export function ProductCard({ p }: { p: Product }) {
  const { t, pick, money } = useI18n();
  const cart = useCart();
  const toast = useToast();
  const ok = isPurchasable(p);
  const inCart = cart.items.find((i) => i.productId === p.id)?.quantity ?? 0;
  return (
    <article className="card flex flex-col overflow-hidden">
      <Link to={`/product/${p.id}`} className="block">
        <div className="relative"><ProductImage url={p.images[0]?.url} alt={pick(p, 'name')} />
          {p.salePrice != null && <span className="chip absolute left-2 top-2 bg-accent text-ink">{t('product.sale')}</span>}
          {!ok && <span className="chip absolute right-2 top-2 bg-ink/80 text-white">{t('product.out_of_stock')}</span>}</div>
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <Link to={`/product/${p.id}`} className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug">{pick(p, 'name')}</Link>
        <div className="mt-auto flex items-end justify-between gap-2">
          <div>
            <p className="font-bold text-brand-700">{money(p.salePrice ?? p.price)}</p>
            {p.salePrice != null && <p className="text-xs text-ink-soft line-through">{money(p.price)}</p>}
            <p className="text-xs text-ink-soft">/ {t(`unit.${p.unit}`)}</p>
          </div>
          <button className="btn btn-primary !min-h-[44px] !min-w-[44px] !px-0" disabled={!ok || inCart >= p.stock} aria-label={`${t('product.add_to_cart')}: ${pick(p, 'name')}`}
            onClick={() => { cart.add(p.id, 1, p.stock); toast(t('cart.added')); }}><Plus size={20} /></button>
        </div>
      </div>
    </article>
  );
}
