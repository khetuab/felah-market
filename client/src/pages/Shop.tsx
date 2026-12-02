import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import type { Category, Paged, Product } from '@felah/shared';
import { api, qs } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { EmptyState, ErrorState, LoadingButton, PageTitle, ProductGridSkeleton } from '../components/ui';
import { ProductCard } from '../components/ProductCard';

export default function Shop() {
  const { t, pick } = useI18n();
  const [sp, setSp] = useSearchParams();
  const f = { q: sp.get('q') ?? '', category: sp.get('category') ?? '', sort: sp.get('sort') ?? 'newest', minPrice: sp.get('minPrice') ?? '', maxPrice: sp.get('maxPrice') ?? '', inStock: sp.get('inStock') ?? '' };
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/categories'), staleTime: 300_000 });
  const q = useInfiniteQuery({
    queryKey: ['products', f], initialPageParam: 1,
    queryFn: ({ pageParam }) => api.get<Paged<Product>>(`/products${qs({ ...f, page: pageParam as number, pageSize: 20 })}`),
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const total = q.data?.pages[0]?.total ?? 0;
  const filtersActive = f.category || f.minPrice || f.maxPrice || f.inStock || f.q;
  return (
    <div>
      <PageTitle>{f.q ? t('shop.results_for', { q: f.q }) : t('shop.title')}</PageTitle>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t('home.categories')}>
        <button className={`btn ${!f.category ? 'btn-primary' : 'btn-outline'} whitespace-nowrap`} onClick={() => set('category', '')}>{t('shop.all')}</button>
        {cats.data?.map((c) => <button key={c.id} className={`btn ${f.category === c.slug ? 'btn-primary' : 'btn-outline'} whitespace-nowrap`} onClick={() => set('category', c.slug)}>{pick(c, 'name')}</button>)}
      </div>
      <details className="card mb-4 p-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold"><SlidersHorizontal size={18} aria-hidden />{t('shop.filters')}</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div><label className="label" htmlFor="sort">{t('shop.sort')}</label>
            <select id="sort" className="input" value={f.sort} onChange={(e) => set('sort', e.target.value)}>{['newest', 'popular', 'price_asc', 'price_desc'].map((s) => <option key={s} value={s}>{t(`sort.${s}`)}</option>)}</select></div>
          <div><label className="label" htmlFor="min">{t('shop.min_price')}</label><input id="min" className="input" type="number" min="0" inputMode="numeric" value={f.minPrice} onChange={(e) => set('minPrice', e.target.value)} /></div>
          <div><label className="label" htmlFor="max">{t('shop.max_price')}</label><input id="max" className="input" type="number" min="0" inputMode="numeric" value={f.maxPrice} onChange={(e) => set('maxPrice', e.target.value)} /></div>
          <label className="flex min-h-[44px] items-center gap-2 self-end text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-brand-600" checked={f.inStock === 'true'} onChange={(e) => set('inStock', e.target.checked ? 'true' : '')} />{t('shop.in_stock_only')}</label>
        </div>
      </details>
      {q.isLoading && <ProductGridSkeleton />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && !items.length && (
        <EmptyState title={t('shop.empty_title')} text={t('shop.empty_text')} action={filtersActive ? <button className="btn btn-primary" onClick={() => setSp({})}>{t('shop.clear')}</button> : undefined} />
      )}
      {items.length > 0 && (
        <>
          <p className="mb-2 text-sm text-ink-soft">{t('shop.count', { n: total })}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          {q.hasNextPage && <div className="mt-5 text-center"><LoadingButton className="btn btn-outline" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{t('common.load_more')}</LoadingButton></div>}
        </>
      )}
    </div>
  );
}
