import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import { useMe } from './auth';

export interface CartItem { productId: string; quantity: number }
const KEY = 'fm_cart';

/** Pure helpers (unit tested). */
export const clampQty = (q: number, max?: number) => Math.max(1, Math.min(99, max !== undefined ? Math.min(q, Math.max(1, max)) : q));
export function addItem(items: CartItem[], productId: string, qty: number, max?: number): CartItem[] {
  const found = items.find((i) => i.productId === productId);
  if (found) return items.map((i) => (i.productId === productId ? { ...i, quantity: clampQty(i.quantity + qty, max) } : i));
  return [...items, { productId, quantity: clampQty(qty, max) }];
}
export function mergeCarts(a: CartItem[], b: CartItem[]): CartItem[] {
  const m = new Map<string, number>();
  for (const i of [...a, ...b]) m.set(i.productId, Math.max(m.get(i.productId) ?? 0, i.quantity));
  return [...m].map(([productId, quantity]) => ({ productId, quantity }));
}
const load = (): CartItem[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };

interface CartCtx { items: CartItem[]; count: number; add: (id: string, qty?: number, max?: number) => void; setQty: (id: string, q: number, max?: number) => void; remove: (id: string) => void; clear: () => void }
const Ctx = createContext<CartCtx | null>(null);
export const useCart = () => { const c = useContext(Ctx); if (!c) throw new Error('useCart outside CartProvider'); return c; };

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load);
  const { user } = useMe();
  const synced = useRef<string | null>(null);

  useEffect(() => { // pull the saved server cart once per login and merge it with the local one
    if (!user) { synced.current = null; return; }
    if (synced.current === user.id) return;
    synced.current = user.id;
    api.get<{ items: CartItem[] }>('/cart').then((c) => setItems((cur) => mergeCarts(cur, c.items))).catch(() => {});
  }, [user]);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items));
    if (!user || synced.current !== user.id) return;
    const t = setTimeout(() => { api.put('/cart', { items }).catch(() => {}); }, 800);
    return () => clearTimeout(t);
  }, [items, user]);

  const add = useCallback((id: string, qty = 1, max?: number) => setItems((c) => addItem(c, id, qty, max)), []);
  const setQty = useCallback((id: string, q: number, max?: number) => setItems((c) => c.map((i) => (i.productId === id ? { ...i, quantity: clampQty(q, max) } : i))), []);
  const remove = useCallback((id: string) => setItems((c) => c.filter((i) => i.productId !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  const value = useMemo(() => ({ items, count: items.reduce((n, i) => n + i.quantity, 0), add, setQty, remove, clear }), [items, add, setQty, remove, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
