import { Link, Navigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useMe } from '../lib/auth';
import type { Notification } from '@felah/shared';
import { EmptyState, PageTitle, Skeleton } from '../components/ui';

export function Notifications() {
  const { t, date } = useI18n(); const { user, loading } = useMe(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<Notification[]>('/notifications'), enabled: !!user });
  const all = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const one = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  if (loading) return <Skeleton className="h-32" />;
  if (!user) return <Navigate to="/login?next=/notifications" replace />;
  return (
    <div className="md:max-w-2xl">
      <PageTitle right={<button className="btn btn-outline" onClick={() => all.mutate()}>{t('notif.mark_all')}</button>}>{t('nav.notifications')}</PageTitle>
      {q.isLoading && <Skeleton className="h-32" />}
      {q.data?.length === 0 && <EmptyState title={t('notif.empty')} />}
      <ul className="grid gap-2">{q.data?.map((n) => {
        const body = (<><p className={n.read ? '' : 'font-bold'}>{t(`notif.${n.type}`, n.params ?? {})}</p>{n.params?.reason && <p className="text-sm text-ink-soft">{n.params.reason}</p>}{n.params?.message && <p className="text-sm text-ink-soft">{n.params.message}</p>}<p className="text-xs text-ink-soft">{date(n.createdAt)}</p></>);
        return <li key={n.id} className={`card p-3 ${n.read ? '' : 'border-l-4 border-accent'}`}>{n.params?.orderId ? <Link to={`/orders/${n.params.orderId}`} onClick={() => !n.read && one.mutate(n.id)}>{body}</Link> : <div onClick={() => !n.read && one.mutate(n.id)}>{body}</div>}</li>;
      })}</ul>
    </div>
  );
}

const DOCS: Record<string, string> = { terms: 'terms', privacy: 'privacyPolicy', cancellation: 'cancellationPolicy', refund: 'refundPolicy' };
export function Info() {
  const { doc = '' } = useParams();
  const { t, lang } = useI18n();
  const s = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  const key = DOCS[doc];
  const text = key ? (lang === 'am' ? s.data?.[`${key}Am`] || s.data?.[`${key}En`] : s.data?.[`${key}En`] || s.data?.[`${key}Am`]) : '';
  return (
    <div className="md:max-w-2xl">
      <PageTitle>{t(`info.${doc}`)}</PageTitle>
      <div className="card whitespace-pre-line p-4 text-sm leading-relaxed">
        {s.isLoading ? <Skeleton className="h-24" /> : doc === 'delivery'
          ? <>{t('home.delivery_text')}{s.data?.businessHours && <><br /><br />{s.data.businessHours}</>}{(s.data?.minOrderAmount ?? 0) > 0 && <><br /><br />{t('home.min_order', { amount: s.data?.minOrderAmount ?? 0 })}</>}</>
          : text || t('info.not_published')}
      </div>
    </div>
  );
}
export const NotFound = () => { const { t } = useI18n(); return <EmptyState title="404" text={t('error.not_found')} action={<Link to="/" className="btn btn-primary">{t('nav.home')}</Link>} />; };
