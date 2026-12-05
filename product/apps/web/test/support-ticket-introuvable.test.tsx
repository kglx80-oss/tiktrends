import { describe, expect, it, vi } from 'vitest';

/**
 * `/support/<id>` · relecture de #1191. `tickets.id` est un uuid · sur main,
 * `/support/abc` envoyait `abc` à Postgres, qui levait (« invalid input syntax
 * for type uuid ») · la page finissait en 500 (`sp/error.tsx`) au lieu de la
 * page introuvable. On APPELLE la page · un id qui n'est pas un uuid doit
 * donner `notFound()` sans toucher la base ; un uuid inconnu, la requête puis
 * `notFound()`.
 */
const base = vi.hoisted(() => ({ requetes: 0, id: '' }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NOT_FOUND'); },
  redirect: (u: string) => { throw new Error(`REDIRECT ${u}`); },
}));
vi.mock('../lib/auth', () => ({ getSession: async () => ({ role: 'owner', workspaceId: 'w1', user: { id: 'u1' } }) }));
vi.mock('../app/actions/support', () => ({ replyTicketAction: vi.fn(), setTicketStatusAction: vi.fn() }));
vi.mock('@tiktrends/db', () => {
  // Comme Postgres · un uuid malformé fait lever la requête ; un uuid bien formé et inconnu rend zéro ligne.
  const chaine = (): Record<string, unknown> => {
    const c: Record<string, unknown> = {};
    Object.assign(c, { from: () => c, where: () => c, orderBy: async () => [], limit: async () => { base.requetes++; if (!/^[0-9a-f-]{36}$/i.test(base.id)) throw new Error(`invalid input syntax for type uuid: "${base.id}"`); return []; } });
    return c;
  };
  return { db: { select: () => chaine() }, schema: { tickets: { id: 'id', workspaceId: 'w' }, ticketMessages: { ticketId: 't', createdAt: 'c' } } };
});
vi.mock('drizzle-orm', () => ({ and: () => null, asc: () => null, eq: (c: unknown, v: unknown) => { if (c === 'id') base.id = String(v); return null; } }));

const { default: TicketSpatial } = await import('../app/(spatial)/sp/support/[id]/page');
const ouvrir = (id: string) => TicketSpatial({ params: Promise.resolve({ id }) });

describe('/support/<id> · un identifiant qui n’est pas un uuid est introuvable, jamais une 500', () => {
  it('« abc » · page introuvable, sans requête vers la base', async () => {
    base.requetes = 0;
    await expect(ouvrir('abc'), '`/support/abc` lève Postgres (500) au lieu de la page introuvable').rejects.toThrow('NOT_FOUND');
    expect(base.requetes, 'un id malformé part encore vers Postgres').toBe(0);
  });

  it('un uuid inconnu · la base est lue, puis page introuvable', async () => {
    base.requetes = 0;
    await expect(ouvrir('00000000-0000-4000-8000-000000000000')).rejects.toThrow('NOT_FOUND');
    expect(base.requetes, 'un uuid bien formé doit être cherché').toBe(1);
  });
});
