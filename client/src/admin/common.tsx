import type { Paged } from '@felah/shared';
import { useI18n } from '../lib/i18n';

export function Pager({ data, page, setPage }: { data?: Paged<any>; page: number; setPage: (n: number) => void }) {
  const { t } = useI18n();
  if (!data || data.total <= data.pageSize) return null;
  const pages = Math.ceil(data.total / data.pageSize);
  return (
    <div className="mt-3 flex items-center justify-center gap-3 text-sm">
      <button className="btn btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('common.prev')}</button>
      <span>{page} / {pages}</span>
      <button className="btn btn-outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('common.next')}</button>
    </div>
  );
}
export const Table = ({ children }: { children: React.ReactNode }) => <div className="card overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">{children}</table></div>;
export const Th = ({ children }: { children?: React.ReactNode }) => <th scope="col" className="whitespace-nowrap border-b border-cream-200 bg-cream-100 px-3 py-2 font-semibold">{children}</th>;
export const Td = ({ children, className = '' }: { children?: React.ReactNode; className?: string }) => <td className={`border-b border-cream-100 px-3 py-2 align-middle ${className}`}>{children}</td>;
export const Stat = ({ label, value, tone = '' }: { label: string; value: React.ReactNode; tone?: string }) => <div className={`card p-3 ${tone}`}><p className="text-xs font-semibold text-ink-soft">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>;
