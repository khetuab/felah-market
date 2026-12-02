import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { addressSchema, type Address, type DeliveryZone } from '@felah/shared';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import { CheckInput, LoadingButton, SelectInput, TextArea, TextInput } from './ui';

export function useZones() { return useQuery({ queryKey: ['zones'], queryFn: () => api.get<DeliveryZone[]>('/delivery/zones'), staleTime: 300_000 }); }

export function AddressForm({ address, onDone, onCancel }: { address?: Address; onDone: (a: Address) => void; onCancel?: () => void }) {
  const { t, pick, err } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const zones = useZones();
  const [geoBusy, setGeoBusy] = useState(false);
  const { register, handleSubmit, setValue, setError, watch, formState: { errors } } = useForm<any>({
    resolver: zodResolver(addressSchema) as any,
    defaultValues: address ?? { city: '', isDefault: false, lat: null, lng: null, recipientName: '', recipientPhone: '', zoneId: '', subArea: '', street: '', landmark: '', instructions: '' },
  });
  const m = useMutation({
    mutationFn: (v: any) => (address ? api.put<Address>(`/addresses/${address.id}`, v) : api.post<Address>('/addresses', v)),
    onSuccess: (a) => { qc.invalidateQueries({ queryKey: ['addresses'] }); toast(t('address.saved')); onDone(a); },
    onError: (e) => { if (e instanceof ApiError && e.status === 422 && typeof e.details === 'object') Object.entries(e.details as any).forEach(([k, v]) => setError(k, { message: String(v) })); else toast(err(e), 'err'); },
  });
  const e = (k: string) => (errors[k]?.message ? t(String(errors[k]!.message)) : undefined);
  const lat = watch('lat'), lng = watch('lng');
  const locate = () => { // GPS is optional and only requested when the customer taps this button
    if (!navigator.geolocation) return toast(t('address.gps_unavailable'), 'err');
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setValue('lat', Number(p.coords.latitude.toFixed(6))); setValue('lng', Number(p.coords.longitude.toFixed(6))); setGeoBusy(false); },
      () => { setGeoBusy(false); toast(t('address.gps_denied'), 'err'); }, { timeout: 10_000 });
  };
  return (
    <form onSubmit={handleSubmit((v) => m.mutate(v))} className="grid gap-3" noValidate>
      <TextInput label={t('address.recipient')} autoComplete="name" error={e('recipientName')} {...register('recipientName')} />
      <TextInput label={t('address.phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="09XXXXXXXX" error={e('recipientPhone')} {...register('recipientPhone')} />
      <div className="grid grid-cols-2 gap-3">
        <TextInput label={t('address.city')} readOnly {...register('city')} />
        <SelectInput label={t('address.zone')} error={e('zoneId')} {...register('zoneId')}>
          <option value="">{t('common.choose')}</option>
          {zones.data?.map((z) => <option key={z.id} value={z.id}>{pick(z, 'name')}</option>)}
        </SelectInput>
      </div>
      <TextInput label={t('address.subarea')} hint={t('address.subarea_hint')} error={e('subArea')} {...register('subArea')} />
      <TextInput label={t('address.street')} error={e('street')} {...register('street')} />
      <TextInput label={t('address.landmark')} error={e('landmark')} {...register('landmark')} />
      <TextArea label={t('address.instructions')} error={e('instructions')} {...register('instructions')} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-outline" onClick={locate} disabled={geoBusy}><MapPin size={16} aria-hidden />{t('address.use_gps')}</button>
        {lat != null && lng != null && <span className="text-xs text-ink-soft">{lat}, {lng}</span>}
      </div>
      <CheckInput label={t('address.default')} {...register('isDefault')} />
      <div className="flex gap-2">
        <LoadingButton className="btn btn-primary flex-1" loading={m.isPending} type="submit">{t('common.save')}</LoadingButton>
        {onCancel && <button type="button" className="btn btn-outline" onClick={onCancel}>{t('common.cancel')}</button>}
      </div>
    </form>
  );
}
