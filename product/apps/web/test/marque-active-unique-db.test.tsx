// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IdsStudios, SessionTest } from './studios-semis';

/**
 * La marque active à la connexion · relevé de #1179. Le cookie `tt_brand`
 * n'est posé qu'au premier choix d'une marque · une connexion neuve n'en a
 * pas, et la coquille comme la feuille « Tous les modules » disaient « Aucune
 * marque active » sur un espace qui n'a qu'UNE marque.
 *
 * Base réelle (pglite, migrations du dépôt), données réelles de la coquille
 * (`chargerCoquille` → le VRAI `getActiveBrand`), coquille rendue (HTML
 * serveur) puis montée au téléphone, feuille ouverte · on lit ce qui est
 * écrit à l'écran.
 *  · espace B · une seule marque, aucun cookie → son nom ;
 *  · espace A · deux marques, aucun cookie → « Aucune marque active » ;
 *  · cookie d'un autre espace → jamais honoré (ni nom, ni bascule) ;
 *  · `ur`, restreint à A1 dans l'espace A · A1 sans cookie ; un cookie sur A2
 *    (sans droit) n'est pas honoré et ne se replie pas sur A1.
 * Relecture de #1182 · un cookie PRÉSENT mais périmé (marque supprimée depuis)
 * sur un espace où il ne reste qu'une marque · aucune marque active, et une
 * écriture sans `brandId` (`disconnectShopifyAction`) refuse « Sélectionne une
 * marque active. » sans toucher la marque restante · avant le correctif, elle
 * agissait en silence sur une autre marque que celle choisie.
 * Rien n'est écrit par la lecture · ni en base, ni cookie. 0 $.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  ids: null as unknown as IdsStudios, session: null as SessionTest | null, marque: null as string | null,
  ecrits: [] as string[],
}));
vi.hoisted(() => {
  const { randomUUID: u } = require('node:crypto') as typeof import('node:crypto');
  h.ids = { wsA: u(), wsB: u(), brandA1: u(), brandA2: u(), brandB1: u(), ua: u(), uv: u(), ur: u(), ub: u() };
});

vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  const db = await pgMemoire(actual.schema as unknown as Record<string, unknown>);
  return { ...actual, db };
});
vi.mock('../lib/auth', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/auth')>()), getSession: async () => h.session }));
vi.mock('next/navigation', () => ({
  redirect: (u: string) => { throw new Error(`REDIRECT ${u}`); }, notFound: () => { throw new Error('NOT_FOUND'); },
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, back() {}, prefetch() {} }),
  useSearchParams: () => new URLSearchParams(), usePathname: () => '/dashboard', useParams: () => ({}),
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (n === 'tt_brand' && h.marque !== null ? { value: h.marque } : undefined),
    getAll: () => [], has: () => false,
    set: (n: string) => { h.ecrits.push(`set ${n}`); }, delete: (n: string) => { h.ecrits.push(`delete ${n}`); },
  }),
  headers: async () => new Headers({ 'x-tt-chemin': '/dashboard', host: 'localhost' }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {}, revalidateTag: () => {}, unstable_noStore: () => {} }));
// Les actions des surcouches montées (comme `spatial-couches-basses`) · aucune n'est appelée à l'ouverture de la feuille.
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn(async () => ({})) }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(async () => []), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn(async () => ({ ok: true, projets: [] })) }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn(), clearChatAction: vi.fn(), onboardingThreadAction: vi.fn(), clearOnboardingAction: vi.fn() }));
vi.mock('../app/actions/jarvis-conversations', () => ({ creerConversationAction: vi.fn(), renommerConversationAction: vi.fn() }));
vi.mock('../app/actions/adsmap-draft', () => ({ draftConceptAction: vi.fn() }));
vi.mock('../app/actions/studios/sources', () => ({ preparerCreation: vi.fn() }));
vi.mock('../app/actions/jarvis-veille-studio', () => ({ creerStudioDepuisJarvis: vi.fn() }));
vi.mock('../app/actions/adsmap-analyze', () => ({ analysisCoverageAction: vi.fn(async () => ({})), analyzeAssetsAction: vi.fn() }));
vi.mock('../app/actions/jarvis', () => ({ trainJarvisAction: vi.fn(), saveJarvisLearningsAction: vi.fn(), proposeJarvisRulesAction: vi.fn(), saveJarvisRulesAction: vi.fn() }));

import { randomUUID } from 'node:crypto';
import { db, schema, eq } from '@tiktrends/db';
import { semer, session } from './studios-semis';
import { nomAccessible } from './helpers/noms-accessibles';
import { chargerCoquille } from '../lib/spatial/coquille';
import { Coquille } from '../spatial/coquille/Coquille';
import { disconnectShopifyAction } from '../app/actions/connections';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 180_000 });

const ids = h.ids;
const NOM_A1 = 'Marque A1';
const NOM_B1 = 'Marque B1 secrète';

beforeAll(async () => {
  await semer(db, schema, ids);
  // Espaces déjà accueillis · la coquille ne renvoie pas vers le parcours d'accueil.
  await db.update(schema.workspaces).set({ onboardedAt: new Date() });
}, 240_000);

let telephone = false;
const restaurer: Array<() => void> = [];
beforeAll(() => {
  const mm = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: telephone && q.includes('760') && !q.includes('aspect-ratio'), // téléphone en PORTRAIT (le paysage · `spatial-hauteur-courte`)
    media: q, addEventListener: () => {}, removeEventListener: () => {}, onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  restaurer.push(() => { window.matchMedia = mm; });
});
afterAll(() => { for (const r of restaurer) r(); });

let racine: Root | null = null;
beforeEach(() => { h.session = null; h.marque = null; h.ecrits = []; telephone = false; });
afterEach(() => { act(() => racine?.unmount()); racine = null; document.body.innerHTML = ''; });

const marquesEnBase = async () => (await db.select({ id: schema.brands.id, ws: schema.brands.workspaceId, nom: schema.brands.name }).from(schema.brands)).sort((a, b) => a.id.localeCompare(b.id));

/** Ce que la coquille ÉCRIT · le bouton de marque du rail (son nom accessible) et le libellé à côté. */
async function rail() {
  const d = await chargerCoquille();
  const html = renderToStaticMarkup(<Coquille donnees={d}><div className="view" /></Coquille>);
  const bouton = /<button [^>]*id="brandsw"[^>]*>/.exec(html)?.[0] ?? '';
  return {
    nom: /aria-label="([^"]*)"/.exec(bouton)?.[1] ?? null,
    libelle: /<span class="lab"[^>]*><strong[^>]*>([^<]*)<\/strong>/.exec(html)?.[1] ?? null,
    html, d,
  };
}

