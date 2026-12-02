import { repo } from '../store';
import { newId, now } from '../utils';
import { logger } from '../logger';

export interface Actor { id: string; role: string }
/** Records a sensitive administrative action. Failure to write the log is reported but never breaks the operation. */
export async function audit(actor: Actor, action: string, entity: string, entityId: string, details: unknown = {}, ip = '') {
  try {
    await repo().insert('AdminAuditLogs', { id: newId('aud'), actorId: actor.id, actorRole: actor.role, action, entity, entityId, details, ip, createdAt: now() });
  } catch (err) {
    logger.error({ err, action }, 'failed to write audit log');
  }
}
export async function listAudit(q: { action?: string; page: number; pageSize: number }) {
  let rows = await repo().list('AdminAuditLogs');
  if (q.action) rows = rows.filter((r) => r.action.startsWith(q.action!));
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = rows.length;
  return { items: rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize), page: q.page, pageSize: q.pageSize, total };
}
