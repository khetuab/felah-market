import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, registerSchema, resetConfirmSchema, resetRequestSchema } from '@felah/shared';
import { useMutation } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuthActions, useMe } from '../lib/auth';
import { LoadingButton, TextInput } from '../components/ui';
import { LogoMark } from '../components/Logo';

const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="mx-auto max-w-md"><div className="card p-5"><div className="mb-4 flex items-center gap-3"><LogoMark size={44} /><h1 className="text-xl font-bold">{title}</h1></div>{children}</div></div>
);
function useNext() { const sp = new URLSearchParams(useLocation().search); const n = sp.get('next'); return n && n.startsWith('/') && !n.startsWith('//') ? n : '/'; }
function useFormErrors(setError: (k: any, v: any) => void) {
  const { err } = useI18n();
  const [general, setGeneral] = useState('');
  return { general, handle: (e: unknown) => {
    if (e instanceof ApiError && e.status === 422 && typeof e.details === 'object') { Object.entries(e.details as any).forEach(([k, v]) => setError(k, { message: String(v) })); setGeneral(''); }
    else setGeneral(err(e));
  } };
}

export function Login() {
  const { t } = useI18n(); const next = useNext(); const nav = useNavigate();
  const { user } = useMe(); const { login } = useAuthActions();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<any>({ resolver: zodResolver(loginSchema) as any });
  const f = useFormErrors(setError);
  if (user) return <Navigate to={next} replace />;
  return (
    <Shell title={t('auth.login_title')}>
      <form className="grid gap-3" noValidate onSubmit={handleSubmit((v) => login.mutateAsync(v).then(() => nav(next, { replace: true })).catch(f.handle))}>
        <TextInput label={t('auth.phone')} type="tel" inputMode="tel" autoComplete="username" placeholder="09XXXXXXXX" error={errors.phone && t(String(errors.phone.message))} {...register('phone')} />
        <TextInput label={t('auth.password')} type="password" autoComplete="current-password" error={errors.password && t(String(errors.password.message))} {...register('password')} />
        {f.general && <p role="alert" className="text-sm font-semibold text-red-700">{f.general}</p>}
        <LoadingButton className="btn btn-primary" loading={login.isPending}>{t('auth.login')}</LoadingButton>
      </form>
      <p className="mt-4 text-sm"><Link className="font-semibold text-brand-700 underline" to="/reset-password">{t('auth.forgot')}</Link></p>
      <p className="mt-2 text-sm">{t('auth.no_account')} <Link className="font-semibold text-brand-700 underline" to={`/register${next !== '/' ? `?next=${next}` : ''}`}>{t('auth.register')}</Link></p>
    </Shell>
  );
}

export function Register() {
  const { t } = useI18n(); const next = useNext(); const nav = useNavigate();
  const { user } = useMe(); const { register: reg } = useAuthActions();
  const { register, handleSubmit, setError, formState: { errors } } = useForm<any>({ resolver: zodResolver(registerSchema) as any });
  const f = useFormErrors(setError);
  if (user) return <Navigate to={next} replace />;
  const e = (k: string) => (errors[k] ? t(String(errors[k]!.message)) : undefined);
  return (
    <Shell title={t('auth.register_title')}>
      <form className="grid gap-3" noValidate onSubmit={handleSubmit((v) => reg.mutateAsync(v).then(() => nav(next, { replace: true })).catch(f.handle))}>
        <TextInput label={t('auth.phone')} type="tel" inputMode="tel" autoComplete="username" placeholder="09XXXXXXXX" hint={t('auth.phone_hint')} error={e('phone')} {...register('phone')} />
        <TextInput label={t('auth.password')} type="password" autoComplete="new-password" hint={t('auth.password_hint')} error={e('password')} {...register('password')} />
        <TextInput label={t('auth.confirm')} type="password" autoComplete="new-password" error={e('confirmPassword')} {...register('confirmPassword')} />
        {f.general && <p role="alert" className="text-sm font-semibold text-red-700">{f.general}</p>}
        <LoadingButton className="btn btn-primary" loading={reg.isPending}>{t('auth.register')}</LoadingButton>
        <p className="text-xs text-ink-soft">{t('auth.unverified_note')}</p>
      </form>
      <p className="mt-4 text-sm">{t('auth.have_account')} <Link className="font-semibold text-brand-700 underline" to="/login">{t('auth.login')}</Link></p>
    </Shell>
  );
}

export function ResetPassword() {
  const { t, err } = useI18n();
  const [phase, setPhase] = useState<'request' | 'confirm' | 'done'>('request');
  const [phone, setPhone] = useState('');
  const req = useForm<any>({ resolver: zodResolver(resetRequestSchema) as any });
  const conf = useForm<any>({ resolver: zodResolver(resetConfirmSchema) as any });
  const fe = useFormErrors(conf.setError);
  const ask = useMutation({ mutationFn: (v: any) => api.post('/auth/password-reset/request', v), onSuccess: (_d, v) => { setPhone(v.phone); setPhase('confirm'); } });
  const confirm = useMutation({ mutationFn: (v: any) => api.post('/auth/password-reset/confirm', v), onSuccess: () => setPhase('done') });
  return (
    <Shell title={t('reset.title')}>
      <p className="mb-3 rounded-xl bg-accent-light p-3 text-sm text-accent-dark">{t('reset.explain')}</p>
      {phase === 'request' && (
        <form className="grid gap-3" noValidate onSubmit={req.handleSubmit((v) => ask.mutate(v))}>
          <TextInput label={t('auth.phone')} type="tel" inputMode="tel" placeholder="09XXXXXXXX" error={req.formState.errors.phone && t(String(req.formState.errors.phone.message))} {...req.register('phone')} />
          {ask.isError && <p role="alert" className="text-sm font-semibold text-red-700">{err(ask.error)}</p>}
          <LoadingButton className="btn btn-primary" loading={ask.isPending}>{t('reset.request')}</LoadingButton>
          <button type="button" className="btn btn-ghost" onClick={() => setPhase('confirm')}>{t('reset.have_code')}</button>
        </form>
      )}
      {phase === 'confirm' && (
        <form className="grid gap-3" noValidate onSubmit={conf.handleSubmit((v) => confirm.mutateAsync(v).catch(fe.handle))}>
          <p className="text-sm">{t('reset.requested')}</p>
          <TextInput label={t('auth.phone')} type="tel" defaultValue={phone} error={conf.formState.errors.phone && t(String(conf.formState.errors.phone.message))} {...conf.register('phone')} />
          <TextInput label={t('reset.code')} inputMode="numeric" maxLength={8} error={conf.formState.errors.code && t(String(conf.formState.errors.code.message))} {...conf.register('code')} />
          <TextInput label={t('auth.password')} type="password" autoComplete="new-password" error={conf.formState.errors.password && t(String(conf.formState.errors.password.message))} {...conf.register('password')} />
          <TextInput label={t('auth.confirm')} type="password" autoComplete="new-password" error={conf.formState.errors.confirmPassword && t(String(conf.formState.errors.confirmPassword.message))} {...conf.register('confirmPassword')} />
          {fe.general && <p role="alert" className="text-sm font-semibold text-red-700">{fe.general}</p>}
          <LoadingButton className="btn btn-primary" loading={confirm.isPending}>{t('reset.submit')}</LoadingButton>
        </form>
      )}
      {phase === 'done' && <div><p className="font-semibold text-brand-700">{t('reset.done')}</p><Link className="btn btn-primary mt-3" to="/login">{t('auth.login')}</Link></div>}
    </Shell>
  );
}
