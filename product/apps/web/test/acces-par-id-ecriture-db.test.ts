import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import type { IdsStudios, SessionTest, SurchargeSession } from './studios-semis';

/**
 * Restrictions de marque · les ÉCRITURES par identifiant · fichiers et
 * dossiers de la Bibliothèque, tags (y compris le tagging IA), et le pont
 * Veille → Adsmap.
 *
 * Le défaut · chaque action désignée par un id (renommer, corbeille,
 * restaurer, supprimer, servir à l'IA, template, tags, droits, ranger,
 * remplacer · dossiers · créer, renommer, déplacer, supprimer, restaurer,
 * tag de couleur) filtrait sur l'espace seul. Un membre restreint à A1
 * (`studio_member_brand_scopes`) qui envoyait l'id d'un objet de A2 le
 * modifiait ; `creerDossierAction` acceptait une marque A2 envoyée par le
 * client ; `tagUntaggedImagesAction` taguait (et dépensait pour) les images
 * de A2 ; `trackSavedAdAction` recopiait dans A1 une sauvegarde de A2.
 *
 * Vraie base (pglite + migrations), VRAI `getActiveBrand` (le pont Adsmap le
 * lit), VRAIE porte (`getMarquesAtteignables`), VRAIES actions. On lit ce qui
 * SORT · la réponse (comparée à celle d'un id inconnu) et la LIGNE en base
 * (inchangée). Aucun appel IA réel · le modèle et les crédits sont remplacés.
 *
 * Scénario · `ur` restreint à A1, espace A1+A2 · sans marque active (cookie
 * posé sur A2) et avec A1 active. Témoins · A1 et les communs pour `ur` ;
 * `ua` (sans restriction) inchangé sur A2.
 */

const etat = vi.hoisted(() => ({
  ids: null as unknown as IdsStudios,
  session: null as SessionTest | null,
  cookie: undefined as string | undefined,
  /** Les images envoyées au modèle (remplacé) · aucune dépense réelle. */
  analysees: [] as string[],
}));
vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  const u = () => randomUUID();
  etat.ids = { wsA: u(), wsB: u(), brandA1: u(), brandA2: u(), brandB1: u(), ua: u(), uv: u(), ur: u(), ub: u() };
});
const CFG = vi.hoisted(() => ({ endpoint: 's3.test', region: 'gra', bucket: 'bucket', accessKeyId: 'cle', secretAccessKey: 'secret', publicBaseUrl: 'https://cdn.exemple.test/bucket' }));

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
vi.mock('@tiktrends/integrations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tiktrends/integrations')>()),
  storageFromEnv: () => CFG,
}));
// Le modèle et les crédits · remplacés, AUCUNE dépense · on garde ce qui leur serait envoyé.
vi.mock('../lib/spend-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/spend-guard')>()),
  guardedAnthropic: () => ({ faux: true }),
}));
vi.mock('@tiktrends/ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tiktrends/ai')>()),
  describeAssetImage: async (_c: unknown, url: string) => { etat.analysees.push(url); return { tags: ['lumineux'] }; },
}));
vi.mock('../lib/credits', () => ({
  unlimitedCredits: () => true,
  reserveCredits: async () => { throw new Error('aucun crédit dans ce test'); },
  refundCredits: async () => { throw new Error('aucun crédit dans ce test'); },
}));
vi.mock('../lib/jarvis-memory', () => ({ invalidateJarvisMemory: () => {}, briefConceptBeforeLaunch: async () => ({ summary: '' }) }));

import { createHash, randomUUID } from 'node:crypto';
import { count, eq } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { REFUS_DOSSIER, REFUS_FICHIER, REFUS_REMPLACEMENT, REFUS_SUPPRESSION_HORS_CORBEILLE } from '@tiktrends/core';
import { session, semer } from './studios-semis';
import { jetonScelle } from './helpers/depot-jeton';
import {
  toggleAssetAiAction, basculerAssetsIaAction, mettreAssetsCorbeilleAction, restaurerAssetsAction, renommerAssetAction,
  basculerTemplateAction, definirTagsMainAssetAction, tagAssetAction, tagUntaggedImagesAction, deleteAssetAction, remplacerAssetAction,
} from '../app/actions/assets';
import {
  creerDossierAction, renommerDossierAction, deplacerDossierAction, deplacerDossiersAction, supprimerDossierAction, restaurerDossierAction,
  affecterAssetDossierAction, definirDroitsAssetAction, definirTagDossierAction, definirTagDossiersAction, affecterAssetsDossierAction, definirDroitsAssetsAction,
} from '../app/actions/bibliotheque-dossiers';
import { trackSavedAdAction } from '../app/actions/adsmap-bridge';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const ids = etat.ids;
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG = Buffer.from(PNG_B64, 'base64');

