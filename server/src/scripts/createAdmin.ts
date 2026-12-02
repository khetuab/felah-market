import readline from 'node:readline';
import { normalizeEthiopianPhone, passwordSchema } from '@felah/shared';
import { createRepo } from '../repo';
import { setRepo, repo } from '../store';
import { hashPassword, registerUser } from '../services/auth';

/** Controlled admin creation: `npm run create-admin -- --phone 09XXXXXXXX [--role staff] [--name "Full Name"]`. Password is prompted (or ADMIN_PASSWORD env). */
const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
function ask(q: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((res) => rl.question(q, (a) => { rl.close(); res(a); }));
}
(async () => {
  const phone = normalizeEthiopianPhone(arg('phone') ?? (await ask('Phone: ')));
  if (!phone) throw new Error('Invalid Ethiopian phone number');
  const role = (arg('role') ?? 'admin') as 'admin' | 'staff';
  if (!['admin', 'staff'].includes(role)) throw new Error('role must be admin or staff');
  const password = process.env.ADMIN_PASSWORD ?? (await ask('Password (min 8, letters+digits): '));
  const pw = passwordSchema.safeParse(password);
  if (!pw.success) throw new Error(pw.error.issues[0].message);
  const r = createRepo(); await r.init(); setRepo(r);
  const existing = (await repo().list('Users', (u) => u.phone === phone))[0];
  if (existing) { await repo().update('Users', existing.id, { role, passwordHash: await hashPassword(password), status: 'active', tokenVersion: (existing.tokenVersion ?? 0) + 1 }); console.log(`Updated ${phone} -> ${role}`); }
  else { await registerUser({ phone, password, name: arg('name') ?? '' }, role); console.log(`Created ${role} ${phone}`); }
  (r as any).flush?.();
  process.exit(0);
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
