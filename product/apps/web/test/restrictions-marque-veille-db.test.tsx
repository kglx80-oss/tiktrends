import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { and, eq } from 'drizzle-orm';
import type { IdsStudios, SessionTest } from './studios-semis';

/**
 * Restrictions de marque · Veille (sauvegardes, marques suivies, Tendances) et
 * actions d'écriture sur une sauvegarde (`app/actions/inspo`).
 *
 * Le défaut · un membre restreint à la marque A1 (`studio_member_brand_scopes`)
 * sur « Toutes les marques » (aucune marque active) lisait l'espace ENTIER ·
 * `/saved`, `/radar`, `/veille`, `/veille/scale`, `/veille/formats`,
 * `/veille/tendances` filtraient sur la marque active, sinon sur l'espace seul.
 * Il voyait les sauvegardes et les suivis de A2 et pouvait les ranger, les
 * annoter, les classer ou les SUPPRIMER (`gardeEcritureSauvegarde` · `ici` =
 * l'espace entier sans marque active).
 *
 * Le cas réel · le sélecteur de marque lui propose A2 · le cookie `tt_brand`
 * posé sur A2 (marque interdite) donne « aucune marque active ».
 *
 * Vraie base (pglite + migrations du dépôt), VRAI `getActiveBrand` et VRAIE
 * porte (`getPorteeMarques`), VRAIES pages et actions. On lit ce qui SORT ·
 * le HTML, les lignes en base après l'appel. Le membre sans restriction garde
 * EXACTEMENT ce qu'il voyait (tout l'espace).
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
  cookies: async () => ({ get: (k: string) => (k === 'tt_brand' && etat.cookie ? { value: etat.cookie } : undefined), set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {}, unstable_cache: (f: unknown) => f }));
vi.mock('next/navigation', () => ({
  redirect: (u: string) => { throw new Error(`redirect ${u}`); },
  notFound: () => { throw new Error('notFound'); },
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }), usePathname: () => '/saved', useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../lib/spend-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/spend-guard')>()),
  guardedAnthropic: () => { throw new Error('aucun appel IA dans ce test'); },
}));
vi.mock('@tiktrends/integrations/src/safe-fetch', () => ({ safeFetch: async () => null }));

import { db, schema } from '@tiktrends/db';
import { session, semer } from './studios-semis';
import { classerFormatSauvegarde, followBrand, lireSauvegardeVeille, majSauvegarde, saveAd, setSavedAdFolder, unfollowBrand, unsaveAd } from '../app/actions/inspo';
import { getPorteeMarques } from '../lib/brands';
import { lireSauvegardes, lireSuivis } from '../app/(spatial)/sp/veille/formats/donnees';
import SauvegardesSpatiales from '../app/(spatial)/sp/saved/page';
import RadarSpatial from '../app/(spatial)/sp/radar/page';
import TendancesSpatial from '../app/(spatial)/sp/veille/tendances/page';
import VeilleSpatiale from '../app/(spatial)/sp/veille/page';
import { FournisseurSpatial } from '../spatial/coquille/contexte';
import type { InspoAd } from '@tiktrends/integrations';

const ids = etat.ids;
const snap = (ext: string, annonceur: string) => ({ id: ext, platform: 'meta', status: 'active', mediaType: 'image', advertiserName: annonceur, daysRunning: 12 }) as unknown as InspoAd;
/** Une sauvegarde par marque (A1 permise, A2 interdite à `ur`) et une commune (`brand_id` nul). */
const SAUVEGARDES = [
  { ext: 'sv-a1', brandId: () => ids.brandA1, annonceur: 'Annonceur-de-A1', dossier: 'Collection-de-A1' },
  { ext: 'sv-a2', brandId: () => ids.brandA2, annonceur: 'Annonceur-de-A2', dossier: 'Collection-de-A2' },
  { ext: 'sv-commun', brandId: () => null, annonceur: 'Annonceur-commun', dossier: 'Collection-commune' },
] as const;

/** La marque suivie `nom` de l'espace A et le nombre de ses nouveautés relevées (`brand_tracker_events`). */
const suivi = async (nom: string) => {
  const [f] = await db!.select().from(schema.followedBrands)
    .where(and(eq(schema.followedBrands.workspaceId, ids.wsA), eq(schema.followedBrands.platform, 'meta'), eq(schema.followedBrands.name, nom)));
  const ev = f ? await db!.select({ id: schema.brandTrackerEvents.id }).from(schema.brandTrackerEvents).where(eq(schema.brandTrackerEvents.followedBrandId, f.id)) : [];
  return f ? { brandId: f.brandId, events: ev.length } : undefined;
};
const SUIVIE_AILLEURS = 'Marque suivie pour une autre marque de l’espace · elle n’apparaît pas dans ton Radar.';

