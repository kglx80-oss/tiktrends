import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { JetonEquipe } from '../lib/registre-equipe-session';

/**
 * Lot 20B · Sauvegardes · le pont Adsmap fermé DIT pourquoi.
 *
 * Mesuré avant correction (70200777) · quand `adsmapOpen` est faux (offre sans
 * Adsmap, rôle d'équipe sans la rubrique, ou aucune marque active), chaque carte
 * s'arrêtait sur son choix « Format » · aucun bouton, aucune mention d'Adsmap,
 * le geste disparaissait sans un mot. Même règle que `/veille/formats` (message
 * 60) · raison RÉELLE calculée côté serveur (`denyReason(access, Adsmap)` puis
 * marque active), texte du noyau, aucun bouton actif ni lien d'achat. On rend la
 * page RÉELLE (pglite) et on lit le HTML de chaque carte.
 *
 * Vague 3 · porté sur l'écran Spatial `/saved` (exclusif) · le pont s'appelle
 * « Préparer un test » et mène à Résultats, même calcul de la raison.
 */
const ids = vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  return { ws: randomUUID(), marque: randomUUID(), user: randomUUID(), dehors: randomUUID() };
});
// Le jeton opaque de la vraie session (suite de #1125) · posé par sessionEquipeTest.
type EquipeTest = JetonEquipe | null;
const session = vi.hoisted(() => ({ plan: 'starter' as string, role: 'member' as string, marque: true, equipe: null as EquipeTest }));

vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  const db = await pgMemoire(actual.schema as unknown as Record<string, unknown>);
  return { ...actual, db };
});
vi.mock('../lib/auth', () => ({
  getSession: async () => ({
    user: { id: ids.user, email: 'membre@agence.test', name: 'Membre' },
    workspaceId: ids.ws, workspaceName: 'Agence', role: session.role, plan: session.plan, equipe: session.equipe,
  }),
}));
vi.mock('../lib/brands', async (orig) => {
  const { porteeSansRestriction } = await import('./helpers/portee-marques');
  const active = async () => (session.marque ? { id: ids.marque, name: 'Marque', workspaceId: ids.ws } : null);
  return { ...(await orig<typeof import('../lib/brands')>()), getActiveBrand: active, getPorteeMarques: async () => porteeSansRestriction(await active()) };
});
vi.mock('next/navigation', () => ({
  redirect: (u: string) => { throw new Error('redirect ' + u); },
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(), usePathname: () => '/saved',
}));

import { db, schema } from '@tiktrends/db';
import { VERSION_FORMATS_CREATIFS } from '@tiktrends/core';
import SavedPage from '../app/(spatial)/sp/saved/page';
import { sessionEquipeTest } from './helpers/face-equipe';

beforeAll(async () => {
  await db!.insert(schema.users).values({ id: ids.user, email: 'membre@agence.test', name: 'Membre' });
  await db!.insert(schema.users).values({ id: ids.dehors, email: 'autre@ailleurs.test', name: 'Hors espace' });
  await db!.insert(schema.workspaces).values({ id: ids.ws, name: 'Agence', plan: 'starter' });
  await db!.insert(schema.workspaceMembers).values({ workspaceId: ids.ws, userId: ids.user, role: 'member' });
  await db!.insert(schema.brands).values({ id: ids.marque, workspaceId: ids.ws, name: 'Marque' });
  // Vague 4 · p1 classée par un membre de l'espace, p2 par une personne d'un autre espace (son nom n'est jamais lu).
  const classement = (auteur: string) => ({ id: 'packshot', version: VERSION_FORMATS_CREATIFS, date: '2026-10-06T10:00:00.000Z', auteur });
  for (const n of ['p1', 'p2']) {
    await db!.insert(schema.savedAds).values({ workspaceId: ids.ws, brandId: ids.marque, platform: 'meta', externalId: n, folder: n === 'p1' ? 'Hooks' : null,
      snapshot: { id: n, platform: 'meta', status: 'active', mediaType: 'image', advertiserName: 'Annonceur ' + n, formatCreatif: classement(n === 'p1' ? ids.user : ids.dehors) } });
  }
});
beforeEach(() => { session.plan = 'starter'; session.role = 'member'; session.marque = true; session.equipe = null; });