/* ───────────── Le faux bucket (remplacement) · répond comme S3 sur l'hôte configuré ───────────── */

const bucket = new Map<string, Buffer>();
const md5 = (b: Buffer) => createHash('md5').update(b).digest('hex');
async function fauxBucket(entree: string | URL | Request, init?: RequestInit): Promise<Response> {
  const u = new URL(String(entree));
  const methode = init?.method ?? 'GET';
  const h = new Headers(init?.headers);
  const prefixe = `/${CFG.bucket}/`;
  const cle = u.pathname.startsWith(prefixe) ? decodeURIComponent(u.pathname.slice(prefixe.length)) : '';
  if (u.host !== CFG.endpoint) return new Response('hôte inconnu', { status: 599 });
  const corps = bucket.get(cle);
  if (methode === 'DELETE') { bucket.delete(cle); return new Response(null, { status: 204 }); }
  if (methode === 'HEAD') return corps ? new Response(null, { status: 200, headers: { 'content-length': String(corps.length), etag: `"${md5(corps)}"` } }) : new Response(null, { status: 404 });
  if (!corps) return new Response('NoSuchKey', { status: 404 });
  const ifMatch = h.get('if-match');
  if (ifMatch !== null && ifMatch !== `"${md5(corps)}"`) return new Response('PreconditionFailed', { status: 412 });
  const m = /^bytes=0-(\d+)$/.exec(h.get('range') ?? '');
  const fin = m ? Math.min(corps.length, Number(m[1]) + 1) : corps.length;
  return m
    ? new Response(new Uint8Array(corps.subarray(0, fin)), { status: 206, headers: { 'content-range': `bytes 0-${fin - 1}/${corps.length}`, etag: `"${md5(corps)}"` } })
    : new Response(new Uint8Array(corps), { status: 200, headers: { 'content-length': String(corps.length), etag: `"${md5(corps)}"` } });
}
let n = 0;
/** Un objet déposé dans le bucket de l'espace A · son adresse et le jeton de dépôt de `qui`. */
function deposer(qui: 'ua' | 'ur', usage: 'remplacement' | 'envoi' = 'remplacement'): { url: string; jeton: string } {
  const cle = `assets/${ids.wsA}/${1_700_000_000_000 + ++n}-ap${n}-image.png`;
  bucket.set(cle, PNG);
  return { url: `${CFG.publicBaseUrl}/${cle}`, jeton: jetonScelle({ espace: ids.wsA, utilisateur: ids[qui], usage, cle, taille: PNG.length }) };
}

/* ──────────────────────────────── Semis ──────────────────────────────── */

/** Un fichier de l'espace A · marque, corbeille, objet du bucket (pour le remplacement). */
async function fichier(brandId: string | null, o: { supprime?: boolean; bucket?: boolean } = {}): Promise<string> {
  const url = o.bucket ? deposer('ua').url : `data:image/png;base64,${PNG_B64}`;
  const [a] = await db!.insert(schema.assets).values({
    workspaceId: ids.wsA, brandId, name: 'image.png', kind: 'image', source: 'upload', url, mimeType: 'image/png', sizeBytes: PNG.length,
    tags: ['deja-tague'], deletedAt: o.supprime ? new Date() : null,
  }).returning();
  return a!.id;
}
async function dossier(brandId: string | null, o: { supprime?: boolean } = {}): Promise<string> {
  const [d] = await db!.insert(schema.libraryFolders).values({ workspaceId: ids.wsA, brandId, name: 'Dossier', deletedAt: o.supprime ? new Date() : null }).returning();
  return d!.id;
}
const ligneFichier = async (id: string) => (await db!.select().from(schema.assets).where(eq(schema.assets.id, id)))[0] ?? null;
const ligneDossier = async (id: string) => (await db!.select().from(schema.libraryFolders).where(eq(schema.libraryFolders.id, id)))[0] ?? null;
const nDossiers = async () => (await db!.select({ n: count() }).from(schema.libraryFolders))[0]!.n;
const nConcepts = async () => (await db!.select({ n: count() }).from(schema.concepts))[0]!.n;

