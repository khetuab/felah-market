import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORDER_STATUSES, PAYMENT_STATUSES, canTransition, type Order, type Paged } from '@felah/shared';
import { api, qs } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useMe } from '../lib/auth';
import { useToast } from '../lib/toast';
import { formatPhone } from '../lib/format';
import { ErrorState, LoadingButton, PageTitle, Skeleton, StatusBadge, TextInput } from '../components/ui';
import { Pager, Table, Td, Th } from './common';

export function AdminOrders() {
  const { t, money, date } = useI18n();
  const [f, setF] = useState({ status: '', paymentStatus: '', from: '', to: '', q: '' }); const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['admin', 'orders', f, page], queryFn: () => api.get<Paged<Order>>(`/admin/orders${qs({ ...f, page, pageSize: 20 })}`), placeholderData: (p) => p, refetchInterval: 45_000 });
  const set = (k: string, v: string) => { setF({ ...f, [k]: v }); setPage(1); };
  return (
    <div>
      <PageTitle>{t('admin.orders')}</PageTitle>
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
        <input className="input col-span-2 md:col-span-1" type="search" placeholder={t('admin.search_orders')} aria-label={t('admin.search_orders')} value={f.q} onChange={(e) => set('q', e.target.value)} />
        <select className="input" aria-label={t('orders.status')} value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">{t('orders.status')}</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}</select>
        <select className="input" aria-label={t('admin.payment_status')} value={f.paymentStatus} onChange={(e) => set('paymentStatus', e.target.value)}><option value="">{t('admin.payment_status')}</option>{PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{t(`pay.${s}`)}</option>)}</select>
        <input className="input" type="date" aria-label={t('admin.from')} value={f.from} onChange={(e) => set('from', e.target.value)} /><input className="input" type="date" aria-label={t('admin.to')} value={f.to} onChange={(e) => set('to', e.target.value)} />
      </div>
      {q.isLoading && <Skeleton className="h-48" />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && <>
        <Table><thead><tr><Th>{t('orders.number')}</Th><Th>{t('admin.customer')}</Th><Th>{t('orders.status')}</Th><Th>{t('admin.payment_status')}</Th><Th>{t('cart.total')}</Th><Th>{t('orders.date')}</Th></tr></thead>
          <tbody>{q.data.items.map((o) => <tr key={o.id}><Td><Link className="font-semibold text-brand-700 underline" to={`/admin/orders/${o.id}`}>{o.orderNumber}</Link></Td><Td>{formatPhone(o.customer?.phone ?? '')}</Td><Td><StatusBadge status={o.status} /></Td><Td><StatusBadge kind="payment" status={String(o.paymentStatus)} /></Td><Td>{money(o.total)}</Td><Td>{date(o.createdAt)}</Td></tr>)}</tbody></Table>
        {q.data.items.length === 0 && <p className="mt-3 text-center text-sm text-ink-soft">{t('orders.empty')}</p>}
        <Pager data={q.data} page={page} setPage={setPage} /></>}
    </div>
  );
}

