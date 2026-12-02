import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { type Order, ORDER_STATUSES } from '@felah/shared';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useMe } from '../lib/auth';
import { useToast } from '../lib/toast';
import { EmptyState, ErrorState, LoadingButton, PageTitle, Skeleton, StatusBadge, TextInput } from '../components/ui';

export function Orders() {
  const { t, money, date } = useI18n();
  const { user, loading } = useMe();
  const q = useQuery({ queryKey: ['orders'], queryFn: () => api.get<Order[]>('/orders'), enabled: !!user });
  if (loading) return <Skeleton className="h-32" />;
  if (!user) return <Navigate to="/login?next=/orders" replace />;
  const active = q.data?.filter((o) => !['delivered', 'cancelled', 'refunded'].includes(o.status)) ?? [];
  const past = q.data?.filter((o) => ['delivered', 'cancelled', 'refunded'].includes(o.status)) ?? [];
  const List = ({ title, list }: { title: string; list: Order[] }) => list.length ? (
    <section className="mb-5"><h2 className="mb-2 font-bold">{title}</h2><ul className="grid gap-2">{list.map((o) => (
      <li key={o.id}><Link to={`/orders/${o.id}`} className="card flex items-center justify-between gap-3 p-3 hover:bg-brand-50">
        <span><strong>{o.orderNumber}</strong><br /><span className="text-xs text-ink-soft">{date(o.createdAt)} · {t('orders.items', { n: o.itemCount ?? 0 })}</span></span>
        <span className="text-right"><StatusBadge status={o.status} /><br /><strong className="text-sm">{money(o.total)}</strong></span></Link></li>))}</ul></section>) : null;
  return (
    <div className="md:max-w-2xl">
      <PageTitle>{t('orders.title')}</PageTitle>
      {q.isLoading && <Skeleton className="h-32" />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title={t('orders.empty')} action={<Link to="/shop" className="btn btn-primary">{t('home.shop_now')}</Link>} />}
      <List title={t('orders.active')} list={active} /><List title={t('orders.past')} list={past} />
    </div>
  );
}