const marque = (q: 'A1' | 'A2' | 'commun') => (q === 'A1' ? ids.brandA1 : q === 'A2' ? ids.brandA2 : null);

beforeAll(async () => {
  await semer(db, schema, ids);
  await db!.insert(schema.savedAds).values([
    { workspaceId: ids.wsA, brandId: ids.brandA1, platform: 'meta', externalId: 'pub-a1', snapshot: { advertiserName: 'Concurrent de A1', body: 'Copie A1' } },
    { workspaceId: ids.wsA, brandId: ids.brandA2, platform: 'meta', externalId: 'pub-a2', snapshot: { advertiserName: 'Concurrent de A2', body: 'Copie secrète A2' } },
    { workspaceId: ids.wsA, brandId: null, platform: 'meta', externalId: 'pub-commune', snapshot: { advertiserName: 'Concurrent commun', body: 'Copie commune' } },
  ]);
});
beforeEach(() => { etat.analysees = []; vi.stubGlobal('fetch', fauxBucket); });
afterEach(() => { vi.unstubAllGlobals(); });

type Qui = 'ur-sans-marque' | 'ur-A1' | 'ua';
function poser(qui: Qui, role?: 'admin') {
  const p: SurchargeSession = role ? { plan: 'plus', role } : { plan: 'plus' };
  if (qui === 'ua') { etat.session = session(ids, 'ua', p); etat.cookie = ids.brandA1; return; }
  etat.session = session(ids, 'ur', p);
  etat.cookie = qui === 'ur-A1' ? ids.brandA1 : ids.brandA2;
}
type R = { ok?: true; error?: string };

/**
 * Un geste par identifiant · la cible (fichier ou dossier) est semée NEUVE
 * pour chaque appel, dans la marque voulue · `appel` reçoit son id.
 */
interface Cas {
  nom: string;
  cible: 'fichier' | 'dossier';
  supprime?: boolean;
  role?: 'admin';
  appel: (id: string) => Promise<R>;
  /** La phrase attendue pour un id inconnu (et donc hors portée) · absente si l'action répond `ok` à un inconnu. */
  refus?: string;
}
const SEL_FICHIER = 'Un fichier de la sélection est introuvable · rien n’a été modifié.';
const commun = { dossier: '' };
const CAS: Cas[] = [
  { nom: 'toggleAssetAiAction', cible: 'fichier', appel: (id) => toggleAssetAiAction({ id, useForAi: false }) },
  { nom: 'basculerAssetsIaAction', cible: 'fichier', appel: (id) => basculerAssetsIaAction({ ids: [id], useForAi: false }), refus: SEL_FICHIER },
  { nom: 'mettreAssetsCorbeilleAction', cible: 'fichier', appel: (id) => mettreAssetsCorbeilleAction({ ids: [id] }), refus: SEL_FICHIER },
  { nom: 'restaurerAssetsAction', cible: 'fichier', supprime: true, appel: (id) => restaurerAssetsAction({ ids: [id] }), refus: SEL_FICHIER },
  { nom: 'renommerAssetAction', cible: 'fichier', appel: (id) => renommerAssetAction({ id, nom: 'renomme.png' }), refus: REFUS_FICHIER.introuvable },
  { nom: 'basculerTemplateAction', cible: 'fichier', role: 'admin', appel: (id) => basculerTemplateAction({ id, on: true }), refus: 'Asset introuvable.' },
  { nom: 'definirTagsMainAssetAction', cible: 'fichier', appel: (id) => definirTagsMainAssetAction({ id, tags: [], ia: [] }), refus: REFUS_FICHIER.introuvable },
  { nom: 'tagAssetAction', cible: 'fichier', appel: (id) => tagAssetAction({ id }), refus: 'Asset introuvable.' },
  { nom: 'deleteAssetAction', cible: 'fichier', supprime: true, appel: (id) => deleteAssetAction({ id }), refus: REFUS_SUPPRESSION_HORS_CORBEILLE },
  { nom: 'affecterAssetDossierAction', cible: 'fichier', appel: (id) => affecterAssetDossierAction({ assetId: id, folderId: commun.dossier }), refus: 'Asset introuvable.' },
  { nom: 'definirDroitsAssetAction', cible: 'fichier', appel: (id) => definirDroitsAssetAction({ assetId: id, droit: 'photo_marque' }), refus: 'Asset introuvable.' },
  { nom: 'affecterAssetsDossierAction', cible: 'fichier', appel: (id) => affecterAssetsDossierAction({ ids: [id], folderId: commun.dossier }), refus: SEL_FICHIER },
  { nom: 'definirDroitsAssetsAction', cible: 'fichier', appel: (id) => definirDroitsAssetsAction({ ids: [id], droit: 'photo_marque' }), refus: SEL_FICHIER },
  { nom: 'renommerDossierAction', cible: 'dossier', appel: (id) => renommerDossierAction({ id, nom: 'Renommé' }), refus: REFUS_DOSSIER.introuvable },
  { nom: 'deplacerDossierAction', cible: 'dossier', appel: (id) => deplacerDossierAction({ id, parentId: null }), refus: REFUS_DOSSIER.introuvable },
  { nom: 'deplacerDossiersAction', cible: 'dossier', appel: (id) => deplacerDossiersAction({ ids: [id], parentId: null }), refus: REFUS_DOSSIER.selectionIntrouvable },
  { nom: 'supprimerDossierAction', cible: 'dossier', appel: (id) => supprimerDossierAction({ id }), refus: 'Dossier introuvable.' },
  { nom: 'restaurerDossierAction', cible: 'dossier', supprime: true, appel: (id) => restaurerDossierAction({ id }), refus: 'Dossier introuvable dans la corbeille.' },
  { nom: 'definirTagDossierAction', cible: 'dossier', appel: (id) => definirTagDossierAction({ id, tag: 'rouge' }), refus: 'Dossier introuvable.' },
  { nom: 'definirTagDossiersAction', cible: 'dossier', appel: (id) => definirTagDossiersAction({ ids: [id], tag: 'rouge' }), refus: 'Un dossier de la sélection est introuvable · rien n’a été tagué.' },
];

