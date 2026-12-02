import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { categoryInputSchema, promotionInputSchema, zoneInputSchema, type Category, type DeliveryZone, type Paged, type Promotion } from '@felah/shared';
import { api, ApiError, qs } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import { formatPhone } from '../lib/format';
import { CheckInput, ErrorState, LoadingButton, Modal, PageTitle, Skeleton, TextArea, TextInput } from '../components/ui';
import { Pager, Table, Td, Th } from './common';

const numOrNull = (v: any) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));

/** Small generic create/edit/delete manager used for categories, zones and promotions. */
function useCrud<T extends { id: string }>(key: string, path: string) {
  const qc = useQueryClient(); const { err, t } = useI18n(); const toast = useToast();
  const list = useQuery({ queryKey: ['admin', key], queryFn: () => api.get<T[]>(`/admin/${path}`) });
  const inv = () => qc.invalidateQueries({ queryKey: ['admin', key] });
  const save = useMutation({ mutationFn: ({ id, v }: { id?: string; v: any }) => (id ? api.put(`/admin/${path}/${id}`, v) : api.post(`/admin/${path}`, v)), onSuccess: () => { inv(); toast(t('common.saved')); }, onError: (e) => toast(err(e), 'err') });
  const del = useMutation({ mutationFn: (id: string) => api.del(`/admin/${path}/${id}`), onSuccess: () => { inv(); toast(t('common.deleted')); }, onError: (e) => toast(err(e), 'err') });
  return { list, save, del };
}
function FormShell({ schema, defaults, onSubmit, pending, children }: { schema: any; defaults: any; onSubmit: (v: any) => void; pending: boolean; children: (r: ReturnType<typeof useForm<any>>) => React.ReactNode }) {
  const { t } = useI18n();
  const form = useForm<any>({ resolver: zodResolver(schema) as any, defaultValues: defaults });
  return <form className="grid gap-3" noValidate onSubmit={form.handleSubmit(onSubmit)}>{children(form)}<LoadingButton className="btn btn-primary" loading={pending}>{t('common.save')}</LoadingButton></form>;
}
const fe = (t: (k: string) => string, errors: any, k: string) => (errors[k]?.message ? t(String(errors[k].message)) : undefined);