export function OrderDetail() {
  const { id = '' } = useParams();
  const { t, pick, money, date, err, lang } = useI18n();
  const { user, loading } = useMe(); const toast = useToast(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['order', id], queryFn: () => api.get<Order>(`/orders/${id}`), enabled: !!user, refetchInterval: 30_000 });
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  const [reference, setReference] = useState(''); const [file, setFile] = useState<File | null>(null); const [fieldErr, setFieldErr] = useState('');
  const refresh = () => { qc.invalidateQueries({ queryKey: ['order', id] }); qc.invalidateQueries({ queryKey: ['orders'] }); };
  const pay = useMutation({
    mutationFn: () => { const f = new FormData(); f.append('reference', reference); if (file) f.append('receipt', file); return api.upload<Order>(`/orders/${id}/payment`, f); },
    onSuccess: () => { setReference(''); setFile(null); setFieldErr(''); toast(t('pay.submitted')); refresh(); },
    onError: (e: any) => { setFieldErr(e?.details?.reference ? t(e.details.reference) : ''); toast(err(e), 'err'); },
  });
  const cancel = useMutation({ mutationFn: () => api.post(`/orders/${id}/cancel`), onSuccess: () => { toast(t('orders.cancelled_ok')); refresh(); }, onError: (e) => toast(err(e), 'err') });
  if (loading) return <Skeleton className="h-40" />;
  if (!user) return <Navigate to={`/login?next=/orders/${id}`} replace />;
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const o = q.data!;
  const info = o.paymentInfo;
  const lastRejected = o.status === 'awaiting_payment' && o.paymentStatus === 'rejected' ? o.payments?.filter((p) => p.status === 'rejected').at(-1) : null;
  const copy = (s: string) => navigator.clipboard?.writeText(s).then(() => toast(t('common.copied')));
  const idx = ORDER_STATUSES.indexOf(o.status);
  return (
    <div className="grid gap-4 md:max-w-2xl">
      <PageTitle right={<StatusBadge status={o.status} />}>{o.orderNumber}</PageTitle>
      {o.status === 'awaiting_payment' && info && (
        <section className="card border-l-4 border-accent p-4" aria-label={t('pay.title')}>
          <h2 className="font-bold">{t('pay.title')}</h2>
          {lastRejected && <p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">{t('pay.msg_rejected', { reason: lastRejected.rejectReason })}</p>}
          <p className="mt-1 text-sm text-ink-soft">{t('pay.deadline', { date: date(o.paymentDeadline) })}</p>
          {info.accountNumber ? (
            <dl className="mt-3 grid gap-1 rounded-xl bg-cream p-3 text-sm">
              <div className="flex justify-between gap-2"><dt>{t('pay.bank')}</dt><dd className="font-semibold">{info.bankName}</dd></div>
              <div className="flex justify-between gap-2"><dt>{t('pay.holder')}</dt><dd className="font-semibold">{info.accountHolder}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt>{t('pay.account')}</dt><dd className="flex items-center gap-1 font-semibold">{info.accountNumber}<button className="btn btn-ghost !min-h-[36px] !px-2" onClick={() => copy(info.accountNumber)} aria-label={t('common.copy')}><Copy size={16} /></button></dd></div>
              <div className="flex justify-between gap-2"><dt>{t('pay.amount')}</dt><dd className="text-base font-bold text-brand-700">{money(o.total)}</dd></div>
              {info.extraPaymentDetails && <p className="whitespace-pre-line text-ink-soft">{info.extraPaymentDetails}</p>}
            </dl>
          ) : <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">{t('pay.not_configured')}</p>}
          <p className="mt-3 whitespace-pre-line text-sm">{lang === 'am' ? info.instructionsAm || info.instructionsEn : info.instructionsEn || info.instructionsAm}</p>
          <p className="mt-2 text-sm font-semibold">{t('pay.exact')}</p>
          <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); pay.mutate(); }}>
            <TextInput label={t('pay.reference')} hint={t('pay.reference_hint')} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={64} required error={fieldErr} />
            <div><label className="label" htmlFor="receipt">{t('pay.receipt')}</label><input id="receipt" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /><p className="mt-1 text-xs text-ink-soft">{t('pay.receipt_hint')}</p></div>
            <LoadingButton className="btn btn-primary" loading={pay.isPending} disabled={reference.trim().length < 4}>{t('pay.submit')}</LoadingButton>
          </form>
          <LoadingButton className="btn btn-ghost mt-2 text-red-700" loading={cancel.isPending} onClick={() => confirm(t('orders.confirm_cancel')) && cancel.mutate()}>{t('orders.cancel')}</LoadingButton>
        </section>
      )}
      {o.status === 'payment_under_review' && <p className="rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-900" role="status">{t('pay.msg_under_review')}</p>}
      {o.cancelReason && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{t('orders.cancel_reason')}: {t(`reason.${o.cancelReason}`) !== `reason.${o.cancelReason}` ? t(`reason.${o.cancelReason}`) : o.cancelReason}</p>}
      <section className="card p-4"><h2 className="mb-2 font-bold">{t('orders.items_title')}</h2>
        <ul className="divide-y divide-cream-200">{o.items?.map((i) => <li key={i.id} className="flex justify-between gap-3 py-2 text-sm"><span>{pick(i, 'name')} × {i.quantity} <span className="text-ink-soft">({money(i.unitPrice)} / {t(`unit.${i.unit}`)})</span></span><strong>{money(i.lineTotal)}</strong></li>)}</ul>
        <dl className="mt-3 grid gap-1 border-t border-cream-200 pt-3 text-sm">
          <div className="flex justify-between"><dt>{t('cart.subtotal')}</dt><dd>{money(o.subtotal)}</dd></div>
          {o.discount > 0 && <div className="flex justify-between text-brand-700"><dt>{t('cart.discount')}</dt><dd>−{money(o.discount)}</dd></div>}
          <div className="flex justify-between"><dt>{t('cart.delivery_fee')}</dt><dd>{o.deliveryFee === 0 ? t('cart.free') : money(o.deliveryFee)}</dd></div>
          <div className="flex justify-between text-lg font-bold"><dt>{t('cart.total')}</dt><dd>{money(o.total)}</dd></div></dl></section>
      <section className="card p-4 text-sm"><h2 className="mb-1 font-bold">{t('orders.delivery_to')}</h2>
        <p>{o.address.recipientName} · {o.address.recipientPhone}<br />{o.address.city}{o.address.subArea && `, ${o.address.subArea}`}<br />{[o.address.street, o.address.landmark].filter(Boolean).join(' · ')}{o.address.instructions && <><br /><em>{o.address.instructions}</em></>}</p></section>
      <section className="card p-4"><h2 className="mb-2 font-bold">{t('orders.timeline')}</h2>
        <ol className="grid gap-2 border-l-2 border-brand-200 pl-4">{o.history.map((h, i) => <li key={i} className="text-sm"><StatusBadge status={h.status} /> <span className="text-xs text-ink-soft">{date(h.at)}</span></li>)}</ol>
        {idx >= 0 && settings.data?.supportPhone && <a className="btn btn-outline mt-3" href={`tel:${settings.data.supportPhone}`}>{t('support.call')}</a>}</section>
      <Link to="/orders" className="text-sm font-semibold text-brand-700 underline">← {t('orders.title')}</Link>
    </div>
  );
}