const semerCible = (c: Cas, q: 'A1' | 'A2' | 'commun') => (c.cible === 'fichier' ? fichier(marque(q), { supprime: c.supprime }) : dossier(marque(q), { supprime: c.supprime }));
const lireCible = (c: Cas, id: string) => (c.cible === 'fichier' ? ligneFichier(id) : ligneDossier(id));

beforeAll(async () => { commun.dossier = await dossier(null); });

describe('membre restreint à A1 · un id de A2 · la réponse d’un id inconnu, aucune ligne modifiée', () => {
  for (const qui of ['ur-sans-marque', 'ur-A1'] as const) {
    describe(qui, () => {
      for (const c of CAS) {
        it(c.nom, async () => {
          poser(qui, c.role);
          const id = await semerCible(c, 'A2');
          const avant = await lireCible(c, id);
          const r = await c.appel(id);
          const inconnu = await c.appel(randomUUID());
          expect(r, `${c.nom} · un id de A2 ne répond pas comme un id inconnu à un membre restreint à A1`).toEqual(inconnu);
          if (c.refus) expect(r.error).toBe(c.refus);
          expect(await lireCible(c, id), `${c.nom} · la ligne de A2 est modifiée par un membre restreint à A1`).toEqual(avant);
        });
      }

      it('tagAssetAction · le modèle ne voit pas l’image de A2', async () => {
        poser(qui);
        await tagAssetAction({ id: await fichier(ids.brandA2) });
        expect(etat.analysees, 'tagAssetAction · une image de A2 part au modèle pour un membre restreint à A1').toEqual([]);
      });

      it('creerDossierAction · une marque A2 envoyée par le client · refusée comme une marque inconnue, rien n’est créé', async () => {
        poser(qui);
        const avant = await nDossiers();
        const r = await creerDossierAction({ nom: 'Intrus', brandId: ids.brandA2 });
        expect(r, 'creerDossierAction · un dossier de A2 est créé par un membre restreint à A1').toEqual(await creerDossierAction({ nom: 'Intrus', brandId: randomUUID() }));
        expect(r.error).toBe('Marque introuvable dans cet espace.');
        expect(await nDossiers()).toBe(avant);
      });

      it('creerDossierAction · sous un dossier de A2 · refusé comme un parent inconnu, rien n’est créé', async () => {
        poser(qui);
        const parent = await dossier(ids.brandA2);
        const avant = await nDossiers();
        const r = await creerDossierAction({ nom: 'Intrus', parentId: parent });
        expect(r, 'creerDossierAction · un sous-dossier de A2 est créé par un membre restreint à A1').toEqual(await creerDossierAction({ nom: 'Intrus', parentId: randomUUID() }));
        expect(r.error).toBe('Dossier parent introuvable.');
        expect(await nDossiers()).toBe(avant);
      });

      it('destinations · un fichier ou un dossier de A1 ne part pas dans un dossier de A2', async () => {
        poser(qui);
        const dA2 = await dossier(ids.brandA2);
        const f = await fichier(ids.brandA1);
        const d = await dossier(ids.brandA1);
        const fAvant = await ligneFichier(f);
        const dAvant = await ligneDossier(d);
        const r1 = await affecterAssetDossierAction({ assetId: f, folderId: dA2 });
        expect(r1, 'affecterAssetDossierAction · un dossier de A2 reçoit un fichier').toEqual(await affecterAssetDossierAction({ assetId: f, folderId: randomUUID() }));
        expect(r1.error).toBe('Dossier de destination introuvable.');
        const r2 = await affecterAssetsDossierAction({ ids: [f], folderId: dA2 });
        expect(r2, 'affecterAssetsDossierAction · un dossier de A2 reçoit une sélection').toEqual(await affecterAssetsDossierAction({ ids: [f], folderId: randomUUID() }));
        const r3 = await deplacerDossierAction({ id: d, parentId: dA2 });
        expect(r3, 'deplacerDossierAction · un dossier de A2 reçoit un sous-dossier').toEqual(await deplacerDossierAction({ id: d, parentId: randomUUID() }));
        expect(r3.error).toBe(REFUS_DOSSIER.destinationIntrouvable);
        const r4 = await deplacerDossiersAction({ ids: [d], parentId: dA2 });
        expect(r4, 'deplacerDossiersAction · un dossier de A2 reçoit une sélection').toEqual(await deplacerDossiersAction({ ids: [d], parentId: randomUUID() }));
        expect(await ligneFichier(f), 'destinations · le fichier de A1 est parti dans un dossier de A2').toEqual(fAvant);
        expect(await ligneDossier(d), 'destinations · le dossier de A1 est parti sous un dossier de A2').toEqual(dAvant);
      });

      it('tagUntaggedImagesAction · les images sans tag de A2 ne sont ni analysées ni taguées', async () => {
        poser(qui);
        const sansTag = async (b: string | null) => { const id = await fichier(b); await db!.update(schema.assets).set({ tags: null }).where(eq(schema.assets.id, id)); return id; };
        const [a1, a2, co] = [await sansTag(ids.brandA1), await sansTag(ids.brandA2), await sansTag(null)];
        const r = await tagUntaggedImagesAction();
        expect(r.error).toBeUndefined();
        expect((await ligneFichier(a2))!.tags, 'tagUntaggedImagesAction · une image de A2 est taguée pour un membre restreint à A1').toBeNull();
        expect((await ligneFichier(a1))!.tags).toContain('lumineux');
        expect((await ligneFichier(co))!.tags).toContain('lumineux');
        // Rien ne reste à taguer dans la portée · un second passage n'analyse plus rien, A2 compris.
        etat.analysees = [];
        expect(await tagUntaggedImagesAction()).toEqual({ ok: true, tagged: 0 });
        expect(etat.analysees, 'tagUntaggedImagesAction · une image de A2 part au modèle').toEqual([]);
        await db!.update(schema.assets).set({ tags: ['deja-tague'] }).where(eq(schema.assets.id, a2));
      });

      it('remplacerAssetAction · le fichier de A2 n’est pas remplacé, le dépôt est retiré', async () => {
        poser(qui);
        const id = await fichier(ids.brandA2, { bucket: true });
        const avant = await ligneFichier(id);
        const depot = deposer('ur');
        const r = await remplacerAssetAction({ id, jetonDepot: depot.jeton, mimeType: 'image/png' });
        const depotInconnu = deposer('ur');
        expect(r, 'remplacerAssetAction · le fichier de A2 est remplacé par un membre restreint à A1').toEqual(await remplacerAssetAction({ id: randomUUID(), jetonDepot: depotInconnu.jeton, mimeType: 'image/png' }));
        expect(r.error).toBe(REFUS_REMPLACEMENT.introuvable);
        expect(await ligneFichier(id)).toEqual(avant);
      });
    });
  }

  it('trackSavedAdAction · A1 active · la sauvegarde de A2 n’est pas recopiée dans A1', async () => {
    poser('ur-A1');
    const avant = await nConcepts();
    const r = await trackSavedAdAction({ platform: 'meta', externalId: 'pub-a2' });
    expect(r, 'trackSavedAdAction · la sauvegarde de A2 devient un concept de A1').toEqual(await trackSavedAdAction({ platform: 'meta', externalId: 'inconnue' }));
    expect(r.error).toBe('Pub sauvegardée introuvable.');
    expect(await nConcepts()).toBe(avant);
  });
});

