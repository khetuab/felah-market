import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '../lib/i18n';
import { CartProvider } from '../lib/cart';
import { BottomNav, LanguageSwitch } from './Layout';

beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { user: null } }), { status: 200 }))); });
const wrap = (ui: React.ReactNode, lang: 'en' | 'am' = 'en') => render(
  <QueryClientProvider client={new QueryClient()}><I18nProvider initial={lang}><MemoryRouter><CartProvider>{ui}</CartProvider></MemoryRouter></I18nProvider></QueryClientProvider>,
);

describe('mobile navigation', () => {
  it('renders the five bottom-nav destinations, touch-sized and hidden on desktop', () => {
    wrap(<BottomNav />);
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(nav.className).toContain('md:hidden');
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/shop', '/cart', '/orders', '/account']);
    for (const l of links) expect(l.className).toContain('min-h-[56px]');
  });
  it('shows Amharic labels when the language is Amharic', () => {
    wrap(<BottomNav />, 'am');
    expect(screen.getByText('ዋና ገጽ')).toBeInTheDocument();
    expect(screen.getByText('ቅርጫት')).toBeInTheDocument();
  });
  it('language selector switches the interface language and the document language', () => {
    wrap(<><LanguageSwitch /><BottomNav /></>);
    expect(screen.getByText('Home')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /switch language/i }));
    expect(screen.getByText('ዋና ገጽ')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('am');
    expect(localStorage.getItem('fm_lang')).toBe('am');
  });
});
