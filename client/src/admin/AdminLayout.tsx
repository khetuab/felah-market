import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { BarChart3, ClipboardList, FileClock, FolderTree, LogOut, Megaphone, Package, Settings, Truck, Users, Store } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuthActions, useMe } from '../lib/auth';
import { LanguageSwitch } from '../components/Layout';
import { LogoMark } from '../components/Logo';
import { Skeleton } from '../components/ui';

export default function AdminLayout() {
  const { t } = useI18n();
  const { user, loading } = useMe(); const { logout } = useAuthActions();
  if (loading) return <div className="p-6"><Skeleton className="h-40" /></div>;
  if (!user) return <Navigate to="/login?next=/admin" replace />;
  if (user.role === 'customer') return <Navigate to="/" replace />;
  const isAdmin = user.role === 'admin';
  const links = [
    { to: '/admin', icon: BarChart3, label: t('admin.dashboard'), end: true }, { to: '/admin/orders', icon: ClipboardList, label: t('admin.orders') },
    { to: '/admin/products', icon: Package, label: t('admin.products') }, { to: '/admin/customers', icon: Users, label: t('admin.customers') },
    ...(isAdmin ? [
      { to: '/admin/categories', icon: FolderTree, label: t('admin.categories') }, { to: '/admin/delivery', icon: Truck, label: t('admin.delivery') },
      { to: '/admin/promotions', icon: Megaphone, label: t('admin.promotions') }, { to: '/admin/settings', icon: Settings, label: t('admin.settings') },
      { to: '/admin/audit', icon: FileClock, label: t('admin.audit') },
    ] : []),
  ];
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-cream-200 bg-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-2 p-3"><span className="flex items-center gap-2 font-bold text-brand-700"><LogoMark size={32} />{t('admin.title')}</span><LanguageSwitch className="!min-h-[36px]" /></div>
        <nav aria-label={t('admin.title')} className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible">
          {links.map(({ to, icon: Icon, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-semibold ${isActive ? 'bg-brand-600 text-white' : 'text-ink hover:bg-brand-50'}`}><Icon size={18} aria-hidden />{label}</NavLink>
          ))}
          <NavLink to="/" className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-ink hover:bg-brand-50"><Store size={18} aria-hidden />{t('admin.view_store')}</NavLink>
          <button className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={() => logout.mutate()}><LogOut size={18} aria-hidden />{t('auth.logout')}</button>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-3 md:p-6"><Outlet /></main>
    </div>
  );
}