describe('membre restreint à A1 · témoins · A1 et les communs restent modifiables', () => {
  for (const qui of ['ur-sans-marque', 'ur-A1'] as const) {
    describe(qui, () => {
      for (const c of CAS) {
        for (const q of ['A1', 'commun'] as const) {
          it(`${c.nom} · ${q}`, async () => {
            poser(qui, c.role);
            const id = await semerCible(c, q);
            const avant = await lireCible(c, id);
            const r = await c.appel(id);
            expect(r.error, `${c.nom} · un objet ${q} est refusé à un membre restreint à A1`).toBeUndefined();
            expect(await lireCible(c, id), `${c.nom} · l’objet ${q} n’a pas changé`).not.toEqual(avant);
          });
        }
      }

      it('creerDossierAction · A1 et sous un dossier de A1', async () => {
        poser(qui);
        const r = await creerDossierAction({ nom: 'Permis', brandId: ids.brandA1 });
        expect(r.error).toBeUndefined();
        expect((await ligneDossier(r.id!))!.brandId).toBe(ids.brandA1);
        expect((await creerDossierAction({ nom: 'Sous', parentId: r.id! })).error).toBeUndefined();
      });

      it('remplacerAssetAction · un fichier de A1 est remplacé', async () => {
        poser(qui);
        const id = await fichier(ids.brandA1, { bucket: true });
        const depot = deposer('ur');
        expect(await remplacerAssetAction({ id, jetonDepot: depot.jeton, mimeType: 'image/png' })).toEqual({ ok: true });
        expect((await ligneFichier(id))!.url).toBe(depot.url);
      });
    });
  }

  it('trackSavedAdAction · A1 active · sa sauvegarde et la commune deviennent des concepts', async () => {
    poser('ur-A1');
    for (const ext of ['pub-a1', 'pub-commune']) {
      const r = await trackSavedAdAction({ platform: 'meta', externalId: ext });
      expect(r.error, `trackSavedAdAction · ${ext} refusée à un membre restreint à A1`).toBeUndefined();
      expect(r.conceptId).toBeTruthy();
    }
  });
});

