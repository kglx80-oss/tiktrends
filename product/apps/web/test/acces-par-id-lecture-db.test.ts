import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import type { IdsStudios, SessionTest } from './studios-semis';

/**
 * Restrictions de marque · les accès PAR IDENTIFIANT en lecture · les routes
 * qui servent des octets ou du texte, et l'archive.
 *
 * Le défaut · `/api/asset/[id]`, `/api/drive-img/[id]`, `/api/ad/[id]`,
 * `/api/creations-historiques/[id]/texte` et les FICHIERS demandés à
 * `/api/bibliotheque/archive` lisaient la ligne dans l'espace seul. Un membre
 * restreint à A1 qui connaissait l'UUID d'un objet de A2 en recevait les
 * octets (Drive de A2 compris, avec le jeton de A2), le texte ou le rendu.
 *
 * Vraie base (pglite + migrations), VRAI `getActiveBrand` (l'archive le lit),
 * VRAIE porte (`getMarquesAtteignables`), VRAIES routes. On lit ce qui SORT ·
 * le code, le corps, les en-têtes, et ce que la route a demandé à Drive ou au
 * moteur de rendu. Un objet hors portée répond EXACTEMENT comme un id inconnu.
 *
 * Scénario · `ur` restreint à A1, espace A1+A2 · sans marque active (cookie
 * posé sur A2, proposé par le sélecteur) et avec A1 active. Témoins · A1 et
 * les communs servis à `ur` ; `ua` (sans restriction) inchangé.
 */

const etat = vi.hoisted(() => ({
  ids: null as unknown as IdsStudios,
  session: null as SessionTest | null,
  cookie: undefined as string | undefined,
  /** Les marques dont le jeton Drive a été demandé. */
  jetons: [] as Array<string | null | undefined>,
  /** Les fichiers Drive téléchargés. */
  telechargements: [] as string[],
  /** Les pubs composées. */
  rendus: [] as string[],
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
vi.mock('../lib/drive-token', () => ({
  driveRefreshTokenFor: async (_ws: string, brandId?: string | null) => { etat.jetons.push(brandId); return `jeton-${brandId ?? 'commun'}`; },
}));
vi.mock('@tiktrends/integrations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/integrations')>();
  return {
    ...actual,
    storageFromEnv: () => null,
    googleAccessToken: async () => 'acces-de-test',
    driveDownload: async (_t: string, id: string) => { etat.telechargements.push(id); return Buffer.from(PNG_B64, 'base64'); },
  };
});
vi.mock('@tiktrends/integrations/src/lecture-flux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tiktrends/integrations/src/lecture-flux')>()),
  metaTailleFichierDrive: async () => 68,
}));
vi.mock('@tiktrends/integrations/src/safe-fetch', () => ({ safeFetch: async () => null }));
// La composition satori et le bucket des rendus sont remplacés · on garde ce que la route demande.
vi.mock('../lib/ad-render', () => ({
  RENDER_VERSION: 1,
  renderAdPng: async (r: { headline: string }) => { etat.rendus.push(r.headline); return new Uint8Array([137, 80, 78, 71, 1]).buffer; },
}));
vi.mock('../lib/ad-store', () => ({
  renduConnu: () => null,
  renduDansLeBucket: async () => null,
  rangerRendu: async () => null,
  adresseRenduPrive: (u: string) => u,
}));

const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

import { randomUUID } from 'node:crypto';
import { db, schema } from '@tiktrends/db';
import { RAISONS_ARCHIVE } from '@tiktrends/core';
import { session, semer } from './studios-semis';
import { GET as getAsset } from '../app/api/asset/[id]/route';
import { GET as getDriveImg } from '../app/api/drive-img/[id]/route';
import { GET as getTexte } from '../app/api/creations-historiques/[id]/texte/route';
import { GET as getPub } from '../app/api/ad/[id]/route';
import { POST as postArchive } from '../app/api/bibliotheque/archive/route';

const ids = etat.ids;
const PNG = `data:image/png;base64,${PNG_B64}`;
const O = {} as Record<'imgA1' | 'imgA2' | 'imgCommun' | 'driveA1' | 'driveA2' | 'texteA1' | 'texteA2' | 'pubA1' | 'pubA2', string>;

async function fichier(brandId: string | null, o: { drive?: string } = {}): Promise<string> {
  const [a] = await db!.insert(schema.assets).values(o.drive
    ? { workspaceId: ids.wsA, brandId, name: `${o.drive}.png`, kind: 'image', source: 'drive', externalId: o.drive, url: `https://drive.google.com/file/d/${o.drive}/view`, mimeType: 'image/png', sizeBytes: 68 }
    : { workspaceId: ids.wsA, brandId, name: 'image.png', kind: 'image', source: 'upload', url: PNG, mimeType: 'image/png', sizeBytes: 68 }).returning();
  return a!.id;
}