const page = async (sp: Record<string, string> = {}) => renderToStaticMarkup(await SavedPage({ searchParams: Promise.resolve(sp) }));
const nCartes = (h: string) => (h.match(/data-format-choix/g) ?? []).length;
const refus = (h: string) => [...h.matchAll(/<p data-pont-refus[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]);
const boutonsPont = (h: string) => (h.match(/<button[^>]*>(?:(?!<\/button>).)*Préparer un test(?:(?!<\/button>).)*<\/button>/g) ?? []).length;
const lienAchat = /href="[^"]*(billing|abonnement|plans|reglages|settings|upgrade|tarif)/i;

describe('Sauvegardes (Spatial) · pont Résultats fermé · la raison réelle à la place du bouton', () => {
  it('offre (Starter · droits inchangés) · « inclus dans l’offre Plus » sur chaque carte, aucun bouton, aucun lien d’achat', async () => {
    const h = await page();
    expect(nCartes(h), 'les cartes ne sont pas rendues').toBe(2);
    expect(refus(h), 'refus muet · aucune explication').toEqual(['Préparer un test dans Résultats · inclus dans l’offre Plus.', 'Préparer un test dans Résultats · inclus dans l’offre Plus.']);
    expect(boutonsPont(h), 'un bouton Adsmap est proposé à un compte sans Adsmap').toBe(0);
    // Les cartes seules · l'en-tête de la coquille garde sa pastille de crédits (lien vers les forfaits).
    expect(h.slice(h.indexOf('class="vfeed"')), 'un lien d’achat ou d’offre est proposé').not.toMatch(lienAchat);
  });

  it('rôle (équipe « membre », Adsmap hors de ses rubriques) · « réservé aux rôles… »', async () => {
    session.plan = 'business'; session.equipe = sessionEquipeTest({ role: 'membre', matrice: {}, plateformeAdmissible: true });
    const h = await page();
    expect(nCartes(h)).toBe(2);
    expect(refus(h)).toEqual(['Préparer un test dans Résultats · réservé aux rôles qui ont accès à Adsmap.', 'Préparer un test dans Résultats · réservé aux rôles qui ont accès à Adsmap.']);
    expect(boutonsPont(h)).toBe(0);
  });

  it('marque active absente (offre Plus) · « choisis d’abord une marque active »', async () => {
    session.plan = 'plus'; session.marque = false;
    const h = await page();
    expect(nCartes(h)).toBe(2);
    expect(refus(h)).toEqual(['Préparer un test dans Résultats · choisis d’abord une marque active.', 'Préparer un test dans Résultats · choisis d’abord une marque active.']);
    expect(boutonsPont(h)).toBe(0);
  });

  it('autorisé (Plus, marque active) · inchangé · un bouton actif par carte, aucune explication', async () => {
    session.plan = 'plus';
    const h = await page();
    expect(nCartes(h)).toBe(2);
    expect(boutonsPont(h), 'le bouton Adsmap a disparu du parcours autorisé').toBe(2);
    expect(h).not.toMatch(/<button[^>]*disabled[^>]*>(?:(?!<\/button>).)*Préparer un test/);
    expect(refus(h), 'une explication de refus s’affiche sur un pont ouvert').toEqual([]);
  });
});

describe('Sauvegardes (Spatial) · vague 4 · ce que l’écran Formats et les onglets V5 faisaient', () => {
  it('la provenance · classée le, par un membre de l’espace · le nom d’une personne hors espace n’est jamais lu', async () => {
    session.plan = 'plus';
    const h = await page();
    const prov = [...h.matchAll(/<small[^>]*data-provenance[^>]*>([^<]*)<\/small>/g)].map((m) => m[1]);
    expect(prov, 'la provenance n’est pas rendue').toHaveLength(2);
    expect(prov.some((x) => /^Meta · sauvegardée le \d\d\/\d\d\/\d{4} · classée le 06\/10\/2026 par Membre$/.test(x!)), prov.join(' | ')).toBe(true);
    expect(prov.some((x) => /classée le 06\/10\/2026$/.test(x!)), 'la sauvegarde classée hors espace doit rester sans nom').toBe(true);
    expect(h).not.toContain('Hors espace');
  });
  it('les filtres de départ viennent de l’adresse · format et tri', async () => {
    session.plan = 'plus';
    const h = await page({ format: 'packshot', tri: 'duree' });
    expect(h).toMatch(/<option value="packshot" selected="">/);
    expect(h).toMatch(/<option value="duree" selected="">/);
  });
  it('les anciens onglets mènent à leur destination Spatial', async () => {
    await expect(page({ onglet: 'marques' })).rejects.toThrow('redirect /radar');
    await expect(page({ onglet: 'nouveautes' })).rejects.toThrow('redirect /veille?vue=suivies');
  });
});