describe('membre SANS restriction · inchangé · les objets de A2 se modifient (A1 active)', () => {
  for (const c of CAS) {
    it(c.nom, async () => {
      poser('ua', c.role);
      const id = await semerCible(c, 'A2');
      const avant = await lireCible(c, id);
      const r = await c.appel(id);
      expect(r.error, `${c.nom} · membre libre · un objet de A2 est refusé`).toBeUndefined();
      expect(await lireCible(c, id)).not.toEqual(avant);
    });
  }

  it('creerDossierAction, remplacement, pont Adsmap · A2', async () => {
    poser('ua');
    expect((await creerDossierAction({ nom: 'Libre', brandId: ids.brandA2 })).error, 'membre libre · un dossier de A2 refusé').toBeUndefined();
    const id = await fichier(ids.brandA2, { bucket: true });
    const depot = deposer('ua');
    expect(await remplacerAssetAction({ id, jetonDepot: depot.jeton, mimeType: 'image/png' })).toEqual({ ok: true });
    const r = await trackSavedAdAction({ platform: 'meta', externalId: 'pub-a2' });
    expect(r.error, 'membre libre · la sauvegarde de A2 n’est plus recopiée').toBeUndefined();
  });

  it('tagUntaggedImagesAction · les images de A2 sont taguées', async () => {
    poser('ua');
    const id = await fichier(ids.brandA2);
    await db!.update(schema.assets).set({ tags: null }).where(eq(schema.assets.id, id));
    await tagUntaggedImagesAction();
    expect((await ligneFichier(id))!.tags, 'membre libre · une image de A2 n’est plus taguée').toContain('lumineux');
  });
});
