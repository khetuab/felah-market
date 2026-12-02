import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2, Plus } from 'lucide-react';
import type { Address } from '@felah/shared';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuthActions, useMe } from '../lib/auth';
import { useToast } from '../lib/toast';
import { formatPhone } from '../lib/format';
import { AddressForm, useZones } from '../components/AddressForm';
import { Skeleton, LoadingButton, PageTitle, TextInput, Modal } from '../components/ui';

export default function Account() {
  const { t, pick, err, lang, setLang } = useI18n();
  const { user, loading } = useMe(); const { logout } = useAuthActions();
  const toast = useToast(); const qc = useQueryClient();
  const zones = useZones();
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: () => api.get<Address[]>('/addresses'), enabled: !!user });
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, any>>('/settings/public'), staleTime: 300_000 });
  const [name, setName] = useState<string | null>(null);
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [pw, setPw] = useState({ currentPassword: '', password: '', confirmPassword: '' });
  const [pwErr, setPwErr] = useState('');
  const save = useMutation({ mutationFn: () => api.patch('/me', { name: name ?? user?.name }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['me'] }); toast(t('common.saved')); }, onError: (e) => toast(err(e), 'err') });
  const del = useMutation({ mutationFn: (id: string) => api.del(`/addresses/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['addresses'] }) });
  const changePw = useMutation({ mutationFn: () => api.post('/me/password', pw), onSuccess: () => { toast(t('account.password_changed')); setPw({ currentPassword: '', password: '', confirmPassword: '' }); setPwErr(''); }, onError: (e) => setPwErr(err(e)) });
  if (loading) return <Skeleton className="h-40" />;
  if (!user) return <Navigate to="/login?next=/account" replace />;
  return (
    <div className="grid gap-4 md:max-w-2xl">
      <PageTitle right={<LoadingButton className="btn btn-outline" loading={logout.isPending} onClick={() => logout.mutate()}>{t('auth.logout')}</LoadingButton>}>{t('account.title')}</PageTitle>
      <section className="card grid gap-3 p-4">
        <p className="text-sm"><strong>{t('auth.phone')}:</strong> {formatPhone(user.phone)} {!user.phoneVerified && <span className="chip bg-accent-light text-accent-dark">{t('account.unverified')}</span>}</p>
        <TextInput label={t('account.name')} value={name ?? user.name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
        <div><span className="label">{t('lang.label')}</span><div className="flex gap-2">{(['am', 'en'] as const).map((l) => <button key={l} className={`btn ${lang === l ? 'btn-primary' : 'btn-outline'}`} onClick={() => setLang(l)}>{l === 'am' ? 'አማርኛ' : 'English'}</button>)}</div></div>
        <LoadingButton className="btn btn-primary" loading={save.isPending} onClick={() => save.mutate()}>{t('common.save')}</LoadingButton>
      </section>
      <section className="card p-4" aria-label={t('account.addresses')}>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">{t('account.addresses')}</h2><button className="btn btn-outline" onClick={() => setEditing('new')}><Plus size={16} aria-hidden />{t('address.add')}</button></div>
        {addresses.isLoading && <Skeleton className="h-16" />}
        {addresses.data?.length === 0 && <p className="text-sm text-ink-soft">{t('account.no_addresses')}</p>}
        <ul className="grid gap-2">
          {addresses.data?.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-2 rounded-xl border border-cream-200 p-3 text-sm">
              <span><strong>{a.recipientName}</strong> {a.isDefault && <span className="chip bg-brand-100 text-brand-800">{t('address.default_short')}</span>}<br />{formatPhone(a.recipientPhone)} · {pick(zones.data?.find((z) => z.id === a.zoneId) ?? {}, 'name')}<br />{[a.street, a.landmark].filter(Boolean).join(' · ')}</span>
              <span className="flex shrink-0"><button className="btn btn-ghost !px-2" aria-label={t('common.edit')} onClick={() => setEditing(a)}><Pencil size={18} /></button><button className="btn btn-ghost !px-2 text-red-700" aria-label={t('common.delete')} onClick={() => confirm(t('common.confirm_delete')) && del.mutate(a.id)}><Trash2 size={18} /></button></span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card grid gap-3 p-4">
        <h2 className="font-bold">{t('account.change_password')}</h2>
        <TextInput label={t('account.current_password')} type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
        <TextInput label={t('auth.password')} type="password" autoComplete="new-password" hint={t('auth.password_hint')} value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} />
        <TextInput label={t('auth.confirm')} type="password" autoComplete="new-password" value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} />
        {pwErr && <p role="alert" className="text-sm font-semibold text-red-700">{pwErr}</p>}
        <LoadingButton className="btn btn-outline" loading={changePw.isPending} onClick={() => changePw.mutate()}>{t('account.change_password')}</LoadingButton>
      </section>
      <section className="card p-4 text-sm"><h2 className="mb-1 font-bold">{t('support.title')}</h2><p className="text-ink-soft">{t('support.text')}</p>
        {settings.data?.supportPhone ? <a className="btn btn-primary mt-2" href={`tel:${settings.data.supportPhone}`}>{t('support.call')}: {settings.data.supportPhone}</a> : <p className="mt-1 text-ink-soft">{t('support.not_set')}</p>}
        <p className="mt-3"><Link to="/orders" className="font-semibold text-brand-700 underline">{t('nav.orders')}</Link></p></section>
      {editing && <Modal title={editing === 'new' ? t('address.add') : t('common.edit')} onClose={() => setEditing(null)}><AddressForm address={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} /></Modal>}
    </div>
  );
}
