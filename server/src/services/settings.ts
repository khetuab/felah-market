import { repo } from '../store';
import { now } from '../utils';
import { audit, type Actor } from './audit';
import type { PaymentInfo } from '@felah/shared';

/** Defaults hold NO real bank details and NO delivery prices: the administrator must configure them. */
export const DEFAULT_SETTINGS: Record<string, any> = {
  storeNameEn: 'Felah Market', storeNameAm: 'ፈላህ ማርኬት', logoUrl: '', defaultLanguage: 'am',
  supportPhone: '', supportEmail: '', storeAddress: '', businessHours: '',
  bankName: '', accountHolder: '', accountNumber: '', extraPaymentDetails: '',
  paymentInstructionsEn: '', paymentInstructionsAm: '', paymentDeadlineHours: 24,
  minOrderAmount: 0, flatDeliveryFee: null, freeDeliveryThreshold: null, lowStockThreshold: 5,
  maintenanceMode: false, maintenanceMessage: '', serviceInterruption: '',
  cancellationPolicyEn: '', cancellationPolicyAm: '', privacyPolicyEn: '', privacyPolicyAm: '',
  termsEn: '', termsAm: '', refundPolicyEn: '', refundPolicyAm: '', couriers: [],
};
const PUBLIC_KEYS = [
  'storeNameEn', 'storeNameAm', 'logoUrl', 'defaultLanguage', 'supportPhone', 'supportEmail', 'storeAddress', 'businessHours',
  'minOrderAmount', 'freeDeliveryThreshold', 'maintenanceMode', 'maintenanceMessage', 'serviceInterruption',
  'cancellationPolicyEn', 'cancellationPolicyAm', 'privacyPolicyEn', 'privacyPolicyAm', 'termsEn', 'termsAm', 'refundPolicyEn', 'refundPolicyAm',
  'paymentDeadlineHours',
];

let cache: { value: Record<string, any>; at: number } | null = null;
const TTL = 30_000;

export async function getSettings(): Promise<Record<string, any>> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  const rows = await repo().list('Settings');
  const value: Record<string, any> = { ...DEFAULT_SETTINGS };
  for (const r of rows) { try { value[r.key] = JSON.parse(r.value); } catch { /* ignore corrupt cell */ } }
  cache = { value, at: Date.now() };
  return value;
}
export const invalidateSettings = () => { cache = null; };
export const publicSettings = (s: Record<string, any>) => Object.fromEntries(PUBLIC_KEYS.map((k) => [k, s[k]]));
export const paymentInfo = (s: Record<string, any>): PaymentInfo => ({
  bankName: s.bankName, accountHolder: s.accountHolder, accountNumber: s.accountNumber, extraPaymentDetails: s.extraPaymentDetails,
  instructionsEn: s.paymentInstructionsEn, instructionsAm: s.paymentInstructionsAm, supportPhone: s.supportPhone,
});

export async function updateSettings(patch: Record<string, any>, actor: Actor, ip?: string) {
  const r = repo();
  const changed: string[] = [];
  await r.lock(async () => {
    const current = await getSettings();
    for (const [key, val] of Object.entries(patch)) {
      if (JSON.stringify(current[key]) === JSON.stringify(val)) continue;
      const existing = await r.get('Settings', key);
      const row = { key, value: JSON.stringify(val), updatedAt: now() };
      if (existing) await r.update('Settings', key, row); else await r.insert('Settings', row);
      changed.push(key);
    }
  });
  invalidateSettings();
  if (changed.length) {
    const bank = changed.some((k) => ['bankName', 'accountHolder', 'accountNumber', 'extraPaymentDetails', 'paymentInstructionsEn', 'paymentInstructionsAm'].includes(k));
    await audit(actor, bank ? 'settings.bank_changed' : 'settings.updated', 'settings', 'store', { keys: changed }, ip);
  }
  return getSettings();
}
