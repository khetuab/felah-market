import { describe, expect, it } from 'vitest';
import en from '../locales/en.json';
import am from '../locales/am.json';
import { translate } from './i18n';
import { formatMoney, optimizedUrl } from './format';
import { normalizeEthiopianPhone } from '@felah/shared';

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();

describe('translations', () => {
  it('English and Amharic define exactly the same keys, none empty', () => {
    expect(Object.keys(am).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(am)) expect(v.trim(), k).not.toBe('');
  });
  it('keeps the same {placeholders} in both languages', () => {
    for (const k of Object.keys(en)) expect(placeholders((am as any)[k]), k).toBe(placeholders((en as any)[k]));
  });
  it('covers every validation message the shared schemas can return', () => {
    const src = ['validation.required', 'validation.phone', 'validation.password_min', 'validation.password_match', 'validation.sale_lt_price', 'validation.address_detail'];
    for (const k of src) { expect((en as any)[k]).toBeTruthy(); expect((am as any)[k]).toBeTruthy(); }
  });
  it('interpolates params and falls back to the key', () => {
    expect(translate('en', 'orders.items', { n: 3 })).toBe('3 items');
    expect(translate('am', 'orders.items', { n: 3 })).toContain('3');
    expect(translate('en', 'no.such.key')).toBe('no.such.key');
  });
});
describe('formatting', () => {
  it('formats birr consistently in both languages', () => {
    expect(formatMoney(250, 'en')).toBe('ETB 250.00');
    expect(formatMoney(250, 'am')).toBe('250.00 ብር');
    expect(formatMoney(1234.5, 'en')).toBe('ETB 1,234.50');
  });
  it('adds Cloudinary auto-format/quality transforms only to Cloudinary URLs', () => {
    expect(optimizedUrl('https://res.cloudinary.com/x/image/upload/v1/a.jpg', 480)).toContain('/upload/f_auto,q_auto,c_limit,w_480/');
    expect(optimizedUrl('/uploads/a.png', 480)).toBe('/uploads/a.png');
  });
  it('shares phone normalisation with the server', () => { expect(normalizeEthiopianPhone('0911234567')).toBe('+251911234567'); });
});