const ligne = async (ext: string) => (await db!.select().from(schema.savedAds)
  .where(and(eq(schema.savedAds.workspaceId, ids.wsA), eq(schema.savedAds.platform, 'meta'), eq(schema.savedAds.externalId, ext))))[0];

beforeAll(async () => {
  await semer(db, schema, ids);
  const suivis = await db!.insert(schema.followedBrands).values([
    { workspaceId: ids.wsA, brandId: ids.brandA1, platform: 'meta', name: 'Suivi-de-A1' },
    { workspaceId: ids.wsA, brandId: ids.brandA2, platform: 'meta', name: 'Suivi-de-A2' },
    { workspaceId: ids.wsA, brandId: null, platform: 'meta', name: 'Suivi-commun' },
  ]).returning({ id: schema.followedBrands.id, name: schema.followedBrands.name });
  // `/veille?vue=suivies` · les nouvelles pubs relevées chez chaque marque suivie.
  await db!.insert(schema.brandTrackerEvents).values(suivis.map((f) => ({
    workspaceId: ids.wsA, followedBrandId: f.id, platform: 'meta', advertiserName: f.name,
    snapshot: snap('ev-' + f.name, 'Nouveaute-' + f.name),
  })));
  // Tendances · les créas du marché comptées par plateforme (« n annonces lues · 90 j »).
  const crea = (brandId: string | null, ext: string) => ({ workspaceId: ids.wsA, brandId, platform: 'meta', externalId: ext, advertiser: 'X ' + ext, daysRunning: 3 });
  await db!.insert(schema.marketCreatives).values([crea(ids.brandA1, 'mc-a1'), crea(ids.brandA2, 'mc-a2-1'), crea(ids.brandA2, 'mc-a2-2'), crea(null, 'mc-commun')]);
});
beforeEach(async () => {
  // Chaque test repart des trois sauvegardes intactes (dossier, note, classement).
  for (const x of SAUVEGARDES) {
    await db!.insert(schema.savedAds).values({ workspaceId: ids.wsA, brandId: x.brandId(), platform: 'meta', externalId: x.ext, snapshot: snap(x.ext, x.annonceur), folder: x.dossier, note: null })
      .onConflictDoUpdate({ target: [schema.savedAds.workspaceId, schema.savedAds.platform, schema.savedAds.externalId], set: { brandId: x.brandId(), folder: x.dossier, note: null, snapshot: snap(x.ext, x.annonceur) } });
  }
});

/** `ur` · restreint à A1, cookie sur A2 (proposée par le sélecteur) · aucune marque active. */
const restreintSansMarque = () => { etat.session = session(ids, 'ur'); etat.cookie = ids.brandA2; };
/** `ua` · aucune restriction, aucun cookie, deux marques · aucune marque active (« Toutes les marques »). */
const libreSansMarque = () => { etat.session = session(ids, 'ua'); etat.cookie = undefined; };

