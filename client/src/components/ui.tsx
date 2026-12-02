import { forwardRef, useEffect, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AlertTriangle, Inbox, Loader2, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}
type FP = { label: string; error?: string; hint?: string };
export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FP>(({ label, error, hint, id, ...rest }, ref) => {
  const _id = id ?? `f-${rest.name}`;
  return <Field label={label} error={error} hint={hint} htmlFor={_id}><input id={_id} ref={ref} aria-invalid={!!error} className="input" {...rest} /></Field>;
});
export const SelectInput = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FP>(({ label, error, hint, id, children, ...rest }, ref) => {
  const _id = id ?? `f-${rest.name}`;
  return <Field label={label} error={error} hint={hint} htmlFor={_id}><select id={_id} ref={ref} className="input" {...rest}>{children}</select></Field>;
});
export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FP>(({ label, error, hint, id, ...rest }, ref) => {
  const _id = id ?? `f-${rest.name}`;
  return <Field label={label} error={error} hint={hint} htmlFor={_id}><textarea id={_id} ref={ref} rows={3} className="input py-2" {...rest} /></Field>;
});
export const CheckInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string }>(({ label, ...rest }, ref) => (
  <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold"><input ref={ref} type="checkbox" className="h-5 w-5 rounded accent-brand-600" {...rest} />{label}</label>
));

export const Spinner = () => <Loader2 className="animate-spin" size={18} aria-hidden />;
export const Skeleton = ({ className = '' }: { className?: string }) => <div aria-hidden className={`animate-pulse rounded-xl bg-cream-200 ${className}`} />;
export const ProductGridSkeleton = ({ n = 8 }: { n?: number }) => (
  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: n }, (_, i) => <div key={i} className="card p-2"><Skeleton className="aspect-square w-full" /><Skeleton className="mt-3 h-4 w-3/4" /><Skeleton className="mt-2 h-4 w-1/2" /></div>)}</div>
);
export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center"><Inbox className="text-brand-300" size={40} aria-hidden /><h2 className="text-lg font-bold">{title}</h2>{text && <p className="max-w-sm text-sm text-ink-soft">{text}</p>}{action}</div>;
}
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t, err } = useI18n();
  return (
    <div role="alert" className="card flex flex-col items-center gap-2 px-6 py-8 text-center">
      <AlertTriangle className="text-red-600" size={36} aria-hidden />
      <p className="font-semibold">{err(error)}</p>
      {onRetry && <button className="btn btn-outline" onClick={onRetry}>{t('common.retry')}</button>}
    </div>
  );
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 md:rounded-2xl ${wide ? 'md:max-w-3xl' : 'md:max-w-lg'}`}>
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button className="btn btn-ghost !px-2" onClick={onClose} aria-label={t('common.close')}><X size={20} /></button></div>
        {children}
      </div>
    </div>
  );
}
const STATUS_STYLE: Record<string, string> = {
  awaiting_payment: 'bg-accent-light text-accent-dark', payment_under_review: 'bg-blue-100 text-blue-800', payment_confirmed: 'bg-brand-100 text-brand-800',
  preparing: 'bg-brand-100 text-brand-800', ready_for_dispatch: 'bg-brand-100 text-brand-800', out_for_delivery: 'bg-indigo-100 text-indigo-800',
  delivered: 'bg-brand-600 text-white', cancelled: 'bg-red-100 text-red-800', refunded: 'bg-gray-200 text-gray-800', placed: 'bg-gray-100 text-gray-800',
  none: 'bg-gray-100 text-gray-700', under_review: 'bg-blue-100 text-blue-800', confirmed: 'bg-brand-100 text-brand-800', rejected: 'bg-red-100 text-red-800',
};
export function StatusBadge({ status, kind = 'order' }: { status: string; kind?: 'order' | 'payment' }) {
  const { t } = useI18n();
  return <span className={`chip ${STATUS_STYLE[status] ?? 'bg-gray-100'}`}>{t(`${kind === 'order' ? 'status' : 'pay'}.${status}`)}</span>;
}
export const PageTitle = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="mb-4 flex items-center justify-between gap-3"><h1 className="text-xl font-bold md:text-2xl">{children}</h1>{right}</div>;
export function LoadingButton({ loading, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return <button {...rest} disabled={loading || rest.disabled}>{loading && <Spinner />}{children}</button>;
}
