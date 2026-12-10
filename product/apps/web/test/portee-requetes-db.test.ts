import { describe, it, expect, vi, beforeAll } from 'vitest';
import type { IdsStudios, SessionTest } from './studios-semis';

/**
 * La porte des marques ne coûte AUCUNE requête de plus que sur main (70d18562)
 * · hors rendu (action, route), là où `cache` ne mémorise rien.
 *
 * Le défaut évité · la première version de la consolidation faisait relayer
 * `getMarquesAtteignables` par `getPorteeMarques` · hors rendu, ses lectures
 * repartaient en base · +1 requête pour un membre libre, +2 pour un membre
 * restreint, à CHAQUE action de la Veille (`saveAd`, `classerFormatSauvegarde`,
 * `followBrand`, `unfollowBrand`), à `assets.ts` et à l'archive avec dossiers.
 * Désormais, `getPorteeMarques` calcule ses atteignables par
 * `atteignablesDepuis` sur les lectures qu'il a déjà faites.
 *
 * On COMPTE les requêtes envoyées à la vraie base (pglite + migrations du
 * dépôt), au client lui-même · le résultat, pas la lecture du code. Mesuré
 * (requêtes par appel, membre libre `ua` / restreint `ur`) ·
 *
 * | appel                                   | main  | 23b6c209 | ici   |
 * | --------------------------------------- | ----- | -------- | ----- |
 * | `getPorteeMarques`                      | 4 / 4 | 5 / 6    | 4 / 4 |
 * | `getMarquesAtteignables`                | 1 / 2 | 1 / 2    | 1 / 2 |
 * | `unfollowBrand` (rien à retirer)        | 5 / 6 | 6 / 8    | 5 / 6 |
 *
 * Mesuré le 2026-12-10 en remplaçant `lib/brands.ts`, `lib/portee-identifiant.ts`
 * et `lib/portee-socle.ts` par leur version de chaque colonne. Et la même
 * VALEUR par les deux portes, pour les deux membres.
 */

const etat = vi.hoisted(() => ({
  ids: null as unknown as IdsStudios,
  session: null as SessionTest | null,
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
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {}, unstable_cache: (f: unknown) => f }));

import { db, schema } from '@tiktrends/db';
import { session, semer } from './studios-semis';
import { getPorteeMarques } from '../lib/brands';
import { getMarquesAtteignables } from '../lib/portee-identifiant';
import { unfollowBrand } from '../app/actions/inspo';

const ids = etat.ids;

/** Le nombre de requêtes envoyées au client pglite pendant `f`. */
async function compter<T>(f: () => Promise<T>): Promise<{ n: number; r: T }> {
  const client = (db as unknown as { session: { client: { query: (...a: unknown[]) => unknown } } }).session.client;
  const espion = vi.spyOn(client, 'query');
  try {
    const r = await f();
    return { n: espion.mock.calls.length, r };
  } finally {
    espion.mockRestore();
  }
}

beforeAll(async () => {
  await semer(db, schema, ids);
});

describe('porte des marques · hors rendu, aucune requête de plus que sur main', () => {
  it('la mesure voit bien les requêtes (la garde ne compte pas dans le vide)', async () => {
    const { n } = await compter(() => db!.select({ id: schema.brands.id }).from(schema.brands));
    expect(n).toBe(1);
  });

  it('`getPorteeMarques` · 4 requêtes, membre libre ou restreint (main · 4 / 4)', async () => {
    const libre = await compter(() => getPorteeMarques(ids.wsA, ids.ua));
    const restreint = await compter(() => getPorteeMarques(ids.wsA, ids.ur));
    expect([libre.n, restreint.n], '`getPorteeMarques` relit la base pour ses atteignables · calculer sur les lectures déjà faites (`atteignablesDepuis`)').toEqual([4, 4]);
  });

  it('`getMarquesAtteignables` · 1 requête pour un membre libre, 2 pour un restreint', async () => {
    const libre = await compter(() => getMarquesAtteignables(ids.wsA, ids.ua));
    const restreint = await compter(() => getMarquesAtteignables(ids.wsA, ids.ur));
    expect([libre.n, restreint.n]).toEqual([1, 2]);
  });

  it('une action de la Veille (`unfollowBrand`) · 5 / 6 requêtes, comme sur main', async () => {
    etat.session = session(ids, 'ua');
    const libre = await compter(() => unfollowBrand({ platform: 'meta', name: 'Jamais-suivie' }));
    etat.session = session(ids, 'ur');
    const restreint = await compter(() => unfollowBrand({ platform: 'meta', name: 'Jamais-suivie' }));
    expect(libre.r).toEqual({ ok: true });
    expect(restreint.r).toEqual({ ok: true });
    expect([libre.n, restreint.n], 'l’action paie des lectures de plus pour la portée de marque').toEqual([5, 6]);
  });

  it('les deux portes rendent la MÊME valeur · libre `toutes`, restreint ses marques', async () => {
    const libre = [(await getPorteeMarques(ids.wsA, ids.ua)).atteignables, await getMarquesAtteignables(ids.wsA, ids.ua)];
    const restreint = [(await getPorteeMarques(ids.wsA, ids.ur)).atteignables, await getMarquesAtteignables(ids.wsA, ids.ur)];
    expect(libre).toEqual(['toutes', 'toutes']);
    expect(restreint).toEqual([[ids.brandA1], [ids.brandA1]]);
  });
});