const contexte = { utilisateur: { nom: 'R', initiales: 'R', email: 'ur@studios.test', role: 'Membre' }, credits: { solde: 0, dotation: 0, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {} };
const rendre = async (page: Promise<React.ReactElement>) => renderToStaticMarkup(<FournisseurSpatial value={contexte}>{await page}</FournisseurSpatial>);
const pageSauvegardes = () => rendre(SauvegardesSpatiales({ searchParams: Promise.resolve({}) }));
const pageRadar = () => rendre(RadarSpatial());
const pageTendances = () => rendre(TendancesSpatial());
const pageSuivies = () => rendre(VeilleSpatiale({ searchParams: Promise.resolve({ vue: 'suivies' }) }));
/** Le détail de la source Meta de Tendances (« n annonces lues · 90 j »). */
const lusMeta = (html: string) => /(\d+) annonces? lues? · 90 j/.exec(html)?.[1];

describe('membre restreint à A1, sans marque active · lectures de la Veille', () => {
  it('page /saved · les sauvegardes de A1 et les communes, jamais celles de A2', async () => {
    restreintSansMarque();
    const html = await pageSauvegardes();
    for (const nom of ['Annonceur-de-A1', 'Annonceur-commun']) expect(html, `/saved · « ${nom} » (A1 ou commune) n’est plus rendue`).toContain(nom);
    expect(html, '/saved · une sauvegarde de A2 rendue à un membre restreint à A1').not.toContain('Annonceur-de-A2');
    expect(html, '/saved · la collection de A2 nommée à un membre restreint à A1').not.toContain('Collection-de-A2');
  });

  it('page /radar · les marques suivies de A1 et les communes, jamais celles de A2', async () => {
    restreintSansMarque();
    const html = await pageRadar();
    for (const nom of ['Suivi-de-A1', 'Suivi-commun']) expect(html, `/radar · « ${nom} » n’est plus rendu`).toContain(nom);
    expect(html, '/radar · une marque suivie de A2 rendue à un membre restreint à A1').not.toContain('Suivi-de-A2');
  });

  it('page /veille?vue=suivies · les nouvelles pubs des marques suivies de A1 et communes, jamais de A2', async () => {
    restreintSansMarque();
    const html = await pageSuivies();
    for (const nom of ['Nouveaute-Suivi-de-A1', 'Nouveaute-Suivi-commun']) expect(html, `/veille suivies · « ${nom} » n’est plus rendue`).toContain(nom);
    expect(html, '/veille suivies · une pub d’une marque suivie par A2 rendue à un membre restreint à A1').not.toContain('Nouveaute-Suivi-de-A2');
  });

  it('formats · `lireSauvegardes` et `lireSuivis` (formats, format, tendances) · rien de A2', async () => {
    restreintSansMarque();
    const s = etat.session!;
    const p = await getPorteeMarques(s.workspaceId, s.user.id);
    const annonces = (await lireSauvegardes(s as never, p)).map((a) => a.ad.advertiserName).sort();
    expect(annonces, 'formats · une sauvegarde de A2 lue pour un membre restreint à A1').toEqual(['Annonceur-commun', 'Annonceur-de-A1']);
    expect([...(await lireSuivis(s as never, p))].sort(), 'formats · un suivi de A2 lu pour un membre restreint à A1').toEqual(['meta:Suivi-commun', 'meta:Suivi-de-A1']);
  });

  it('page /veille/tendances · les créas du marché de A1 et communes seulement', async () => {
    restreintSansMarque();
    expect(lusMeta(await pageTendances()), 'tendances · les créas du marché de A2 comptées pour un membre restreint à A1').toBe('2');
  });

  it('la pop-up « Sauvegarder » sur une pub de A2 · « pas encore gardée », sans collection de A2', async () => {
    restreintSansMarque();
    const r = await lireSauvegardeVeille({ platform: 'meta', externalId: 'sv-a2' });
    if (!r.ok) throw new Error(r.error);
    expect(r.sauvee, 'pop-up · une sauvegarde de A2 lue par un membre restreint à A1').toBe(false);
    expect(r.collections, 'pop-up · les collections de A2 proposées à un membre restreint à A1').not.toContain('Collection-de-A2');
    expect(r.collections).toEqual(expect.arrayContaining(['Collection-de-A1', 'Collection-commune']));
  });
});

describe('membre restreint à A1, sans marque active · écritures sur une sauvegarde de A2 refusées, aucun effet', () => {
  it('unsaveAd · la sauvegarde de A2 n’est pas supprimée', async () => {
    restreintSansMarque();
    const r = await unsaveAd({ platform: 'meta', externalId: 'sv-a2' });
    expect(await ligne('sv-a2'), 'unsaveAd · un membre restreint à A1 a SUPPRIMÉ une sauvegarde de A2').toBeDefined();
    expect(r.ok, 'unsaveAd · « retirée » répondu alors que la sauvegarde de A2 est toujours là').toBe(false);
  });
  it('setSavedAdFolder · la sauvegarde de A2 n’est pas déplacée', async () => {
    restreintSansMarque();
    const r = await setSavedAdFolder({ platform: 'meta', externalId: 'sv-a2', folder: 'Piraté' });
    expect((await ligne('sv-a2'))!.folder, 'setSavedAdFolder · un membre restreint à A1 a déplacé une sauvegarde de A2').toBe('Collection-de-A2');
    expect(r.ok).toBe(false);
  });
  it('majSauvegarde · la note de A2 n’est pas écrite', async () => {
    restreintSansMarque();
    const r = await majSauvegarde({ platform: 'meta', externalId: 'sv-a2', note: 'piratée' });
    expect((await ligne('sv-a2'))!.note, 'majSauvegarde · un membre restreint à A1 a annoté une sauvegarde de A2').toBeNull();
    expect(r.ok).toBe(false);
  });
  it('classerFormatSauvegarde · la sauvegarde de A2 n’est pas classée', async () => {
    restreintSansMarque();
    const r = await classerFormatSauvegarde({ platform: 'meta', externalId: 'sv-a2', format: 'packshot' });
    expect((await ligne('sv-a2'))!.snapshot, 'classerFormatSauvegarde · un membre restreint à A1 a classé une sauvegarde de A2').not.toHaveProperty('formatCreatif');
    expect(r.ok).toBe(false);
  });
  it('saveAd · re-sauvegarder une pub gardée pour A2 · refus honnête, la note de A2 n’est pas écrite', async () => {
    restreintSansMarque();
    const r = await saveAd({ platform: 'meta', externalId: 'sv-a2', snapshot: snap('sv-a2', 'Annonceur-de-A2'), note: 'piratée' });
    expect((await ligne('sv-a2'))!.note, 'saveAd · un membre restreint à A1 a annoté une sauvegarde de A2').toBeNull();
    expect(r, 'saveAd · faux succès sur une sauvegarde de A2 (invisible pour un membre restreint à A1)').toEqual({ ok: false, error: 'Annonce déjà sauvegardée pour une autre marque de l’espace · elle n’apparaît pas dans tes sauvegardes.' });
  });
  it('unfollowBrand · le suivi de A2 et ses nouveautés restent en base, refus dit', async () => {
    restreintSansMarque();
    const r = await unfollowBrand({ platform: 'meta', name: 'Suivi-de-A2' });
    expect(await suivi('Suivi-de-A2'), 'unfollowBrand · un membre restreint à A1 a SUPPRIMÉ le suivi de A2 (et ses nouveautés en cascade)').toEqual({ brandId: ids.brandA2, events: 1 });
    expect(r, 'unfollowBrand · « retirée » répondu alors que le suivi de A2 est toujours là').toEqual({ ok: false, error: SUIVIE_AILLEURS });
  });
  it('unfollowBrand · même AVEC sa marque A1 active, le suivi de A2 n’est pas atteint', async () => {
    etat.session = session(ids, 'ur'); etat.cookie = ids.brandA1;
    const r = await unfollowBrand({ platform: 'meta', name: 'Suivi-de-A2' });
    expect(await suivi('Suivi-de-A2'), 'unfollowBrand · depuis A1 active, un membre restreint à A1 a supprimé le suivi de A2').toEqual({ brandId: ids.brandA2, events: 1 });
    expect(r.ok, 'unfollowBrand · depuis A1 active, « retirée » répondu alors que le suivi de A2 est toujours là').toBe(false);
  });
  it('followBrand · une marque déjà suivie pour A2 · refus honnête, pas de faux « ajoutée »', async () => {
    restreintSansMarque();
    const r = await followBrand({ platform: 'meta', name: 'Suivi-de-A2' });
    expect(r, 'followBrand · faux succès sur un suivi de A2 (invisible pour un membre restreint à A1)').toEqual({ ok: false, error: SUIVIE_AILLEURS });
    expect(await suivi('Suivi-de-A2')).toEqual({ brandId: ids.brandA2, events: 1 });
  });
  it('followBrand · une marque neuve · un suivi COMMUN (aucune marque active), retiré ensuite', async () => {
    restreintSansMarque();
    expect(await followBrand({ platform: 'meta', name: 'Neuve-ur' })).toEqual({ ok: true });
    expect(await suivi('Neuve-ur')).toEqual({ brandId: null, events: 0 });
    expect(await followBrand({ platform: 'meta', name: 'Neuve-ur' }), 'followBrand · re-suivre son propre suivi commun · oui (idempotent)').toEqual({ ok: true });
    expect(await unfollowBrand({ platform: 'meta', name: 'Neuve-ur' })).toEqual({ ok: true });
    expect(await suivi('Neuve-ur')).toBeUndefined();
  });
  it('saveAd · une pub neuve · une sauvegarde COMMUNE (aucune marque active)', async () => {
    restreintSansMarque();
    expect(await saveAd({ platform: 'meta', externalId: 'sv-neuve-ur', snapshot: snap('sv-neuve-ur', 'Neuve') })).toEqual({ ok: true });
    expect((await ligne('sv-neuve-ur'))!.brandId, 'saveAd · une pub neuve d’un membre restreint sans marque active doit être commune').toBeNull();
    await db!.delete(schema.savedAds).where(eq(schema.savedAds.externalId, 'sv-neuve-ur'));
  });
  it('classerFormatSauvegarde · une sauvegarde de A1 se classe', async () => {
    restreintSansMarque();
    const r = await classerFormatSauvegarde({ platform: 'meta', externalId: 'sv-a1', format: 'packshot' });
    expect(r.ok, 'classerFormatSauvegarde · un membre restreint ne peut plus classer une sauvegarde de SA marque').toBe(true);
    expect(((await ligne('sv-a1'))!.snapshot as { formatCreatif?: { id: string } }).formatCreatif?.id).toBe('packshot');
  });
  it('ses propres sauvegardes (A1, commune) · rangées et retirées comme avant', async () => {
    restreintSansMarque();
    expect(await setSavedAdFolder({ platform: 'meta', externalId: 'sv-a1', folder: 'Rangée' })).toEqual({ ok: true });
    expect((await ligne('sv-a1'))!.folder).toBe('Rangée');
    expect(await unsaveAd({ platform: 'meta', externalId: 'sv-commun' })).toEqual({ ok: true });
    expect(await ligne('sv-commun')).toBeUndefined();
  });
});

describe('membre SANS restriction, sans marque active · exactement comme avant (tout l’espace)', () => {
  it('pages /saved et /radar · les deux marques', async () => {
    libreSansMarque();
    const saved = await pageSauvegardes();
    for (const nom of ['Annonceur-de-A1', 'Annonceur-de-A2', 'Annonceur-commun']) expect(saved).toContain(nom);
    const radar = await pageRadar();
    for (const nom of ['Suivi-de-A1', 'Suivi-de-A2', 'Suivi-commun']) expect(radar).toContain(nom);
    const suivies = await pageSuivies();
    for (const nom of ['Nouveaute-Suivi-de-A1', 'Nouveaute-Suivi-de-A2', 'Nouveaute-Suivi-commun']) expect(suivies).toContain(nom);
  });
  it('suivre et ne plus suivre · la marque suivie de A2 comme avant (re-suivre oui, retirer supprime)', async () => {
    libreSansMarque();
    expect(await followBrand({ platform: 'meta', name: 'Suivi-de-A2' }), 'followBrand · un membre libre refusé sur un suivi existant').toEqual({ ok: true });
    // Avec SA marque A1 active, un membre libre retirait déjà le suivi de toute marque de l'espace · inchangé.
    etat.cookie = ids.brandA1;
    expect(await unfollowBrand({ platform: 'meta', name: 'Suivi-de-A2' }), 'unfollowBrand · un membre libre, marque A1 active, ne retire plus le suivi de A2 (sémantique changée)').toEqual({ ok: true });
    expect(await suivi('Suivi-de-A2'), 'unfollowBrand · un membre libre ne retire plus le suivi de A2').toBeUndefined();
    // Remis en place pour les tests suivants (même ligne, mêmes nouveautés).
    const [f] = await db!.insert(schema.followedBrands).values({ workspaceId: ids.wsA, brandId: ids.brandA2, platform: 'meta', name: 'Suivi-de-A2' }).returning({ id: schema.followedBrands.id });
    await db!.insert(schema.brandTrackerEvents).values({ workspaceId: ids.wsA, followedBrandId: f!.id, platform: 'meta', advertiserName: 'Suivi-de-A2', snapshot: snap('ev-Suivi-de-A2', 'Nouveaute-Suivi-de-A2') });
  });
  it('tendances · toutes les créas du marché', async () => {
    libreSansMarque();
    expect(lusMeta(await pageTendances())).toBe('4');
  });
  it('écritures · une sauvegarde de A2 se range et s’annote, comme avant', async () => {
    libreSansMarque();
    expect(await setSavedAdFolder({ platform: 'meta', externalId: 'sv-a2', folder: 'Tous' })).toEqual({ ok: true });
    expect((await ligne('sv-a2'))!.folder).toBe('Tous');
    expect((await majSauvegarde({ platform: 'meta', externalId: 'sv-a2', note: 'ok' })).ok).toBe(true);
    expect((await ligne('sv-a2'))!.note).toBe('ok');
  });
});

describe('membre restreint AVEC sa marque active · inchangé (A1 seule)', () => {
  it('page /saved', async () => {
    etat.session = session(ids, 'ur'); etat.cookie = ids.brandA1;
    const html = await pageSauvegardes();
    expect(html).toContain('Annonceur-de-A1');
    expect(html).not.toContain('Annonceur-de-A2');
    expect(html).not.toContain('Annonceur-commun');
  });
});