export function Categories() {
  const { t, pick } = useI18n(); const { list, save, del } = useCrud<Category>('categories', 'categories'); const [edit, setEdit] = useState<Category | 'new' | null>(null);
  return (
    <div><PageTitle right={<button className="btn btn-primary" onClick={() => setEdit('new')}><Plus size={16} aria-hidden />{t('common.add')}</button>}>{t('admin.categories')}</PageTitle>
      {list.isLoading && <Skeleton className="h-32" />}{list.isError && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
      {list.data && <Table><thead><tr><Th>{t('product.name')}</Th><Th>Slug</Th><Th>#</Th><Th>{t('orders.status')}</Th><Th /></tr></thead><tbody>{list.data.map((c) => <tr key={c.id}><Td>{pick(c, 'name')}</Td><Td>{c.slug}</Td><Td>{c.sortOrder}</Td><Td>{c.active ? '✓' : '—'}</Td><Td><button className="btn btn-ghost !min-h-[36px]" onClick={() => setEdit(c)}>{t('common.edit')}</button><button className="btn btn-ghost !min-h-[36px] text-red-700" onClick={() => confirm(t('common.confirm_delete')) && del.mutate(c.id)}>{t('common.delete')}</button></Td></tr>)}</tbody></Table>}
      {edit && <Modal title={t('admin.categories')} onClose={() => setEdit(null)}><FormShell schema={categoryInputSchema} defaults={edit === 'new' ? { slug: '', nameEn: '', nameAm: '', sortOrder: 0, active: true } : edit} pending={save.isPending} onSubmit={(v) => save.mutateAsync({ id: edit === 'new' ? undefined : edit.id, v }).then(() => setEdit(null)).catch(() => {})}>
        {({ register, formState: { errors } }) => (<><TextInput label={t('product.name_en')} error={fe(t, errors, 'nameEn')} {...register('nameEn')} /><TextInput label={t('product.name_am')} lang="am" {...register('nameAm')} /><TextInput label="Slug" hint="a-z 0-9 -" error={fe(t, errors, 'slug')} {...register('slug')} /><TextInput label="#" type="number" {...register('sortOrder', { valueAsNumber: true })} /><CheckInput label={t('product.available')} {...register('active')} /></>)}</FormShell></Modal>}
    </div>
  );
}

export function Delivery() {
  const { t, pick, money } = useI18n(); const { list, save, del } = useCrud<DeliveryZone>('zones', 'zones'); const [edit, setEdit] = useState<DeliveryZone | 'new' | null>(null);
  const qc = useQueryClient(); const toast = useToast(); const { err } = useI18n();
  const settings = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<Record<string, any>>('/admin/settings') });
  const [cour, setCour] = useState({ name: '', phone: '' });
  const saveSettings = useMutation({ mutationFn: (v: any) => api.put('/admin/settings', v), onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'settings'] }); toast(t('common.saved')); }, onError: (e) => toast(err(e), 'err') });
  const couriers: { name: string; phone: string }[] = settings.data?.couriers ?? [];
  return (
    <div className="grid gap-6">
      <section><PageTitle right={<button className="btn btn-primary" onClick={() => setEdit('new')}><Plus size={16} aria-hidden />{t('common.add')}</button>}>{t('admin.zones')}</PageTitle>
        <p className="mb-3 rounded-xl bg-accent-light p-3 text-sm text-accent-dark">{t('admin.zones_help')}</p>
        {list.isLoading && <Skeleton className="h-32" />}{list.isError && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
        {list.data && <Table><thead><tr><Th>{t('address.zone')}</Th><Th>{t('cart.delivery_fee')}</Th><Th>{t('admin.free_threshold')}</Th><Th>ETA</Th><Th>{t('orders.status')}</Th><Th /></tr></thead><tbody>{list.data.map((z) => <tr key={z.id}><Td>{pick(z, 'name')}</Td><Td>{z.fee === null ? <span className="text-red-700">{t('admin.not_set')}</span> : money(z.fee)}</Td><Td>{z.freeThreshold === null ? '—' : money(z.freeThreshold)}</Td><Td>{z.etaMinutes ? `${z.etaMinutes} min` : '—'}</Td><Td>{z.active ? t('admin.open') : t('admin.paused')}</Td><Td className="whitespace-nowrap"><button className="btn btn-ghost !min-h-[36px]" onClick={() => setEdit(z)}>{t('common.edit')}</button><button className="btn btn-ghost !min-h-[36px] text-red-700" onClick={() => confirm(t('common.confirm_delete')) && del.mutate(z.id)}>{t('common.delete')}</button></Td></tr>)}</tbody></Table>}
        <p className="mt-2 text-sm text-ink-soft">{t('admin.more_delivery_settings')} <Link className="font-semibold text-brand-700 underline" to="/admin/settings">{t('admin.settings')}</Link></p>
      </section>
      <section className="card p-4"><h2 className="mb-2 font-bold">{t('admin.couriers')}</h2>
        <ul className="mb-3 grid gap-1 text-sm">{couriers.map((c) => <li key={c.name} className="flex justify-between"><span>{c.name} · {formatPhone(c.phone)}</span><button className="text-red-700 underline" onClick={() => saveSettings.mutate({ couriers: couriers.filter((x) => x.name !== c.name) })}>{t('common.delete')}</button></li>)}{!couriers.length && <li className="text-ink-soft">{t('admin.no_couriers')}</li>}</ul>
        <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]"><TextInput label={t('admin.courier_name')} value={cour.name} onChange={(e) => setCour({ ...cour, name: e.target.value })} /><TextInput label={t('admin.courier_phone')} type="tel" value={cour.phone} onChange={(e) => setCour({ ...cour, phone: e.target.value })} /><button className="btn btn-outline self-end" disabled={cour.name.trim().length < 2} onClick={() => { saveSettings.mutate({ couriers: [...couriers, cour] }); setCour({ name: '', phone: '' }); }}>{t('common.add')}</button></div></section>
      {edit && <Modal title={t('admin.zones')} onClose={() => setEdit(null)}><FormShell schema={zoneInputSchema} defaults={edit === 'new' ? { nameEn: '', nameAm: '', fee: null, freeThreshold: null, etaMinutes: null, active: true } : edit} pending={save.isPending} onSubmit={(v) => save.mutateAsync({ id: edit === 'new' ? undefined : edit.id, v }).then(() => setEdit(null)).catch(() => {})}>
        {({ register, formState: { errors } }) => (<><TextInput label={t('product.name_en')} error={fe(t, errors, 'nameEn')} {...register('nameEn')} /><TextInput label={t('product.name_am')} lang="am" {...register('nameAm')} />
          <TextInput label={t('cart.delivery_fee')} hint={t('admin.fee_hint')} type="number" min="0" step="0.01" {...register('fee', { setValueAs: numOrNull })} />
          <TextInput label={t('admin.free_threshold')} type="number" min="0" step="1" {...register('freeThreshold', { setValueAs: numOrNull })} />
          <TextInput label={t('admin.eta')} type="number" min="5" step="5" {...register('etaMinutes', { setValueAs: numOrNull })} /><CheckInput label={t('admin.accepting')} {...register('active')} /></>)}</FormShell></Modal>}
    </div>
  );
}

