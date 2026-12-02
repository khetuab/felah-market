import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import { ErrorState, LoadingButton, PageTitle, Skeleton } from '../components/ui';

type F = { key: string; type: 'text' | 'number' | 'bool' | 'area' | 'lang'; nullable?: boolean };
const GROUPS: { title: string; fields: F[] }[] = [
  { title: 'settings.store', fields: [{ key: 'storeNameEn', type: 'text' }, { key: 'storeNameAm', type: 'text' }, { key: 'logoUrl', type: 'text' }, { key: 'defaultLanguage', type: 'lang' }, { key: 'supportPhone', type: 'text' }, { key: 'supportEmail', type: 'text' }, { key: 'storeAddress', type: 'text' }, { key: 'businessHours', type: 'text' }] },
  { title: 'settings.bank', fields: [{ key: 'bankName', type: 'text' }, { key: 'accountHolder', type: 'text' }, { key: 'accountNumber', type: 'text' }, { key: 'extraPaymentDetails', type: 'area' }, { key: 'paymentInstructionsEn', type: 'area' }, { key: 'paymentInstructionsAm', type: 'area' }, { key: 'paymentDeadlineHours', type: 'number' }] },
  { title: 'settings.delivery', fields: [{ key: 'minOrderAmount', type: 'number' }, { key: 'flatDeliveryFee', type: 'number', nullable: true }, { key: 'freeDeliveryThreshold', type: 'number', nullable: true }, { key: 'lowStockThreshold', type: 'number' }, { key: 'serviceInterruption', type: 'text' }] },
  { title: 'settings.operations', fields: [{ key: 'maintenanceMode', type: 'bool' }, { key: 'maintenanceMessage', type: 'text' }] },
  { title: 'settings.policies', fields: ['cancellationPolicy', 'refundPolicy', 'privacyPolicy', 'terms'].flatMap((k) => [{ key: `${k}En`, type: 'area' as const }, { key: `${k}Am`, type: 'area' as const }]) },
];

export default function SettingsPage() {
  const { t, err } = useI18n(); const toast = useToast(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<Record<string, any>>('/admin/settings') });
  const { register, handleSubmit, reset } = useForm<any>();
  useEffect(() => { if (q.data) reset(q.data); }, [q.data, reset]);
  const save = useMutation({
    mutationFn: (v: any) => {
      const out: Record<string, any> = {};
      for (const g of GROUPS) for (const f of g.fields) {
        const raw = v[f.key];
        out[f.key] = f.type === 'number' ? (raw === '' || raw === null || Number.isNaN(Number(raw)) ? (f.nullable ? null : 0) : Number(raw)) : f.type === 'bool' ? Boolean(raw) : String(raw ?? '');
      }
      return api.put('/admin/settings', out);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'settings'] }); qc.invalidateQueries({ queryKey: ['settings'] }); toast(t('common.saved')); }, onError: (e) => toast(err(e), 'err'),
  });
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <form className="grid gap-5 lg:max-w-3xl" onSubmit={handleSubmit((v) => save.mutate(v))}>
      <PageTitle right={<LoadingButton className="btn btn-primary" loading={save.isPending}>{t('common.save')}</LoadingButton>}>{t('admin.settings')}</PageTitle>
      <p className="rounded-xl bg-accent-light p-3 text-sm text-accent-dark">{t('settings.warning')}</p>
      {GROUPS.map((g) => (
        <fieldset key={g.title} className="card grid gap-3 p-4"><legend className="px-1 font-bold">{t(g.title)}</legend>
          {g.fields.map((f) => {
            const id = `s-${f.key}`;
            if (f.type === 'bool') return <label key={f.key} className="flex min-h-[44px] items-center gap-3 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 accent-brand-600" {...register(f.key)} />{t(`settings.${f.key}`)}</label>;
            return (
              <div key={f.key}><label className="label" htmlFor={id}>{t(`settings.${f.key}`)}</label>
                {f.type === 'area' ? <textarea id={id} rows={4} className="input py-2" {...register(f.key)} />
                  : f.type === 'lang' ? <select id={id} className="input" {...register(f.key)}><option value="am">አማርኛ</option><option value="en">English</option></select>
                  : <input id={id} className="input" type={f.type === 'number' ? 'number' : 'text'} step={f.type === 'number' ? '0.01' : undefined} min={f.type === 'number' ? 0 : undefined} {...register(f.key)} />}
              </div>);
          })}
        </fieldset>))}
    </form>
  );
}
