import type { Lang } from '@felah/shared';

export function formatMoney(n: number | null | undefined, lang: Lang = 'en') {
  if (n === null || n === undefined) return '—';
  const v = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  return lang === 'am' ? `${v} ብር` : `ETB ${v}`;
}
export function formatDate(iso: string | undefined, lang: Lang = 'en') {
  if (!iso) return '';
  return new Intl.DateTimeFormat(lang === 'am' ? 'am-ET' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Addis_Ababa' }).format(new Date(iso));
}
export const formatPhone = (p: string) => (p?.startsWith('+251') ? `0${p.slice(4)}` : p);

/** Cloudinary on-the-fly optimisation (auto WebP/AVIF, auto quality, max width). Other URLs pass through unchanged. */
export function optimizedUrl(url: string, width: number) {
  return url.includes('res.cloudinary.com') && url.includes('/upload/') ? url.replace('/upload/', `/upload/f_auto,q_auto,c_limit,w_${width}/`) : url;
}
export const srcSet = (url: string) => (url.includes('res.cloudinary.com') ? [320, 480, 720, 960].map((w) => `${optimizedUrl(url, w)} ${w}w`).join(', ') : undefined);
