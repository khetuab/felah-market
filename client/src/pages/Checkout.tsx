import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import type { Address, Order } from '@felah/shared';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { useMe } from '../lib/auth';
import { useToast } from '../lib/toast';
import { AddressForm, useZones } from '../components/AddressForm';
import { EmptyState, ErrorState, LoadingButton, PageTitle, Skeleton, TextArea } from '../components/ui';
import { Totals, useQuote } from './Cart';

export default function Checkout() {
  const { t, pick, err } = useI18n();
  const { user, loading } = useMe();
  const cart = useCart(); const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: () => api.get<Address[]>('/addresses'), enabled: !!user });
  const zones = useZones();
  const [sel, setSel] = useState<string>('');
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState('');
  const idem = useRef(crypto.randomUUID()); // one key per checkout attempt: retries never create a second order
  const addr = addresses.data?.find((a) => a.id === (sel || addresses.data?.find((x) => x.isDefault)?.id || addresses.data?.[0]?.id));
  const zone = zones.data?.find((z) => z.id === addr?.zoneId);
  const quote = useQuote(cart.items, addr?.zoneId);
  const place = useMutation({
    mutationFn: () => api.post<Order>('/checkout', { items: cart.items, addressId: addr!.id, note }, { 'Idempotency-Key': idem.current }),
    onSuccess: (o) => { cart.clear(); qc.invalidateQueries({ queryKey: ['orders'] }); nav(`/orders/${o.id}`, { replace: true }); },
    onError: (e) => { toast(err(e), 'err'); if (e instanceof ApiError && e.status !== 0) idem.current = crypto.randomUUID(); },
  });
  if (loading) return <Skeleton className="h-40" />;
  if (!user) return <Navigate to="/login?next=/checkout" replace />;
  if (!cart.items.length) return <EmptyState title={t('cart.empty_title')} action={<Link to="/shop" className="btn btn-primary">{t('home.shop_now')}</Link>} />;
  const q = quote.data;
  const zoneBlocked = addr && zones.data && !zone;
  const canPlace = !!addr && !!q && q.deliveryFee !== null && !q.belowMinimum && q.issues.length === 0 && !zoneBlocked && !place.isPending && !quote.isError;
  return (
    <div>
      <PageTitle>{t('checkout.title')}</PageTitle>
      <div className="grid gap-4 md:grid-cols-[1fr_340px]">
        <div className="grid gap-4">
          <section className="card p-4" aria-label={t('checkout.address')}>
            <h2 className="mb-3 font-bold">1. {t('checkout.address')}</h2>
            {addresses.isLoading && <Skeleton className="h-24" />}
            {addresses.isError && <ErrorState error={addresses.error} onRetry={() => addresses.refetch()} />}
            {!adding && addresses.data && (
              <>
                <ul className="grid gap-2">
                  {addresses.data.map((a) => {
                    const z = zones.data?.find((x) => x.id === a.zoneId);
                    return (
                      <li key={a.id}>
                        <label className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 ${addr?.id === a.id ? 'border-brand-600 bg-brand-50' : 'border-cream-200'}`}>
                          <input type="radio" name="address" className="mt-1 h-5 w-5 accent-brand-600" checked={addr?.id === a.id} onChange={() => setSel(a.id)} />
                          <span className="text-sm"><strong>{a.recipientName}</strong> · {a.recipientPhone}<br />{z ? pick(z, 'name') : t('checkout.zone_unavailable')}{a.subArea && `, ${a.subArea}`}<br />{[a.street, a.landmark].filter(Boolean).join(' · ')}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <button className="btn btn-outline mt-3" onClick={() => setAdding(true)}><Plus size={16} aria-hidden />{t('address.add')}</button>
              </>
            )}
            {(adding || (addresses.data && addresses.data.length === 0)) && <div className="mt-3"><AddressForm onDone={(a) => { setSel(a.id); setAdding(false); }} onCancel={addresses.data?.length ? () => setAdding(false) : undefined} /></div>}
            {zoneBlocked && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">{t('checkout.zone_unavailable_long')}</p>}
          </section>
          <section className="card p-4">
            <h2 className="mb-3 font-bold">2. {t('checkout.payment')}</h2>
            <p className="text-sm text-ink-soft">{t('checkout.payment_text')}</p>
            <div className="mt-3"><TextArea label={t('checkout.note')} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></div>
          </section>
        </div>
        <aside className="card h-fit p-4 md:sticky md:top-28">
          <h2 className="mb-2 font-bold">{t('cart.summary')}</h2>
          {quote.isLoading && <Skeleton className="h-24" />}
          {quote.isError && <p role="alert" className="text-sm font-semibold text-red-700">{err(quote.error)}</p>}
          {q && <Totals q={q} />}
          {q && zone?.etaMinutes && <p className="mt-2 text-xs text-ink-soft">{t('checkout.eta', { n: zone.etaMinutes })}</p>}
          {q?.deliveryFee === null && addr && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{t('error.delivery_fee_not_configured')}</p>}
          {q?.belowMinimum && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{t('cart.below_min', { amount: String(q.minOrderAmount) })}</p>}
          {q && q.issues.length > 0 && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{t('error.cart_issues')} <Link className="underline" to="/cart">{t('cart.title')}</Link></p>}
          <LoadingButton className="btn btn-primary mt-3 w-full" disabled={!canPlace} loading={place.isPending} onClick={() => place.mutate()}>{t('checkout.place_order')}</LoadingButton>
          <p className="mt-2 text-xs text-ink-soft">{t('checkout.no_charge')}</p>
        </aside>
      </div>
    </div>
  );
}
