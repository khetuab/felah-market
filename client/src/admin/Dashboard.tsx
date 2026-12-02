import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { ErrorState, PageTitle, Skeleton, StatusBadge } from '../components/ui';
import { Stat, Table, Td, Th } from './common';

function Bars({ rows, label }: { rows: { key: string; value: number }[]; label: string }) {
  const { money } = useI18n();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div role="img" aria-label={label} className="flex h-32 items-end gap-1">
      {rows.map((r) => <div key={r.key} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${r.key}: ${money(r.value)}`}><div className="w-full rounded-t bg-brand-500" style={{ height: `${(r.value / max) * 100}%`, minHeight: r.value ? 2 : 0 }} /><span className="text-[9px] text-ink-soft">{r.key.slice(-2)}</span></div>)}
    </div>
  );
}

export default function Dashboard() {
  const { t, money, pick, date } = useI18n();
  const q = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api.get<any>('/admin/stats'), refetchInterval: 60_000 });
  const notes = useQuery({ queryKey: ['admin', 'notes'], queryFn: () => api.get<any[]>('/admin/notifications') });
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data; const T = s.totals;
  return (
    <div className="grid gap-5">
      <PageTitle>{t('admin.dashboard')}</PageTitle>
      <section aria-label={t('admin.orders')} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('stats.orders')} value={T.orders} /><Stat label={t('stats.awaiting_payment')} value={T.awaitingPayment} />
        <Stat label={t('stats.under_review')} value={T.paymentsUnderReview} tone={T.paymentsUnderReview ? 'ring-2 ring-accent' : ''} /><Stat label={t('stats.confirmed')} value={T.confirmedPayments} />
        <Stat label={t('stats.awaiting_delivery')} value={T.awaitingDelivery} /><Stat label={t('stats.delivered')} value={T.delivered} />
        <Stat label={t('stats.delivery_fees')} value={money(T.deliveryFeesCollected)} /><Stat label={t('stats.order_value')} value={money(T.orderValueAll)} />
      </section>
      <section aria-label={t('stats.revenue')} className="card p-4">
        <h2 className="font-bold">{t('stats.revenue')}</h2><p className="mb-2 text-xs text-ink-soft">{t('stats.revenue_note')}</p>
        <div className="grid grid-cols-3 gap-3"><Stat label={t('stats.confirmed_revenue')} value={money(T.confirmedRevenue)} /><Stat label={t('stats.refunds')} value={money(T.refunds)} /><Stat label={t('stats.net_revenue')} value={money(T.netRevenue)} tone="bg-brand-50" /></div>
      </section>
      <div className="grid gap-5 md:grid-cols-2">
        <section className="card p-4"><h2 className="mb-2 font-bold">{t('stats.daily')}</h2><Bars label={t('stats.daily')} rows={s.daily.map((d: any) => ({ key: d.date, value: d.confirmed }))} /></section>
        <section className="card p-4"><h2 className="mb-2 font-bold">{t('stats.monthly')}</h2><Bars label={t('stats.monthly')} rows={s.monthly.map((d: any) => ({ key: d.month, value: d.confirmed }))} /></section>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <section className="card p-4"><h2 className="mb-2 font-bold">{t('stats.best_sellers')}</h2>
          {s.bestSellers.length === 0 ? <p className="text-sm text-ink-soft">{t('stats.none_yet')}</p> : <ol className="grid gap-1 text-sm">{s.bestSellers.map((b: any) => <li key={b.productId} className="flex justify-between"><span>{pick(b, 'name')}</span><strong>×{b.quantity}</strong></li>)}</ol>}</section>
        <section className="card p-4"><h2 className="mb-2 font-bold">{t('stats.stock_alerts')}</h2>
          {s.stockAlerts.length === 0 ? <p className="text-sm text-ink-soft">{t('stats.none')}</p> : <ul className="grid gap-1 text-sm">{s.stockAlerts.map((p: any) => <li key={p.id} className="flex justify-between"><span>{pick(p, 'name')} <span className="text-ink-soft">({p.sku})</span></span><strong className={p.stock === 0 ? 'text-red-700' : 'text-accent-dark'}>{p.stock}</strong></li>)}</ul>}</section>
      </div>
      <section><h2 className="mb-2 font-bold">{t('stats.recent')}</h2>
        <Table><thead><tr><Th>{t('orders.number')}</Th><Th>{t('orders.status')}</Th><Th>{t('cart.total')}</Th><Th>{t('orders.date')}</Th></tr></thead>
          <tbody>{s.recentOrders.map((o: any) => <tr key={o.id}><Td><Link className="font-semibold text-brand-700 underline" to={`/admin/orders/${o.id}`}>{o.orderNumber}</Link></Td><Td><StatusBadge status={o.status} /></Td><Td>{money(o.total)}</Td><Td>{date(o.createdAt)}</Td></tr>)}</tbody></Table></section>
      {!!notes.data?.length && <section className="card p-4"><h2 className="mb-2 font-bold">{t('nav.notifications')}</h2><ul className="grid gap-1 text-sm">{notes.data.slice(0, 8).map((n) => <li key={n.id}>{t(`notif.${n.type}`, n.params ?? {})} <span className="text-xs text-ink-soft">{date(n.createdAt)}</span></li>)}</ul></section>}
    </div>
  );
}
