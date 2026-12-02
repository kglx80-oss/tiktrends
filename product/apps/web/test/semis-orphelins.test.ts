import { describe, it, expect, afterAll } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { AGE_ORPHELIN_MS, semisOrphelins } from './helpers/semis-orphelins';
import semerBaseMigree, { nettoyerSemisOrphelins } from './helpers/semis-global';
import { VAR_INSTANTANE } from './helpers/pg-memoire';

/**
 * Garde du nettoyage des semis orphelins (`helpers/semis-orphelins.ts`,
 * `helpers/semis-global.ts`).
 *
 * 1. La règle pure · nom exact, dossier, âge ≥ seuil · et le seuil lui-même
 *    (au moins 2 h, au moins 3 × la plus longue suite web mesurée).
 * 2. Le RÉSULTAT sur disque · dans un dossier racine dédié, un vieux semis est
 *    supprimé, un semis récent (exécution concurrente), un dossier étranger, un
 *    fichier et un lien au bon nom restent.
 * 3. Le vrai globalSetup (`semerBaseMigree`, `TMPDIR` pointé sur une racine
 *    dédiée) · au démarrage il retire l'orphelin, et son teardown retire son
 *    propre dossier.
 *
 * Mutations faites (copie mktemp, restaurée, diff vide) :
 *  - `>=` → `<=` sur l'âge ⇒ « le semis d'une exécution concurrente … supprimé » ;
 *  - filtre de nom retiré ⇒ « un dossier étranger … supprimé » ;
 *  - `e.dossier &&` retiré ⇒ « un fichier au nom de semis … retenu » ;
 *  - seuil ramené à 1 h ⇒ « seuil sous 2 h » ; à 2,2 h ⇒ « seuil sous 3 × la
 *    plus longue suite mesurée » ;
 *  - appel de `nettoyerSemisOrphelins` retiré de `semerBaseMigree` ⇒ « le
 *    démarrage du semis n’a pas retiré l’orphelin » ;
 *  - `rm` retiré du teardown ⇒ « le teardown a laissé le dossier de semis ».
 */

const H = 60 * 60 * 1000;
const MAINTENANT = Date.parse('2026-12-02T12:00:00Z');
/** Plus longue suite web mesurée sous charge (voir le tableau du module). */
const PLUS_LONGUE_SUITE_MS = 2_873 * 1000;

describe('semisOrphelins · règle pure', () => {
  const vieux = MAINTENANT - AGE_ORPHELIN_MS;

  it('seuil · au moins 2 h et au moins 3 × la plus longue suite web mesurée', () => {
    expect(AGE_ORPHELIN_MS, 'seuil sous 2 h').toBeGreaterThanOrEqual(2 * H);
    expect(AGE_ORPHELIN_MS, 'seuil sous 3 × la plus longue suite mesurée').toBeGreaterThanOrEqual(3 * PLUS_LONGUE_SUITE_MS);
  });

  it('retient un dossier de semis d’âge égal ou supérieur au seuil', () => {
    expect(semisOrphelins([{ nom: 'tt-pg-memoire-1QlIUH', dossier: true, mtimeMs: vieux }], MAINTENANT)).toEqual(['tt-pg-memoire-1QlIUH']);
    expect(semisOrphelins([{ nom: 'tt-pg-memoire-1QlIUH', dossier: true, mtimeMs: vieux - 5 * H }], MAINTENANT)).toEqual(['tt-pg-memoire-1QlIUH']);
  });

  it('épargne le semis d’une exécution concurrente (plus jeune que le seuil) et une date future', () => {
    expect(semisOrphelins([{ nom: 'tt-pg-memoire-RJKHrA', dossier: true, mtimeMs: vieux + 1 }], MAINTENANT), 'le semis d’une exécution concurrente serait supprimé').toEqual([]);
    expect(semisOrphelins([{ nom: 'tt-pg-memoire-RJKHrA', dossier: true, mtimeMs: MAINTENANT + H }], MAINTENANT)).toEqual([]);
  });

  it('épargne tout ce qui n’est pas exactement un dossier de semis', () => {
    const autres = [
      { nom: 'tt-pg-memoire-court', dossier: true },
      { nom: 'tt-pg-memoire-ABCDEFG', dossier: true },
      { nom: 'x-tt-pg-memoire-ABCDEF', dossier: true },
      { nom: 'fc-campagne-ABCDEF', dossier: true },
      { nom: 'DcOQqlgMK6gr_FtT9Dhu2', dossier: true },
    ];
    expect(semisOrphelins(autres.map((e) => ({ ...e, mtimeMs: vieux })), MAINTENANT), 'un dossier étranger serait supprimé').toEqual([]);
    expect(semisOrphelins([{ nom: 'tt-pg-memoire-ABCDEF', dossier: false, mtimeMs: vieux }], MAINTENANT), 'un fichier au nom de semis serait retenu').toEqual([]);
  });
});