export function AdminOrderDetail() {
  const { id = '' } = useParams();
  const { t, pick, money, date, err } = useI18n(); const { user } = useMe(); const toast = useToast(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'order', id], queryFn: () => api.get<Order>(`/admin/orders/${id}`) });
  const [verified, setVerified] = useState(false); const [text, setText] = useState(''); const [courier, setCourier] = useState({ courierName: '', courierPhone: '' });
  const couriers = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<Record<string, any>>('/admin/settings'), enabled: user?.role === 'admin' });
  const done = (msg = t('common.saved')) => { qc.invalidateQueries({ queryKey: ['admin'] }); toast(msg); setText(''); setVerified(false); };
  const run = useMutation({ mutationFn: ({ path, body }: { path: string; body: unknown }) => api.post<Order>(path, body), onSuccess: () => done(), onError: (e) => toast(err(e), 'err') });
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const o = q.data;
  if (!o) return <Skeleton className="h-64" />;
  const review = o.payments?.find((p) => p.status === 'under_review');
  const next = (['preparing', 'ready_for_dispatch', 'out_for_delivery', 'delivered'] as const).filter((s) => o.paymentStatus === 'confirmed' && canTransition(o.status, s));
  const needText = text.trim().length >= 3;
  return (
    <div className="grid gap-4 lg:max-w-4xl">
      <PageTitle right={<StatusBadge status={o.status} />}>{o.orderNumber}</PageTitle>
      <section className="card grid gap-1 p-4 text-sm md:grid-cols-2">
        <p><strong>{t('admin.customer')}:</strong> {o.customer?.name} {formatPhone(o.customer?.phone ?? '')} <a className="ml-1 font-semibold text-brand-700 underline" href={`tel:${o.customer?.phone}`}>{t('support.call')}</a></p>
        <p><strong>{t('orders.date')}:</strong> {date(o.createdAt)}</p>
        <p className="md:col-span-2"><strong>{t('orders.delivery_to')}:</strong> {o.address.recipientName}, {formatPhone(o.address.recipientPhone)} — {o.address.city}{o.address.subArea && `, ${o.address.subArea}`} — {[o.address.street, o.address.landmark, o.address.instructions].filter(Boolean).join(' · ')}{o.address.lat != null && <> · <a className="underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${o.address.lat},${o.address.lng}`}>GPS</a></>}</p>
        {o.note && <p className="md:col-span-2"><strong>{t('checkout.note')}:</strong> {o.note}</p>}
      </section>
      <section className="card p-4"><h2 className="mb-2 font-bold">{t('orders.items_title')}</h2>
        <ul className="divide-y divide-cream-200 text-sm">{o.items?.map((i) => <li key={i.id} className="flex justify-between py-1.5"><span>{pick(i, 'name')} × {i.quantity} <span className="text-ink-soft">({i.sku})</span></span><strong>{money(i.lineTotal)}</strong></li>)}</ul>
        <p className="mt-2 text-right text-sm">{t('cart.delivery_fee')}: {money(o.deliveryFee)} · <strong className="text-base">{t('cart.total')}: {money(o.total)}</strong></p></section>
      <section className="card p-4" aria-label={t('admin.payments')}><h2 className="mb-2 font-bold">{t('admin.payments')}</h2>
        {!o.payments?.length && <p className="text-sm text-ink-soft">{t('admin.no_payments')}</p>}
        <ul className="grid gap-2">{o.payments?.map((p) => (
          <li key={p.id} className="rounded-xl border border-cream-200 p-3 text-sm">
            <p className="flex flex-wrap items-center gap-2"><StatusBadge kind="payment" status={String(p.status)} /> <strong>{money(p.amount)}</strong> · {t('pay.reference')}: <code className="rounded bg-cream-100 px-1">{p.reference}</code> · #{p.attempt}</p>
            <p className="text-xs text-ink-soft">{date(p.submittedAt)}{p.rejectReason && ` · ${p.rejectReason}`}{p.refundNote && ` · ${p.refundNote}`}</p>
            {p.hasReceipt && <a className="mt-1 inline-block font-semibold text-brand-700 underline" target="_blank" rel="noreferrer" href={`/api/v1/admin/payments/${p.id}/receipt`}>{t('admin.view_receipt')}</a>}
          </li>))}</ul>
        {review && (
          <div className="mt-3 grid gap-3 rounded-xl bg-accent-light p-3">
            <p className="text-sm font-semibold text-accent-dark">{t('admin.verify_warning', { amount: money(review.amount) })}</p>
            <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={verified} onChange={(e) => setVerified(e.target.checked)} />{t('admin.verified_check', { amount: money(review.amount), ref: review.reference })}</label>
            <TextInput label={t('admin.reason_or_message')} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />
            <div className="flex flex-wrap gap-2">
              <LoadingButton className="btn btn-primary" disabled={!verified} loading={run.isPending} onClick={() => run.mutate({ path: `/admin/payments/${review.id}/approve`, body: { verified: true } })}>{t('admin.approve')}</LoadingButton>
              <LoadingButton className="btn btn-danger" disabled={!needText} loading={run.isPending} onClick={() => run.mutate({ path: `/admin/payments/${review.id}/reject`, body: { reason: text } })}>{t('admin.reject')}</LoadingButton>
              <LoadingButton className="btn btn-outline" disabled={!needText} loading={run.isPending} onClick={() => run.mutate({ path: `/admin/payments/${review.id}/clarify`, body: { message: text } })}>{t('admin.clarify')}</LoadingButton>
            </div>
          </div>)}
      </section>
      <section className="card grid gap-3 p-4"><h2 className="font-bold">{t('admin.fulfilment')}</h2>
        {o.paymentStatus !== 'confirmed' && !['cancelled', 'refunded'].includes(o.status) && <p className="text-sm text-ink-soft">{t('admin.fulfil_after_payment')}</p>}
        <div className="flex flex-wrap gap-2">{next.map((s) => <LoadingButton key={s} className="btn btn-primary" loading={run.isPending} onClick={() => run.mutate({ path: `/admin/orders/${id}/status`, body: { status: s } })}>{t(`status.${s}`)}</LoadingButton>)}</div>
        {!['cancelled', 'refunded', 'delivered'].includes(o.status) && (
          <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <TextInput label={t('admin.courier_name')} list="couriers" value={courier.courierName} onChange={(e) => { const c = (couriers.data?.couriers ?? []).find((x: any) => x.name === e.target.value); setCourier({ courierName: e.target.value, courierPhone: c?.phone ?? courier.courierPhone }); }} />
            <datalist id="couriers">{(couriers.data?.couriers ?? []).map((c: any) => <option key={c.name} value={c.name} />)}</datalist>
            <TextInput label={t('admin.courier_phone')} type="tel" value={courier.courierPhone} onChange={(e) => setCourier({ ...courier, courierPhone: e.target.value })} />
            <LoadingButton className="btn btn-outline self-end" loading={run.isPending} onClick={() => run.mutate({ path: `/admin/orders/${id}/assign`, body: courier })}>{t('admin.assign')}</LoadingButton>
          </div>)}
        {o.delivery && <p className="text-sm">{t('admin.courier')}: <strong>{o.delivery.courierName}</strong> {formatPhone(o.delivery.courierPhone)}</p>}
        {!['cancelled', 'refunded', 'delivered'].includes(o.status) && <div className="flex flex-wrap items-end gap-2"><div className="min-w-[200px] flex-1"><TextInput label={t('admin.cancel_reason')} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} /></div><LoadingButton className="btn btn-danger" disabled={!needText} loading={run.isPending} onClick={() => confirm(t('admin.confirm_cancel')) && run.mutate({ path: `/admin/orders/${id}/cancel`, body: { reason: text } })}>{t('orders.cancel')}</LoadingButton></div>}
        {user?.role === 'admin' && o.paymentStatus === 'confirmed' && ['cancelled', 'delivered', 'payment_confirmed', 'preparing', 'ready_for_dispatch'].includes(o.status) && (
          <div className="rounded-xl bg-cream p-3"><p className="mb-2 text-sm text-ink-soft">{t('admin.refund_help')}</p><div className="flex flex-wrap items-end gap-2"><div className="min-w-[200px] flex-1"><TextInput label={t('admin.refund_note')} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} /></div><LoadingButton className="btn btn-outline" disabled={!needText} loading={run.isPending} onClick={() => confirm(t('admin.confirm_refund')) && run.mutate({ path: `/admin/orders/${id}/refund`, body: { note: text } })}>{t('admin.refund')}</LoadingButton></div></div>)}
      </section>
      <section className="card p-4"><h2 className="mb-2 font-bold">{t('orders.timeline')}</h2>
        <ol className="grid gap-2 text-sm">{o.history.map((h, i) => <li key={i}><StatusBadge status={h.status} /> <span className="text-xs text-ink-soft">{date(h.at)} · {h.actorRole}{h.note ? ` · ${h.note}` : ''}</span></li>)}</ol></section>
    </div>
  );
}