beforeAll(async () => {
  await semer(db, schema, ids);
  O.imgA1 = await fichier(ids.brandA1);
  O.imgA2 = await fichier(ids.brandA2);
  O.imgCommun = await fichier(null);
  O.driveA1 = await fichier(ids.brandA1, { drive: 'drv-a1' });
  O.driveA2 = await fichier(ids.brandA2, { drive: 'drv-a2' });
  const recette = (h: string) => ({ headline: h, cta: 'Acheter', sceneUrl: 'https://cdn.test/scene.png', width: 1080, height: 1350 });
  const gens = await db!.insert(schema.generations).values([
    { brandId: ids.brandA1, kind: 'copy', status: 'completed', output: { hooks: ['Texte de A1'] } },
    { brandId: ids.brandA2, kind: 'copy', status: 'completed', output: { hooks: ['Texte de A2'] } },
    { brandId: ids.brandA1, kind: 'ad', status: 'completed', input: recette('Pub de A1') },
    { brandId: ids.brandA2, kind: 'ad', status: 'completed', input: recette('Pub de A2') },
  ]).returning({ id: schema.generations.id });
  [O.texteA1, O.texteA2, O.pubA1, O.pubA2] = gens.map((g) => g.id) as [string, string, string, string];
});

beforeEach(() => { etat.jetons = []; etat.telechargements = []; etat.rendus = []; });

/** `ur` · restreint à A1, cookie sur A2 (marque interdite) · aucune marque active. */
const restreintSansMarque = () => { etat.session = session(ids, 'ur'); etat.cookie = ids.brandA2; };
/** `ur` · restreint à A1, sa marque active. */
const restreintSurA1 = () => { etat.session = session(ids, 'ur'); etat.cookie = ids.brandA1; };
/** `ua` · aucune restriction, marque A1 active (le lien d'un fichier de A2 s'ouvre comme avant). */
const libreSurA1 = () => { etat.session = session(ids, 'ua'); etat.cookie = ids.brandA1; };
const RESTREINT = [['sans marque active', restreintSansMarque], ['avec A1 active', restreintSurA1]] as const;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const asset = (id: string, thumb = false) => getAsset(new Request(`http://local/api/asset/${id}${thumb ? '?thumb=1' : ''}`), ctx(id));
const driveImg = (id: string) => getDriveImg(new Request(`http://local/api/drive-img/${id}`) as never, ctx(id));
const texte = (id: string) => getTexte(new Request(`http://local/api/creations-historiques/${id}/texte`), ctx(id));
const pub = (id: string) => getPub(new Request(`http://local/api/ad/${id}`), ctx(id));
const archive = (fichiers: string[]) => postArchive(new Request('http://local/api/bibliotheque/archive?verifier=1', {
  method: 'POST', body: JSON.stringify({ ids: fichiers }), headers: { 'content-type': 'application/json' },
}));

/** Ce qu'une réponse DIT · code, corps, en-têtes (deux refus identiques ne se distinguent pas). */
async function vue(r: Response): Promise<{ status: number; corps: string; entetes: Array<[string, string]> }> {
  return { status: r.status, corps: await r.text(), entetes: [...r.headers.entries()].sort() };
}

describe('membre restreint à A1 · un id de A2 répond comme un id inconnu, rien n’est servi', () => {
  for (const [nom, poser] of RESTREINT) {
    describe(nom, () => {
      it('/api/asset/[id] · image de A2 · 404 neutre, aucun octet', async () => {
        poser();
        const inconnu = await vue(await asset(randomUUID()));
        const r = await vue(await asset(O.imgA2));
        expect(r.status, '/api/asset · un membre restreint à A1 reçoit les octets d’une image de A2').toBe(404);
        expect(r, '/api/asset · le refus d’une image de A2 se distingue d’un id inconnu').toEqual(inconnu);
        expect((await asset(O.imgA2, true)).status, '/api/asset?thumb · la vignette de A2 est servie').toBe(404);
      });

      it('/api/asset/[id] · fichier Drive de A2 · 404 neutre, ni jeton ni téléchargement de A2', async () => {
        poser();
        const r = await vue(await asset(O.driveA2));
        expect(r.status, '/api/asset · le fichier Drive de A2 est servi à un membre restreint à A1').toBe(404);
        expect(r).toEqual(await vue(await asset(randomUUID())));
        expect(etat.jetons, '/api/asset · le jeton Drive de A2 est lu pour un membre restreint à A1').toEqual([]);
        expect(etat.telechargements).toEqual([]);
      });

      it('/api/drive-img/[id] · fichier Drive de A2 · 404 neutre, ni jeton ni téléchargement', async () => {
        poser();
        const inconnu = await vue(await driveImg(randomUUID()));
        const r = await vue(await driveImg(O.driveA2));
        expect(r.status, '/api/drive-img · le Drive de A2 est servi à un membre restreint à A1').toBe(404);
        expect(r).toEqual(inconnu);
        expect(etat.jetons, '/api/drive-img · le jeton Drive de A2 est lu pour un membre restreint à A1').toEqual([]);
        expect(etat.telechargements).toEqual([]);
      });

      it('/api/creations-historiques/[id]/texte · texte de A2 · 404 neutre', async () => {
        poser();
        const r = await vue(await texte(O.texteA2));
        expect(r.status, 'texte historique · le texte de A2 est rendu à un membre restreint à A1').toBe(404);
        expect(r).toEqual(await vue(await texte(randomUUID())));
        expect(r.corps).not.toContain('Texte de A2');
      });

      it('/api/ad/[id] · pub de A2 · 404 neutre, rien n’est composé', async () => {
        poser();
        const r = await vue(await pub(O.pubA2));
        expect(r.status, '/api/ad · la pub de A2 est composée pour un membre restreint à A1').toBe(404);
        expect(r).toEqual(await vue(await pub(randomUUID())));
        expect(etat.rendus).toEqual([]);
      });

      it('archive · un fichier de A2 demandé par son id · refusé comme un inconnu', async () => {
        poser();
        const inconnu = await vue(await archive([randomUUID()]));
        const r = await vue(await archive([O.imgA2]));
        expect(r.status, 'archive · un fichier de A2 demandé par son id est archivé pour un membre restreint à A1').toBe(409);
        expect(r).toEqual(inconnu);
        expect(JSON.parse(r.corps)).toEqual({ ok: false, raison: RAISONS_ARCHIVE.introuvable });
        // Mêlé à un fichier permis · refus total.
        expect((await archive([O.imgA1, O.imgA2])).status).toBe(409);
        expect((await archive([O.driveA2])).status, 'archive · le Drive de A2 est archivé').toBe(409);
        expect(etat.jetons).toEqual([]);
      });
    });
  }
});