/** L'entrée « Changer de marque » de la feuille « Tous les modules », coquille montée au téléphone. */
async function feuille() {
  const d = await chargerCoquille();
  telephone = true;
  const hote = document.createElement('div');
  document.body.appendChild(hote);
  await act(async () => { racine = createRoot(hote); racine.render(<Coquille donnees={d}><div className="view" /></Coquille>); });
  const plus = document.querySelector<HTMLElement>('#morebtn');
  expect(plus, '« Plus de modules » · introuvable').toBeTruthy();
  await act(async () => { plus!.click(); });
  const entree = document.querySelector<HTMLElement>('#sheet [data-ouvre-marques]');
  expect(entree, 'l’entrée « Changer de marque » de la feuille · introuvable').toBeTruthy();
  return nomAccessible(entree!);
}

describe('marque active · un espace à une seule marque, connexion neuve (aucun cookie)', () => {
  it('la coquille dit le nom de la seule marque · plus « Aucune marque »', async () => {
    h.session = session(ids, 'ub');
    const r = await rail();
    expect(r.libelle, 'une seule marque et aucun cookie · le rail dit « Aucune marque »').toBe(NOM_B1);
    expect(r.nom).toBe(`Changer de marque · ${NOM_B1}`);
    expect(r.d.marque?.id).toBe(ids.brandB1);
  });

  it('la feuille « Tous les modules » au téléphone dit son nom · plus « Aucune marque active »', async () => {
    h.session = session(ids, 'ub');
    expect(await feuille(), 'une seule marque et aucun cookie · la feuille dit « Aucune marque active »').toBe(`Changer de marque${NOM_B1}`);
  });

  it('rien n’est écrit · ni cookie posé, ni marque en base', async () => {
    h.session = session(ids, 'ub');
    const avant = await marquesEnBase();
    await rail();
    await feuille();
    expect(h.ecrits, 'la lecture de la marque active a écrit un cookie').toEqual([]);
    expect(await marquesEnBase()).toEqual(avant);
  });
});

