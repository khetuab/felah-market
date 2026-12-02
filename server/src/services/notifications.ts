import { repo } from '../store';
import { newId, now, notFound } from '../utils';
import { logger } from '../logger';

/** Notification channels. In-app is always on. SMS is an extension point: no provider is connected, so nothing is ever "sent". */
export interface SmsProvider { send(phone: string, text: string): Promise<void> }
let sms: SmsProvider | null = null;
export const configureSmsProvider = (p: SmsProvider | null) => { sms = p; };
export const smsEnabled = () => sms !== null;

export async function notify(userId: string, type: string, params: Record<string, any> = {}, smsText?: { phone: string; text: string }) {
  await repo().insert('Notifications', { id: newId('ntf'), userId, type, params, read: false, createdAt: now() });
  if (sms && smsText) sms.send(smsText.phone, smsText.text).catch((err) => logger.error({ err }, 'sms send failed'));
}
export const notifyAdmins = (type: string, params: Record<string, any> = {}) => notify('admin', type, params);

export async function listNotifications(userId: string, limit = 50) {
  const rows = await repo().list('Notifications', (n) => n.userId === userId);
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return rows.slice(0, limit);
}
export async function markRead(userId: string, id: string) {
  const n = await repo().get('Notifications', id);
  if (!n || n.userId !== userId) throw notFound('notification');
  return repo().update('Notifications', id, { read: true });
}
export async function markAllRead(userId: string) {
  const unread = await repo().list('Notifications', (n) => n.userId === userId && !n.read);
  for (const n of unread) await repo().update('Notifications', n.id, { read: true });
  return unread.length;
}
