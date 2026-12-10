import { describe, it, expect, vi, beforeAll } from 'vitest';
import type { IdsStudios, SessionTest } from './studios-semis';

/**
 * Restrictions de marque · l'Accueil (`/dashboard`) · le KPI « Créatives
 * sauvegardées ».
 *
 * Le défaut · un membre restreint à la marque A1 (`studio_member_brand_scopes`)
 * sur « Toutes les marques » (aucune marque active) voyait le nombre de
 * sauvegardes et de collections de l'espace ENTIER (`chargerAccueilV5` ·
 * marque active, sinon l'espace seul), dont celles de A2.
 *
 * Le cas réel · le sélecteur de marque lui propose A2 · le cookie `tt_brand`
 * posé sur A2 (marque interdite) donne « aucune marque active ».
 *
 * Vraie base (pglite + migrations du dépôt), VRAI `getActiveBrand`, VRAIE
 * porte (`getPorteeMarques`), VRAI chargement de l'Accueil · on lit le KPI
 * que la page reçoit. Le membre sans restriction garde EXACTEMENT son compte
 * d'avant (tout l'espace).
 */

const etat = vi.hoisted(() => ({
  ids: null as unknown as IdsStudios,
  session: null as SessionTest | null,
  /** Le cookie `tt_brand` · undefined = aucun. */
  cookie: undefined as string | undefined,
}));
vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  const u = () => randomUUID();
  etat.ids = { wsA: u(), wsB: u(), brandA1: u(), brandA2: u(), brandB1: u(), ua: u(), uv: u(), ur: u(), ub: u() };
});

vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  const db = await pgMemoire(actual.schema as unknown as Record<string, unknown>);
  return { ...actual, db };
});
vi.mock('../lib/auth', () => ({ getSession: async () => etat.session }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (k: string) => (k === 'tt_brand' && etat.cookie ? { value: etat.cookie } : undefined), getAll: () => [], has: () => false, set: () => {}, delete: () => {} }),
  headers: async () => new Headers({ host: 'localhost' }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {}, revalidateTag: () => {}, unstable_noStore: () => {}, unstable_cache: (f: unknown) => f }));
vi.mock('next/navigation', () => ({
  redirect: (u: string) => { throw new Error(`redirect ${u}`); },
  notFound: () => { throw new Error('notFound'); },
}));
vi.mock('../lib/spend-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/spend-guard')>()),
  guardedAnthropic: () => { throw new Error('aucun appel IA dans ce test'); },
}));
vi.mock('@tiktrends/integrations/src/safe-fetch', () => ({ safeFetch: async () => null }));

import { db, schema } from '@tiktrends/db';
import { session, semer } from './studios-semis';
import { chargerAccueilSpatial } from '../app/(spatial)/sp/dashboard/chargement';
import type { Session } from '../lib/auth';

const ids = etat.ids;

beforeAll(async () => {
  await semer(db, schema, ids);
  // A1 · 1 sauvegarde (collection « c-A1 ») · A2 · 2 sauvegardes (« c-A2 ») · commune · 1 sans collection.
  const sv = (brandId: string | null, ext: string, folder: string | null) => ({ workspaceId: ids.wsA, brandId, platform: 'meta', externalId: ext, snapshot: { id: ext }, folder });
  await db!.insert(schema.savedAds).values([
    sv(ids.brandA1, 'a1', 'c-A1'), sv(ids.brandA2, 'a2-1', 'c-A2'), sv(ids.brandA2, 'a2-2', 'c-A2'), sv(null, 'commun', null),
  ]);
});

/** Le KPI « Créatives sauvegardées » que la page reçoit (`cle: 'sauvegardees'`), où qu'il soit rangé. */
function kpiSauvegardes(props: unknown): { valeur: string; detail: string } | undefined {
  const vus = new Set<unknown>();
  const chercher = (x: unknown): { valeur: string; detail: string } | undefined => {
    if (!x || typeof x !== 'object' || vus.has(x)) return undefined;
    vus.add(x);
    const o = x as Record<string, unknown>;
    if (o.cle === 'sauvegardees' && typeof o.valeur === 'string') return { valeur: o.valeur, detail: String(o.detail) };
    for (const v of Object.values(o)) { const r = chercher(v); if (r) return r; }
    return undefined;
  };
  return chercher(props);
}
const charger = async () => kpiSauvegardes(await chargerAccueilSpatial(etat.session as unknown as Session, {}));

describe('Accueil · « Créatives sauvegardées »', () => {
  it('membre restreint à A1, sans marque active · A1 et les communes, jamais A2', async () => {
    etat.session = session(ids, 'ur'); etat.cookie = ids.brandA2;
    expect(await charger(), 'Accueil · les sauvegardes de A2 comptées pour un membre restreint à A1').toEqual({ valeur: '2', detail: '1 collection' });
  });
  it('membre SANS restriction, sans marque active · tout l’espace, comme avant', async () => {
    etat.session = session(ids, 'ua'); etat.cookie = undefined;
    expect(await charger()).toEqual({ valeur: '4', detail: '2 collections' });
  });
  it('membre restreint AVEC sa marque active · A1 seule, comme avant', async () => {
    etat.session = session(ids, 'ur'); etat.cookie = ids.brandA1;
    expect(await charger()).toEqual({ valeur: '1', detail: '1 collection' });
  });
});
