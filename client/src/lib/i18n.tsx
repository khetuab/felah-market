import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Lang } from '@felah/shared';
import en from '../locales/en.json';
import am from '../locales/am.json';
import { ApiError } from './api';
import { formatDate, formatMoney } from './format';

export const DICT: Record<Lang, Record<string, string>> = { en, am };
const STORAGE_KEY = 'fm_lang';

export function translate(lang: Lang, key: string, params?: Record<string, string | number>) {
  let s = DICT[lang][key] ?? DICT.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
interface Ctx {
  lang: Lang; setLang: (l: Lang) => void; t: (key: string, params?: Record<string, string | number>) => string;
  pick: (o: any, field: string) => string; money: (n: number | null | undefined) => string; date: (iso?: string) => string;
  err: (e: unknown) => string; fieldErr: (e: unknown, field: string) => string | undefined;
}
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children, initial, onChange }: { children: ReactNode; initial?: Lang; onChange?: (l: Lang) => void }) {
  const [lang, setLangState] = useState<Lang>(() => initial ?? ((localStorage.getItem(STORAGE_KEY) as Lang) || 'am'));
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = useCallback((l: Lang) => { setLangState(l); localStorage.setItem(STORAGE_KEY, l); onChange?.(l); }, [onChange]);
  const value = useMemo<Ctx>(() => {
    const t = (key: string, params?: Record<string, string | number>) => translate(lang, key, params);
    return {
      lang, setLang, t,
      pick: (o, field) => (lang === 'am' && o?.[`${field}Am`]) || o?.[`${field}En`] || '',
      money: (n) => formatMoney(n, lang), date: (iso) => formatDate(iso, lang),
      err: (e) => {
        if (e instanceof ApiError) return DICT[lang][`error.${e.code}`] ? t(`error.${e.code}`, (typeof e.details === 'object' && e.details ? (e.details as any) : undefined) as any) : t('error.generic');
        return t('error.generic');
      },
      fieldErr: (e, field) => {
        const d = e instanceof ApiError && typeof e.details === 'object' ? (e.details as Record<string, string>) : undefined;
        return d?.[field] ? t(d[field]) : undefined;
      },
    };
  }, [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
export function useI18n() {
  const c = useContext(I18nContext);
  if (!c) throw new Error('useI18n outside I18nProvider');
  return c;
}