describe('membre restreint à A1 · témoins · A1 et les communs restent servis', () => {
  for (const [nom, poser] of RESTREINT) {
    describe(nom, () => {
      it('/api/asset/[id] · image de A1 et image commune · 200 et leurs octets', async () => {
        poser();
        for (const id of [O.imgA1, O.imgCommun]) {
          const r = await asset(id);
          expect(r.status, '/api/asset · une image permise n’est plus servie').toBe(200);
          expect(Buffer.from(await r.arrayBuffer()).toString('base64')).toBe(PNG_B64);
        }
      });

      it('/api/asset et /api/drive-img · fichier Drive de A1 · servi avec le jeton de A1', async () => {
        poser();
        expect((await asset(O.driveA1)).status).toBe(200);
        expect((await driveImg(O.driveA1)).status).toBe(200);
        expect(etat.jetons).toEqual([ids.brandA1, ids.brandA1]);
        expect(etat.telechargements).toEqual(['drv-a1', 'drv-a1']);
      });

      it('texte et pub de A1 · servis', async () => {
        poser();
        const t = await texte(O.texteA1);
        expect(t.status).toBe(200);
        expect(await t.text()).toContain('Texte de A1');
        // La composition est gardée en mémoire après le premier passage · le rendu sort, composé ou non.
        const p = await pub(O.pubA1);
        expect(p.status).toBe(200);
        expect(p.headers.get('content-type')).toBe('image/png');
      });

      it('archive · un fichier de A1 et un commun · acceptés', async () => {
        poser();
        const r = await archive([O.imgA1, O.imgCommun]);
        expect(r.status).toBe(200);
        expect((await r.json() as { fichiers: number }).fichiers).toBe(2);
      });
    });
  }
});

describe('membre SANS restriction · inchangé (A2 s’ouvre, même depuis A1 active)', () => {
  it('chaque route sert A2', async () => {
    libreSurA1();
    expect((await asset(O.imgA2)).status, 'membre libre · une image de A2 n’est plus servie depuis A1 active').toBe(200);
    expect((await asset(O.driveA2)).status).toBe(200);
    expect((await driveImg(O.driveA2)).status).toBe(200);
    expect(etat.jetons).toEqual([ids.brandA2, ids.brandA2]);
    const t = await texte(O.texteA2);
    expect(t.status).toBe(200);
    expect(await t.text()).toContain('Texte de A2');
    const p = await pub(O.pubA2);
    expect(p.status).toBe(200);
    expect(p.headers.get('content-type')).toBe('image/png');
    const r = await archive([O.imgA1, O.imgA2, O.imgCommun, O.driveA2]);
    expect(r.status).toBe(200);
    expect((await r.json() as { fichiers: number }).fichiers).toBe(4);
  });

  it('sans marque active · idem', async () => {
    etat.session = session(ids, 'ua'); etat.cookie = undefined;
    expect((await asset(O.imgA2)).status, 'membre libre · une image de A2 n’est plus servie sur « Toutes les marques »').toBe(200);
    expect((await archive([O.imgA2])).status, 'membre libre · un fichier de A2 n’est plus archivé').toBe(200);
  });
});
