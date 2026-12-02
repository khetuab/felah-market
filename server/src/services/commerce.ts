import { repo } from '../store';
import { AppError, newId, notFound } from '../utils';
import type { Row } from '../repo/base';

/* ------------------------------ addresses ------------------------------ */
export const listAddresses = async (userId: string) =>
  (await repo().list('Addresses', (a) => a.userId === userId)).sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.createdAt.localeCompare(b.createdAt));

async function validZone(zoneId: string) {
  const z = await repo().get('DeliveryZones', zoneId);
  if (!z) throw new AppError(422, 'validation_failed', 'Unknown delivery area', { zoneId: 'validation.unknown_zone' });
}
async function clearDefaults(userId: string, exceptId?: string) {
  for (const a of await repo().list('Addresses', (x) => x.userId === userId && x.isDefault && x.id !== exceptId)) await repo().update('Addresses', a.id, { isDefault: false });
}
export async function createAddress(userId: string, input: Row) {
  await validZone(input.zoneId);
  return repo().lock(async () => {
    const first = (await repo().list('Addresses', (a) => a.userId === userId)).length === 0;
    const isDefault = first || input.isDefault;
    const row = await repo().insert('Addresses', { ...input, isDefault, id: newId('adr'), userId });
    if (isDefault) await clearDefaults(userId, row.id);
    return row;
  });
}
export async function updateAddress(userId: string, id: string, input: Row) {
  await validZone(input.zoneId);
  return repo().lock(async () => {
    const a = await repo().get('Addresses', id);
    if (!a || a.userId !== userId) throw notFound('address');
    const row = await repo().update('Addresses', id, input);
    if (input.isDefault) await clearDefaults(userId, id);
    return row;
  });
}
export async function deleteAddress(userId: string, id: string) {
  await repo().lock(async () => {
    const a = await repo().get('Addresses', id);
    if (!a || a.userId !== userId) throw notFound('address');
    await repo().remove('Addresses', id);
  });
}

/* --------------------------------- cart --------------------------------- */
export async function getCart(userId: string) {
  const c = await repo().get('Carts', userId);
  return { items: (c?.items ?? []) as { productId: string; quantity: number }[] };
}
export async function saveCart(userId: string, items: { productId: string; quantity: number }[]) {
  const existing = await repo().get('Carts', userId);
  if (existing) await repo().update('Carts', userId, { items });
  else await repo().insert('Carts', { id: userId, items });
  return { items };
}

/* ------------------------- generic admin CRUD helpers ------------------------- */
export async function listZones(all: boolean) {
  return (await repo().list('DeliveryZones', (z) => all || z.active)).sort((a, b) => a.nameEn.localeCompare(b.nameEn));
}