describe('nettoyerSemisOrphelins · sur disque', () => {
  const racine = mkdtempSync(join(tmpdir(), 'tt-garde-semis-'));
  afterAll(() => rmSync(racine, { recursive: true, force: true }));

  const dossierDage = (nom: string, ageMs: number) => {
    const d = join(racine, nom);
    mkdirSync(d);
    writeFileSync(join(d, 'base-migree.tar'), 'image');
    const t = (Date.now() - ageMs) / 1000;
    utimesSync(d, t, t);
    return d;
  };

  it('supprime le vieux semis, laisse le récent, l’étranger, le fichier et le lien', async () => {
    const orphelin = dossierDage('tt-pg-memoire-aaaaaa', AGE_ORPHELIN_MS + H);
    const concurrent = dossierDage('tt-pg-memoire-bbbbbb', 10 * 60 * 1000);
    const etranger = dossierDage('tt-pg-memoire-a-moi', AGE_ORPHELIN_MS + H);
    const fichier = join(racine, 'tt-pg-memoire-cccccc');
    writeFileSync(fichier, 'pas un dossier');
    utimesSync(fichier, 0, 0);
    const cible = dossierDage('cible-du-lien', AGE_ORPHELIN_MS + H);
    const lien = join(racine, 'tt-pg-memoire-dddddd');
    symlinkSync(cible, lien);

    expect(await nettoyerSemisOrphelins(racine, Date.now())).toEqual(['tt-pg-memoire-aaaaaa']);
    expect(existsSync(orphelin), 'le vieux semis a survécu au nettoyage').toBe(false);
    expect(existsSync(join(concurrent, 'base-migree.tar')), 'le semis d’une exécution concurrente a été supprimé').toBe(true);
    expect(existsSync(etranger), 'un dossier étranger a été supprimé').toBe(true);
    expect(existsSync(fichier), 'un fichier au nom de semis a été supprimé').toBe(true);
    expect(existsSync(join(cible, 'base-migree.tar')), 'la cible d’un lien a été vidée').toBe(true);
  });

  it('racine absente · ne lève pas, ne supprime rien', async () => {
    expect(await nettoyerSemisOrphelins(join(racine, 'absente'), Date.now())).toEqual([]);
  });
});

describe('semerBaseMigree · le globalSetup réel', () => {
  const racine = mkdtempSync(join(tmpdir(), 'tt-garde-semis-global-'));
  const avant = { TMPDIR: process.env.TMPDIR, image: process.env[VAR_INSTANTANE] };
  afterAll(() => {
    if (avant.TMPDIR === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = avant.TMPDIR;
    if (avant.image === undefined) delete process.env[VAR_INSTANTANE]; else process.env[VAR_INSTANTANE] = avant.image;
    rmSync(racine, { recursive: true, force: true });
  });

  it('au démarrage retire l’orphelin ; au teardown retire son propre dossier', async () => {
    const orphelin = join(racine, 'tt-pg-memoire-zzzzzz');
    mkdirSync(orphelin);
    writeFileSync(join(orphelin, 'base-migree.tar'), 'image d’une exécution tuée');
    const t = (Date.now() - AGE_ORPHELIN_MS - H) / 1000;
    utimesSync(orphelin, t, t);

    process.env.TMPDIR = racine;
    const teardown = await semerBaseMigree();
    const image = process.env[VAR_INSTANTANE]!;
    expect(existsSync(orphelin), 'le démarrage du semis n’a pas retiré l’orphelin').toBe(false);
    expect(dirname(dirname(image))).toBe(racine);
    expect(existsSync(image), 'l’image de cette exécution devrait exister').toBe(true);

    await teardown();
    expect(existsSync(dirname(image)), 'le teardown a laissé le dossier de semis').toBe(false);
    expect(readdirSync(racine)).toEqual([]);
  }, 120_000);
});
