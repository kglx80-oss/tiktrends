import { describe, it, expect, vi, beforeAll } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IdsStudios, SessionTest } from './studios-semis';

/**
 * Restrictions de marque · Bibliothèque, créations historiques et archive.
 *
 * Le défaut · un membre restreint à la marque A1 (`studio_member_brand_scopes`)
 * sur « Toutes les marques » (aucune marque active) lisait l'espace ENTIER ·
 * `listAssets`, la page `/assets` (fenêtre, comptes, dossiers, pages), les
 * créations des anciens studios et le téléchargement groupé d'un dossier
 * filtraient sur la marque active, sinon sur l'espace seul. Il voyait et
 * téléchargeait les médias de A2, que `getActiveBrand` et les Studios lui
 * refusent.
 *
 * Le cas réel · le sélecteur de marque lui propose A2 · le cookie `tt_brand`
 * posé sur A2 (marque interdite) donne « aucune marque active ». C'est ce que
 * le test reproduit.
 *
 * Vraie base (pglite + migrations du dépôt), VRAI `getActiveBrand` et VRAIE
 * porte (`getPorteeMarques`), VRAIES actions, page et route. On lit ce qui
 * SORT · les identifiants rendus, le HTML de la page, la décision de l'archive.
 * Le membre sans restriction garde EXACTEMENT ce qu'il voyait (tout l'espace).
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
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }), usePathname: () => '/assets', useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../lib/spend-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/spend-guard')>()),
  guardedAnthropic: () => { throw new Error('aucun appel IA dans ce test'); },
}));
vi.mock('@tiktrends/integrations/src/safe-fetch', () => ({ safeFetch: async () => null }));

import { db, schema } from '@tiktrends/db';
import { RAISONS_ARCHIVE } from '@tiktrends/core';
import { session, semer } from './studios-semis';
import { listAssets, pageBibliothequeAction } from '../app/actions/assets';
import { listerCreationsHistoriques } from '../lib/creations-historiques';
import { POST } from '../app/api/bibliotheque/archive/route';
import BibliothequeSpatiale from '../app/(spatial)/sp/assets/page';
import { FournisseurSpatial } from '../spatial/coquille/contexte';

const ids = etat.ids;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
/** Les lignes semées · par marque (A1 permise, A2 interdite à `ur`) et communes à l'espace. */
const L = {} as Record<'a1' | 'a2' | 'commun' | 'dansA1' | 'dansA2' | 'dansCommunA2' | 'dansCommunA1' | 'dossierA1' | 'dossierA2' | 'dossierCommun' | 'genA1' | 'genA2', string>;

async function fichier(nom: string, brandId: string | null, folderId: string | null = null): Promise<string> {
  const [a] = await db!.insert(schema.assets).values({ workspaceId: ids.wsA, brandId, name: nom, kind: 'image', source: 'upload', url: PNG, mimeType: 'image/png', sizeBytes: 70, folderId }).returning();
  return a!.id;
}
async function dossier(nom: string, brandId: string | null): Promise<string> {
  const [d] = await db!.insert(schema.libraryFolders).values({ workspaceId: ids.wsA, brandId, name: nom }).returning();
  return d!.id;
}

beforeAll(async () => {
  await semer(db, schema, ids);
  L.dossierA1 = await dossier('Dossier-de-A1', ids.brandA1);
  L.dossierA2 = await dossier('Dossier-de-A2', ids.brandA2);
  L.dossierCommun = await dossier('Dossier-commun', null);
  L.a1 = await fichier('fichier-de-A1', ids.brandA1);
  L.a2 = await fichier('fichier-de-A2', ids.brandA2);
  L.commun = await fichier('fichier-commun', null);
  L.dansA1 = await fichier('dans-A1', ids.brandA1, L.dossierA1);
  L.dansA2 = await fichier('dans-A2', ids.brandA2, L.dossierA2);
  // Un dossier COMMUN peut contenir des fichiers de plusieurs marques · l'archive n'en sort que ceux de la portée.
  L.dansCommunA1 = await fichier('range-A1', ids.brandA1, L.dossierCommun);
  L.dansCommunA2 = await fichier('range-A2', ids.brandA2, L.dossierCommun);
  const [g1, g2] = await db!.insert(schema.generations).values([
    { brandId: ids.brandA1, kind: 'copy', status: 'completed', output: { hooks: ['Texte de A1'] } },
    { brandId: ids.brandA2, kind: 'copy', status: 'completed', output: { hooks: ['Texte de A2'] } },
  ]).returning({ id: schema.generations.id });
  L.genA1 = g1!.id; L.genA2 = g2!.id;
});

/** `ur` · restreint à A1, cookie sur A2 (proposée par le sélecteur) · aucune marque active. */
const restreintSansMarque = () => { etat.session = session(ids, 'ur'); etat.cookie = ids.brandA2; };
/** `ua` · aucune restriction, aucun cookie, deux marques · aucune marque active (« Toutes les marques »). */
const libreSansMarque = () => { etat.session = session(ids, 'ua'); etat.cookie = undefined; };

const tousFichiers = () => [L.a1, L.a2, L.commun, L.dansA1, L.dansA2, L.dansCommunA1, L.dansCommunA2].sort();
const permis = () => [L.a1, L.commun, L.dansA1, L.dansCommunA1].sort();
/** Le compteur d'un onglet de la page (`<span>Libellé</span><b>n</b>`). */
const compteur = (html: string, libelle: string) => new RegExp(`<span>${libelle}</span><b>(\\d+)</b>`).exec(html)?.[1];