export function Promotions() {
  const { t, pick } = useI18n(); const { list, save, del } = useCrud<Promotion>('promotions', 'promotions'); const [edit, setEdit] = useState<Promotion | 'new' | null>(null);
  return (
    <div><PageTitle right={<button className="btn btn-primary" onClick={() => setEdit('new')}><Plus size={16} aria-hidden />{t('common.add')}</button>}>{t('admin.promotions')}</PageTitle>
      {list.isLoading && <Skeleton className="h-32" />}{list.isError && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
      {list.data && <Table><thead><tr><Th>{t('product.name')}</Th><Th>{t('admin.from')}</Th><Th>{t('admin.to')}</Th><Th>{t('orders.status')}</Th><Th /></tr></thead><tbody>{list.data.map((p) => <tr key={p.id}><Td>{pick(p, 'title')}</Td><Td>{p.startsAt?.slice(0, 10)}</Td><Td>{p.endsAt?.slice(0, 10)}</Td><Td>{p.active ? '✓' : '—'}</Td><Td className="whitespace-nowrap"><button className="btn btn-ghost !min-h-[36px]" onClick={() => setEdit(p)}>{t('common.edit')}</button><button className="btn btn-ghost !min-h-[36px] text-red-700" onClick={() => confirm(t('common.confirm_delete')) && del.mutate(p.id)}>{t('common.delete')}</button></Td></tr>)}</tbody></Table>}
      {edit && <Modal title={t('admin.promotions')} onClose={() => setEdit(null)}><FormShell schema={promotionInputSchema} defaults={edit === 'new' ? { titleEn: '', titleAm: '', bodyEn: '', bodyAm: '', image: '', link: '/shop', active: true, startsAt: '', endsAt: '' } : edit} pending={save.isPending} onSubmit={(v) => save.mutateAsync({ id: edit === 'new' ? undefined : edit.id, v }).then(() => setEdit(null)).catch(() => {})}>
        {({ register, formState: { errors } }) => (<><TextInput label={`${t('product.name_en')}`} error={fe(t, errors, 'titleEn')} {...register('titleEn')} /><TextInput label={t('product.name_am')} lang="am" {...register('titleAm')} /><TextArea label={t('product.desc_en')} {...register('bodyEn')} /><TextArea label={t('product.desc_am')} lang="am" {...register('bodyAm')} /><TextInput label="Link" {...register('link')} /><div className="grid grid-cols-2 gap-3"><TextInput label={t('admin.from')} type="date" {...register('startsAt')} /><TextInput label={t('admin.to')} type="date" {...register('endsAt')} /></div><CheckInput label={t('product.available')} {...register('active')} /></>)}</FormShell></Modal>}
    </div>
  );
}

export function Customers() {
  const { t, date } = useI18n(); const toast = useToast(); const { err } = useI18n(); const qc = useQueryClient();
  const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [sel, setSel] = useState<string | null>(null); const [reason, setReason] = useState(''); const [code, setCode] = useState('');
  const list = useQuery({ queryKey: ['admin', 'customers', q, page], queryFn: () => api.get<Paged<any>>(`/admin/customers${qs({ q, page, pageSize: 20 })}`), placeholderData: (p) => p });
  const detail = useQuery({ queryKey: ['admin', 'customer', sel], queryFn: () => api.get<any>(`/admin/customers/${sel}`), enabled: !!sel });
  const act = useMutation({ mutationFn: ({ path, body }: { path: string; body?: unknown }) => api.post<any>(path, body), onSuccess: (r, v) => { if (v.path.endsWith('reset-code')) setCode(r.code); qc.invalidateQueries({ queryKey: ['admin'] }); toast(t('common.saved')); setReason(''); }, onError: (e) => toast(err(e), 'err') });
  return (
    <div><PageTitle>{t('admin.customers')}</PageTitle>
      <input className="input mb-3" type="search" placeholder={t('admin.search_phone')} aria-label={t('admin.search_phone')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      {list.isLoading && <Skeleton className="h-32" />}{list.isError && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
      {list.data && <><Table><thead><tr><Th>{t('auth.phone')}</Th><Th>{t('account.name')}</Th><Th>{t('admin.orders')}</Th><Th>{t('orders.status')}</Th><Th>{t('orders.date')}</Th><Th /></tr></thead><tbody>{list.data.items.map((c) => <tr key={c.id}><Td>{formatPhone(c.phone)}</Td><Td>{c.name || '—'}</Td><Td>{c.orderCount}</Td><Td>{c.status === 'active' ? t('admin.active') : <span className="chip bg-red-100 text-red-800">{t('admin.suspended')}</span>}</Td><Td>{date(c.createdAt)}</Td><Td><button className="btn btn-ghost !min-h-[36px]" onClick={() => { setSel(c.id); setCode(''); }}>{t('admin.details')}</button></Td></tr>)}</tbody></Table><Pager data={list.data} page={page} setPage={setPage} /></>}
      {sel && <Modal title={t('admin.customer')} onClose={() => setSel(null)}>{detail.isLoading ? <Skeleton className="h-24" /> : detail.data && (
        <div className="grid gap-3 text-sm"><p><strong>{formatPhone(detail.data.phone)}</strong> {detail.data.name} {detail.data.phoneVerified ? '' : <span className="chip bg-accent-light text-accent-dark">{t('account.unverified')}</span>}</p>
          {detail.data.status === 'suspended' && <p className="rounded-xl bg-red-50 p-2 text-red-900">{t('admin.suspended')}: {detail.data.suspendReason}</p>}
          <ul className="grid gap-1">{detail.data.orders.map((o: any) => <li key={o.id}><Link className="font-semibold text-brand-700 underline" to={`/admin/orders/${o.id}`}>{o.orderNumber}</Link> · {t(`status.${o.status}`)}</li>)}{!detail.data.orders.length && <li className="text-ink-soft">{t('orders.empty')}</li>}</ul>
          <div className="grid gap-2 rounded-xl bg-cream p-3">
            {detail.data.status === 'active' ? <><TextInput label={t('admin.suspend_reason')} value={reason} onChange={(e) => setReason(e.target.value)} /><LoadingButton className="btn btn-danger" disabled={reason.trim().length < 3} loading={act.isPending} onClick={() => act.mutate({ path: `/admin/customers/${sel}/suspend`, body: { reason } })}>{t('admin.suspend')}</LoadingButton></>
              : <LoadingButton className="btn btn-primary" loading={act.isPending} onClick={() => act.mutate({ path: `/admin/customers/${sel}/reactivate` })}>{t('admin.reactivate')}</LoadingButton>}
            <p className="text-xs text-ink-soft">{t('admin.reset_help')}</p>
            <button className="btn btn-outline" onClick={() => act.mutate({ path: `/admin/customers/${sel}/reset-code` })}>{t('admin.issue_code')}</button>
            {code && <p role="status" className="rounded-xl bg-white p-3 text-center text-2xl font-bold tracking-widest">{code}<span className="block text-xs font-normal text-ink-soft">{t('admin.code_note')}</span></p>}
          </div></div>)}</Modal>}
    </div>
  );
}

export function Audit() {
  const { t, date } = useI18n(); const [page, setPage] = useState(1); const [action, setAction] = useState('');
  const q = useQuery({ queryKey: ['admin', 'audit', page, action], queryFn: () => api.get<Paged<any>>(`/admin/audit${qs({ page, pageSize: 25, action })}`), placeholderData: (p) => p });
  return (
    <div><PageTitle>{t('admin.audit')}</PageTitle>
      <select className="input mb-3 md:w-72" aria-label={t('admin.audit')} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}><option value="">{t('shop.all')}</option>{['payment', 'order', 'product', 'settings', 'customer', 'admin.login', 'zone', 'category', 'promotion', 'delivery'].map((a) => <option key={a} value={a}>{a}</option>)}</select>
      {q.isLoading && <Skeleton className="h-40" />}{q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && <><Table><thead><tr><Th>{t('orders.date')}</Th><Th>Action</Th><Th>Entity</Th><Th>Actor</Th><Th>Details</Th></tr></thead><tbody>{q.data.items.map((a) => <tr key={a.id}><Td className="whitespace-nowrap">{date(a.createdAt)}</Td><Td><code>{a.action}</code></Td><Td>{a.entity} <span className="text-xs text-ink-soft">{a.entityId}</span></Td><Td>{a.actorRole}</Td><Td className="max-w-xs truncate text-xs text-ink-soft">{JSON.stringify(a.details)}</Td></tr>)}</tbody></Table><Pager data={q.data} page={page} setPage={setPage} /></>}
    </div>
  );
}
