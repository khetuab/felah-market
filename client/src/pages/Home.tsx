import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Truck } from 'lucide-react';
import type { Category, Product, Promotion } from '@felah/shared';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { ErrorState, ProductGridSkeleton, Skeleton } from '../components/ui';
import { ProductCard } from '../components/ProductCard';

interface HomeData { categories: Category[]; featured: Product[]; popular: Product[]; newArrivals: Product[]; offers: Product[]; promotions: Promotion[] }

function Section({ title, to, items }: { title: string; to?: string; items: Product[] }) {
  const { t } = useI18n();
  if (!items.length) return null;
  return (
    <section className="mt-6" aria-label={title}>
      <div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2>{to && <Link to={to} className="text-sm font-semibold text-brand-700 underline">{t('common.see_all')}</Link>}</div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{items.slice(0, 8).map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  );
}
function RecentlyViewed() {
  const { t } = useI18n();
  const ids: string[] = (() => { try { return JSON.parse(localStorage.getItem('fm_recent') ?? '[]'); } catch { return []; } })();
  const q = useQuery({ queryKey: ['recent', ids.join()], enabled: ids.length > 0, queryFn: async () => (await Promise.all(ids.slice(0, 4).map((id) => api.get<Product>(`/products/${id}`).catch(() => null)))).filter(Boolean) as Product[] });
  return q.data?.length ? <Section title={t('home.recent')} items={q.data} /> : null;
}

export default function Home() {
  const { t, pick, lang } = useI18n();
  const q = useQuery({ queryKey: ['home'], queryFn: () => api.get<HomeData>('/home') });
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  return (
    <div>
      <section className="rounded-2xl bg-brand-700 p-5 text-white">
        <p className="flex items-center gap-1 text-sm font-semibold text-brand-100"><MapPin size={16} aria-hidden />{t('app.location')}</p>
        <h1 className="mt-1 text-2xl font-bold md:text-3xl">{t('home.hero_title')}</h1>
        <p className="mt-1 max-w-xl text-brand-100">{t('home.hero_text')}</p>
        <Link to="/shop" className="btn btn-accent mt-4">{t('home.shop_now')}</Link>
      </section>
      <section className="mt-3 flex items-start gap-3 rounded-2xl bg-accent-light p-3 text-sm text-accent-dark" aria-label={t('home.delivery_info')}>
        <Truck size={20} className="mt-0.5 shrink-0" aria-hidden />
        <p><strong>{t('home.delivery_info')}</strong> {t('home.delivery_text')} {(settings.data?.minOrderAmount ?? 0) > 0 && t('home.min_order', { amount: new Intl.NumberFormat('en-US').format(settings.data?.minOrderAmount ?? 0) })} {settings.data?.businessHours && `• ${settings.data.businessHours}`}</p>
      </section>
      {q.isLoading && <div className="mt-6"><Skeleton className="mb-4 h-24 w-full" /><ProductGridSkeleton /></div>}
      {q.isError && <div className="mt-6"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>}
      {q.data && (
        <>
          {q.data.promotions.length > 0 && (
            <section className="mt-6 flex snap-x gap-3 overflow-x-auto pb-1" aria-label={t('home.promotions')}>
              {q.data.promotions.map((p) => (
                <Link key={p.id} to={p.link || '/shop'} className="card min-w-[260px] flex-1 snap-start border-l-4 border-accent p-4">
                  <p className="font-bold">{pick(p, 'title')}</p><p className="text-sm text-ink-soft">{pick(p, 'body')}</p>
                </Link>
              ))}
            </section>
          )}
          <section className="mt-6" aria-label={t('home.categories')}>
            <h2 className="mb-2 text-lg font-bold">{t('home.categories')}</h2>
            <ul className="flex gap-2 overflow-x-auto pb-2 md:flex-wrap">
              {q.data.categories.map((c) => <li key={c.id}><Link to={`/shop?category=${c.slug}`} className="card flex min-h-[44px] items-center whitespace-nowrap px-4 py-2 text-sm font-semibold hover:bg-brand-50" lang={lang}>{pick(c, 'name')}</Link></li>)}
            </ul>
          </section>
          <Section title={t('home.featured')} items={q.data.featured} />
          <Section title={t('home.offers')} to="/shop?sort=price_asc" items={q.data.offers} />
          <Section title={t('home.popular')} to="/shop?sort=popular" items={q.data.popular} />
          <Section title={t('home.new')} to="/shop?sort=newest" items={q.data.newArrivals} />
          <RecentlyViewed />
        </>
      )}
    </div>
  );
}
