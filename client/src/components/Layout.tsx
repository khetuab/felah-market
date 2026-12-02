import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, Globe, Home, LayoutGrid, Search, ShoppingCart, User, ClipboardList, WifiOff } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { useMe } from '../lib/auth';
import { LogoMark } from './Logo';

export function LanguageSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <button className={`btn btn-outline !min-h-[40px] !px-3 ${className}`} onClick={() => setLang(lang === 'am' ? 'en' : 'am')} aria-label={t('lang.switch')} lang={lang === 'am' ? 'en' : 'am'}>
      <Globe size={16} aria-hidden />{lang === 'am' ? 'English' : 'አማርኛ'}
    </button>
  );
}

export function BottomNav() {
  const { t } = useI18n();
  const { count } = useCart();
  const items = [
    { to: '/', icon: Home, label: t('nav.home'), end: true },
    { to: '/shop', icon: LayoutGrid, label: t('nav.shop') },
    { to: '/cart', icon: ShoppingCart, label: t('nav.cart'), badge: count },
    { to: '/orders', icon: ClipboardList, label: t('nav.orders') },
    { to: '/account', icon: User, label: t('nav.account') },
  ];
  return (
    <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-40 border-t border-cream-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-5">
        {items.map(({ to, icon: Icon, label, end, badge }) => (
          <li key={to}>
            <NavLink to={to} end={end} className={({ isActive }) => `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-brand-700' : 'text-ink-soft'}`}>
              <Icon size={22} aria-hidden />{label}
              {!!badge && <span className="absolute right-1/4 top-1 min-w-[18px] rounded-full bg-accent px-1 text-center text-[10px] font-bold text-ink">{badge}</span>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Header() {
  const { t, lang, pick } = useI18n();
  const { count } = useCart();
  const { user } = useMe();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  const unread = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<any[]>('/notifications'), enabled: !!user, refetchInterval: 60_000 });
  const n = unread.data?.filter((x) => !x.read).length ?? 0;
  const submit = (e: FormEvent) => { e.preventDefault(); nav(`/shop?q=${encodeURIComponent(q.trim())}`); };
  return (
    <header className="sticky top-0 z-30 border-b border-cream-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-2">
        <Link to="/" className="flex items-center gap-2" aria-label={t('app.name')}>
          <LogoMark /><span className="hidden leading-tight sm:block"><span className="block text-base font-bold text-brand-700">{pick(settings.data ?? { storeNameEn: 'Felah Market', storeNameAm: 'ፈላህ ማርኬት' }, 'storeName')}</span><span className="block text-[11px] text-ink-soft">{t('app.location')}</span></span>
        </Link>
        <form onSubmit={submit} role="search" className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden />
          <input className="input !pl-10" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')} />
        </form>
        <LanguageSwitch className="hidden sm:inline-flex" />
        {user && <Link to="/notifications" className="btn btn-ghost relative !px-2" aria-label={t('nav.notifications')}><Bell size={22} />{n > 0 && <span className="absolute right-0 top-1 rounded-full bg-accent px-1 text-[10px] font-bold text-ink">{n}</span>}</Link>}
        <Link to="/cart" className="btn btn-ghost relative hidden !px-2 md:inline-flex" aria-label={t('nav.cart')}><ShoppingCart size={22} />{count > 0 && <span className="absolute right-0 top-1 rounded-full bg-accent px-1 text-[10px] font-bold text-ink">{count}</span>}</Link>
        <Link to={user ? '/account' : '/login'} className="btn btn-ghost hidden !px-2 md:inline-flex" aria-label={t('nav.account')}><User size={22} /></Link>
      </div>
      <nav aria-label={t('nav.main')} className="mx-auto hidden max-w-6xl gap-1 px-3 pb-2 md:flex">
        {[['/', t('nav.home')], ['/shop', t('nav.shop')], ['/orders', t('nav.orders')], ['/info/delivery', t('nav.delivery')]].map(([to, label]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-semibold ${isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-soft hover:bg-cream-100'}`}>{label}</NavLink>
        ))}
      </nav>
      <div className="sm:hidden border-t border-cream-200 px-3 py-1 text-right"><LanguageSwitch className="!min-h-[36px]" /></div>
      <span className="sr-only">{lang}</span>
    </header>
  );
}

function Banners() {
  const { t, pick } = useI18n();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const on = () => setOnline(true), off = () => setOnline(false); window.addEventListener('online', on); window.addEventListener('offline', off); return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); }; }, []);
  const s = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  return (
    <>
      {!online && <div role="alert" className="flex items-center justify-center gap-2 bg-ink px-3 py-2 text-sm font-semibold text-white"><WifiOff size={16} aria-hidden />{t('offline.banner')}</div>}
      {s.data?.maintenanceMode && <div role="alert" className="bg-accent px-3 py-2 text-center text-sm font-semibold text-ink">{s.data.maintenanceMessage || t('maintenance.default')}</div>}
      {s.data?.serviceInterruption && <div className="bg-accent-light px-3 py-2 text-center text-sm font-semibold text-accent-dark">{s.data.serviceInterruption}</div>}
      <span className="hidden">{pick({}, 'x')}</span>
    </>
  );
}

function Footer() {
  const { t } = useI18n();
  const s = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  return (
    <footer className="mt-10 border-t border-cream-200 bg-white px-4 py-6 pb-24 text-sm text-ink-soft md:pb-6">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <p>{t('footer.rights', { year: new Date().getFullYear() })}</p>
        <nav aria-label={t('footer.links')} className="flex flex-wrap gap-x-4 gap-y-2">
          {['terms', 'privacy', 'cancellation', 'refund', 'delivery'].map((d) => <Link key={d} className="font-semibold text-brand-700 underline" to={`/info/${d}`}>{t(`info.${d}`)}</Link>)}
          {s.data?.supportPhone && <a className="font-semibold text-brand-700 underline" href={`tel:${s.data.supportPhone}`}>{t('support.call')}: {s.data.supportPhone}</a>}
        </nav>
      </div>
    </footer>
  );
}

export function CustomerLayout() {
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
      <Header /><Banners />
      <main id="main" className="mx-auto max-w-6xl px-3 py-4 pb-24 md:pb-6"><Outlet /></main>
      <Footer /><BottomNav />
    </div>
  );
}