const rendre = async () => renderToStaticMarkup(
  <FournisseurSpatial value={{ utilisateur: { nom: 'R', initiales: 'R', email: 'ur@studios.test', role: 'Membre' }, credits: { solde: 0, dotation: 0, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {} }}>
    {await BibliothequeSpatiale({ searchParams: Promise.resolve({}) })}
  </FournisseurSpatial>,
);

const archive = (corps: { ids?: string[]; dossiers?: string[] }) => POST(new Request('http://local/api/bibliotheque/archive?verifier=1', {
  method: 'POST', body: JSON.stringify(corps), headers: { 'content-type': 'application/json' },
}));

describe('membre restreint à A1, sans marque active · rien de A2, A1 et les communs restent', () => {
  it('listAssets · les fichiers de A1 et les communs, jamais ceux de A2', async () => {
    restreintSansMarque();
    const l = (await listAssets()).map((a) => a.id).sort();
    expect(l, 'listAssets · un membre restreint à A1 lit les fichiers de A2 sur « Toutes les marques »').toEqual(permis());
  });

  it('pageBibliothequeAction · une recherche sur tout l’espace ne rend rien de A2', async () => {
    restreintSansMarque();
    const p = await pageBibliothequeAction({ portee: { type: 'recherche', q: 'a' } });
    if ('error' in p) throw new Error(p.error);
    const l = p.medias.map((m) => m.id);
    expect(l, 'recherche · un fichier de A2 rendu à un membre restreint à A1').not.toContain(L.a2);
    expect(l).not.toContain(L.dansCommunA2);
    expect(l).toEqual(expect.arrayContaining([L.a1, L.dansCommunA1]));
  });

  it('listerCreationsHistoriques · la création de A1 seule', async () => {
    restreintSansMarque();
    const l = (await listerCreationsHistoriques()).map((e) => e.id);
    expect(l, 'créations historiques · celle de A2 rendue à un membre restreint à A1').toEqual([L.genA1]);
  });

  it('page /assets · le HTML ne nomme ni fichier ni dossier ni création de A2', async () => {
    restreintSansMarque();
    const html = await rendre();
    for (const nom of ['fichier-de-A1', 'fichier-commun', 'Dossier-de-A1', 'Dossier-commun']) {
      expect(html, `page /assets · « ${nom} » (A1 ou commun) n’est plus rendu`).toContain(nom);
    }
    for (const nom of ['fichier-de-A2', 'Dossier-de-A2']) {
      expect(html, `page /assets · « ${nom} » (marque A2, interdite) rendu à un membre restreint à A1`).not.toContain(nom);
    }
    expect(compteur(html, 'Assets de la marque'), 'page /assets · le compte des assets inclut ceux de A2').toBe('4');
    expect(compteur(html, 'Anciens studios'), 'page /assets · la création historique de A2 est comptée').toBe('1');
  });

  it('archive · un dossier de A2 est refusé (comme inconnu), rien n’est lu', async () => {
    restreintSansMarque();
    const r = await archive({ dossiers: [L.dossierA2] });
    expect(r.status, 'archive · un dossier de A2 téléchargeable par un membre restreint à A1').toBe(409);
    expect(await r.json()).toEqual({ ok: false, raison: RAISONS_ARCHIVE.dossierIntrouvable });
  });

  it('archive · un dossier commun ne sort que ses fichiers de A1 et les communs', async () => {
    restreintSansMarque();
    const r = await archive({ dossiers: [L.dossierCommun] });
    expect(r.status).toBe(200);
    const j = await r.json() as { ok: boolean; fichiers: number };
    expect(j.fichiers, 'archive · le fichier de A2 rangé dans un dossier commun sort chez un membre restreint à A1').toBe(1);
  });
});

describe('membre SANS restriction, sans marque active · exactement comme avant (tout l’espace)', () => {
  it('listAssets · tous les fichiers de l’espace', async () => {
    libreSansMarque();
    expect((await listAssets()).map((a) => a.id).sort()).toEqual(tousFichiers());
  });
  it('listerCreationsHistoriques · les deux marques', async () => {
    libreSansMarque();
    expect((await listerCreationsHistoriques()).map((e) => e.id).sort()).toEqual([L.genA1, L.genA2].sort());
  });
  it('page /assets · les fichiers de A1 ET de A2', async () => {
    libreSansMarque();
    const html = await rendre();
    for (const nom of ['fichier-de-A1', 'fichier-de-A2', 'Dossier-de-A2']) expect(html).toContain(nom);
    expect(compteur(html, 'Assets de la marque')).toBe('7');
    expect(compteur(html, 'Anciens studios')).toBe('2');
  });
  it('archive · un dossier de A2 et tout le dossier commun', async () => {
    libreSansMarque();
    expect((await archive({ dossiers: [L.dossierA2] })).status).toBe(200);
    expect(((await (await archive({ dossiers: [L.dossierCommun] })).json()) as { fichiers: number }).fichiers).toBe(2);
  });
});

describe('membre restreint AVEC sa marque active · inchangé (A1 et les communs)', () => {
  it('listAssets', async () => {
    etat.session = session(ids, 'ur'); etat.cookie = ids.brandA1;
    expect((await listAssets()).map((a) => a.id).sort()).toEqual(permis());
  });
});