describe('marque active · deux marques, jamais devinée', () => {
  it('espace à deux marques, aucun cookie · « Aucune marque active » reste', async () => {
    h.session = session(ids, 'ua');
    const r = await rail();
    expect(r.libelle, 'une marque devinée parmi deux').toBe('Aucune marque');
    expect(r.nom).toBe('Changer de marque');
    expect(await feuille(), 'une marque devinée parmi deux dans la feuille').toBe('Changer de marqueAucune marque active');
  });

  it('cookie valide · la marque choisie', async () => {
    h.session = session(ids, 'ua'); h.marque = ids.brandA2;
    expect((await rail()).libelle).toBe('Marque A2');
  });
});

describe('marque active · un cookie étranger n’est jamais honoré', () => {
  it('espace à deux marques, cookie sur la marque d’un autre espace · « Aucune marque active », le nom étranger n’apparaît nulle part', async () => {
    h.session = session(ids, 'ua'); h.marque = ids.brandB1;
    const r = await rail();
    expect(r.libelle, 'cookie d’un autre espace honoré').toBe('Aucune marque');
    expect(r.html.includes(NOM_B1), 'le nom d’une marque d’un autre espace est écrit dans la coquille').toBe(false);
    expect(await feuille()).toBe('Changer de marqueAucune marque active');
  });

  it('espace à une marque, cookie sur la marque d’un autre espace · aucune marque active · ni l’autre, ni un repli silencieux', async () => {
    h.session = session(ids, 'ub'); h.marque = ids.brandA1;
    const r = await rail();
    expect(r.libelle, 'cookie d’un autre espace honoré, ou repli silencieux sur la seule marque').toBe('Aucune marque');
    expect(r.html.includes(NOM_A1), 'le nom d’une marque d’un autre espace est écrit dans la coquille').toBe(false);
  });
});

describe('marque active · droits compris (restriction de marque)', () => {
  it('`ur`, restreint à A1 dans un espace à deux marques · A1 sans cookie ; un cookie sur A2 (sans droit) n’est ni honoré ni remplacé', async () => {
    h.session = session(ids, 'ur');
    expect((await rail()).libelle, 'la seule marque accessible n’est pas retenue').toBe(NOM_A1);
    h.marque = ids.brandA2;
    const r = await rail();
    expect(r.libelle, 'cookie sur une marque sans droit honoré, ou repli silencieux sur A1').toBe('Aucune marque');
  });
});

describe('marque active · un cookie périmé ne se replie jamais sur la marque restante (relecture de #1182)', () => {
  const B2 = randomUUID();
  const jetonB1 = async () => (await db.select({ t: schema.brands.shopifyToken }).from(schema.brands).where(eq(schema.brands.id, ids.brandB1)))[0]?.t;

  beforeAll(async () => {
    // L'espace B a eu deux marques · B2, choisie par l'admin (cookie), a été supprimée depuis par un autre admin.
    await db.insert(schema.brands).values({ id: B2, workspaceId: ids.wsB, name: 'Marque B2 supprimée' });
    await db.delete(schema.brands).where(eq(schema.brands.id, B2));
    await db.update(schema.brands).set({ shopifyToken: 'JETON_B1' }).where(eq(schema.brands.id, ids.brandB1));
  });

  it('cookie sur la marque supprimée · la coquille dit « Aucune marque », pas la marque restante', async () => {
    h.session = session(ids, 'ub', { role: 'admin' }); h.marque = B2;
    const r = await rail();
    expect(r.libelle, 'cookie périmé · repli silencieux sur la seule marque restante').toBe('Aucune marque');
    expect(await feuille()).toBe('Changer de marqueAucune marque active');
  });

  it('une écriture sans `brandId` (déconnecter Shopify) refuse et ne touche pas la marque restante', async () => {
    h.session = session(ids, 'ub', { role: 'admin' }); h.marque = B2;
    const r = await disconnectShopifyAction();
    expect(r, 'cookie périmé · l’action a agi sur une autre marque que celle choisie').toEqual({ error: 'Sélectionne une marque active.' });
    expect(await jetonB1(), 'la connexion Shopify de la marque restante a été retirée').toBe('JETON_B1');
  });

  it('témoin · SANS cookie (connexion neuve), la même action agit sur la seule marque · le refus ci-dessus vient bien du cookie périmé', async () => {
    h.session = session(ids, 'ub', { role: 'admin' }); h.marque = null;
    expect(await disconnectShopifyAction()).toEqual({ ok: true });
    expect(await jetonB1()).toBeNull();
  });
});
