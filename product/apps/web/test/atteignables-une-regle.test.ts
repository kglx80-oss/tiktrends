import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { schema } from '@tiktrends/db';
import { objetAtteignable, type MarquesALire } from '@tiktrends/core';
import * as brands from '../lib/brands';
import * as socle from '../lib/portee-socle';
import { filtreAtteignables } from '../lib/portee-identifiant';

/**
 * UNE règle des marques ATTEIGNABLES · « les marques qu'une écriture ou un
 * accès par identifiant peut atteindre, indépendamment de la marque active ».
 *
 * Le défaut réparé · deux définitions coexistaient. `getPorteeMarques().
 * atteignables` (`lib/brands.ts`, écritures de la Veille) se calculait par
 * `marquesALire({ active: null, … })` sur sa propre lecture, et
 * `getMarquesAtteignables` (`lib/portee-identifiant.ts`, routes et actions par
 * id) par `marquesAtteignables` sur une AUTRE lecture, avec son propre `cache`,
 * son propre filtre SQL (`filtreAtteignables`, copie de
 * `filtreMarquesLisibles` avec les communs) et une décision opposée sans base
 * (`'toutes'` d'un côté, `[]` de l'autre).
 *
 * Désormais · la règle pure au noyau (`marquesAtteignables`,
 * `packages/core/src/acces-par-identifiant.ts`) ; un seul calcul web
 * (`atteignablesDepuis`), par lequel passent les deux portes
 * (`getMarquesAtteignables`, `getPorteeMarques`) ; une seule lecture de
 * session (`lib/portee-socle.ts`) ; un seul filtre SQL et un seul test de
 * ligne. Cette garde refuse qu'une troisième définition réapparaisse,
 * et vérifie que les alias rendent EXACTEMENT ce que rend l'original.
 */
const PRODUIT = join(process.cwd(), '../..');
const RACINES = [
  'packages/core/src', 'packages/db/src', 'packages/ai/src', 'packages/integrations/src', 'packages/ui/src',
  'apps/web/app', 'apps/web/lib', 'apps/web/components', 'apps/web/spatial', 'apps/workers/src',
];
const fichiers: string[] = [];
const parcourir = (d: string) => {
  let noms: string[];
  try { noms = readdirSync(d); } catch { return; }
  for (const n of noms) {
    if (n === 'node_modules' || n.startsWith('.')) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) parcourir(p); else if (/\.tsx?$/.test(n)) fichiers.push(p);
  }
};
for (const r of RACINES) parcourir(join(PRODUIT, r));
const rel = (f: string) => relative(PRODUIT, f);
const ou = (motif: RegExp) => fichiers.filter((f) => motif.test(readFileSync(f, 'utf8'))).map(rel).sort();

describe('marques atteignables · une seule règle', () => {
  it('on parcourt bien le noyau et l’application (la garde ne regarde pas dans le vide)', () => {
    const vus = fichiers.map(rel);
    expect(vus).toContain('packages/core/src/acces-par-identifiant.ts');
    expect(vus).toContain('apps/web/lib/brands.ts');
    expect(vus).toContain('apps/web/app/actions/inspo.ts');
    expect(fichiers.length).toBeGreaterThan(500);
  });

  it('la règle « sans marque active » n’est écrite qu’au noyau, dans `marquesAtteignables`', () => {
    expect(
      // Clés dans n'importe quel ordre · `{ marquesDuWorkspace, active: null }` compris.
      ou(/marquesALire\(\s*\{[^}]*\bactive\s*:\s*null\b/),
      'une deuxième définition des marques atteignables · appeler `getMarquesAtteignables` (lib/portee-identifiant.ts), ou `marquesAtteignables` au noyau',
    ).toEqual(['packages/core/src/acces-par-identifiant.ts']);
  });

  it('côté application, une seule porte appelle la règle du noyau', () => {
    const appelants = ou(/\bmarquesAtteignables\(/).filter((f) => f.startsWith('apps/'));
    expect(appelants, 'la règle du noyau appelée hors de la porte · passer par `getMarquesAtteignables`').toEqual(['apps/web/lib/portee-identifiant.ts']);
    // …et une seule fois · dans `atteignablesDepuis`, le calcul des deux portes.
    const source = readFileSync(join(PRODUIT, 'apps/web/lib/portee-identifiant.ts'), 'utf8');
    expect(source.match(/\bmarquesAtteignables\(/g), 'la règle du noyau appelée deux fois dans la porte · un seul calcul, `atteignablesDepuis`').toHaveLength(1);
  });

  it('les deux portes passent par le même calcul, `atteignablesDepuis`', () => {
    expect(ou(/\batteignablesDepuis\(/).filter((f) => !f.includes('/test/')), 'une porte des marques atteignables qui ne passe pas par `atteignablesDepuis`')
      .toEqual(['apps/web/lib/brands.ts', 'apps/web/lib/portee-identifiant.ts']);
    expect(readFileSync(join(PRODUIT, 'apps/web/lib/brands.ts'), 'utf8'), '`getPorteeMarques` calcule ses atteignables à côté du calcul commun')
      .toMatch(/atteignables:\s*atteignablesDepuis\(/);
    expect(readFileSync(join(PRODUIT, 'apps/web/lib/portee-identifiant.ts'), 'utf8'), '`getMarquesAtteignables` calcule à côté du calcul commun')
      .toMatch(/getMarquesAtteignables = cache\([\s\S]*?return atteignablesDepuis\(/);
  });

  it('chaque pièce n’est définie qu’une fois', () => {
    const definie = (nom: string) => ou(new RegExp(`(function\\s+${nom}\\b|\\b(const|let)\\s+${nom}\\s*=)`));
    expect(definie('marquesAtteignables')).toEqual(['packages/core/src/acces-par-identifiant.ts']);
    expect(definie('objetAtteignable')).toEqual(['packages/core/src/acces-par-identifiant.ts']);
    expect(definie('getMarquesAtteignables')).toEqual(['apps/web/lib/portee-identifiant.ts']);
    expect(definie('atteignablesDepuis')).toEqual(['apps/web/lib/portee-identifiant.ts']);
    expect(definie('filtreMarquesLisibles'), 'un deuxième filtre SQL de portée').toEqual(['apps/web/lib/portee-socle.ts']);
    expect(definie('ligneLisible'), 'un deuxième test de ligne de portée').toEqual(['apps/web/lib/portee-socle.ts']);
  });

  it('une seule lecture des restrictions de marque dans les portes hors Studios', () => {
    // Hors champ · les Studios (`lib/studios/`, leur propre garde), la gestion
    // des restrictions (`app/actions/membres.ts`) et le décompte qui bloque la
    // suppression d'une marque (`app/actions/brands.ts`).
    const HORS = ['apps/web/lib/studios/', 'apps/web/app/actions/membres.ts', 'apps/web/app/actions/brands.ts'];
    const lecteurs = ou(/studioMemberBrandScopes/).filter((f) => (f.startsWith('apps/web/lib/') || f.startsWith('apps/web/app/')) && !HORS.some((h) => f.startsWith(h)));
    expect(lecteurs, 'une deuxième lecture (et un deuxième `cache`) des restrictions · lire par `lib/portee-socle.ts`').toEqual(['apps/web/lib/portee-socle.ts']);
  });
});

describe('marques atteignables · les alias rendent ce que rend l’original', () => {
  const dialecte = new PgDialect();
  const texte = (s: ReturnType<typeof and>) => dialecte.sqlToQuery(s!);
  const A = schema.assets;
  const portees: MarquesALire[] = ['toutes', [], ['a1'], ['a1', 'a2']];

  it('`lib/brands` réexporte le filtre et le test de ligne du socle, pas une copie', () => {
    expect(brands.filtreMarquesLisibles).toBe(socle.filtreMarquesLisibles);
    expect(brands.ligneLisible).toBe(socle.ligneLisible);
  });

  it('`filtreAtteignables` pose exactement `filtreMarquesLisibles` avec les communs', () => {
    for (const p of portees) {
      const a = filtreAtteignables(A.brandId, p);
      const b = socle.filtreMarquesLisibles(A.brandId, p, { communs: true });
      if (b === undefined) { expect(a).toBeUndefined(); continue; }
      expect(texte(and(eq(A.workspaceId, 'ws'), a)), JSON.stringify(p)).toEqual(texte(and(eq(A.workspaceId, 'ws'), b)));
    }
  });

  it('`ligneLisible` · la table de main, valeur absente comprise (fermée)', () => {
    // [brandId, lisibles, communs, attendu] · le verdict de main (70d18562), tel quel.
    const TABLE: Array<[string | null | undefined, MarquesALire, boolean, boolean]> = [
      [null, 'toutes', true, true], [null, 'toutes', false, true],
      [undefined, 'toutes', true, true], [undefined, 'toutes', false, true],
      [null, ['a1'], true, true], [null, ['a1'], false, false],
      [undefined, ['a1'], true, false], [undefined, ['a1'], false, false],
      [null, [], true, true], [null, [], false, false],
      [undefined, [], true, false], [undefined, [], false, false],
      ['a1', ['a1'], true, true], ['a1', ['a1'], false, true],
      ['a2', ['a1'], true, false], ['a2', ['a1'], false, false],
      ['a1', [], true, false], ['a1', 'toutes', false, true],
    ];
    const ecarts = TABLE.filter(([b, p, communs, attendu]) => socle.ligneLisible(b as string | null, p, { communs }) !== attendu)
      .map(([b, p, communs, attendu]) => `${String(b)} · ${JSON.stringify(p)} · communs ${communs} · attendu ${attendu}`);
    expect(ecarts, 'une ligne sans marque connue (undefined) lisible malgré un filtre · ou la règle de main changée').toEqual([]);
  });

  it('`ligneLisible` avec les communs rend `objetAtteignable`, ligne par ligne', () => {
    for (const p of portees) for (const b of [null, 'a1', 'a2', 'z']) {
      expect(socle.ligneLisible(b, p, { communs: true }), `${b} · ${JSON.stringify(p)}`).toBe(objetAtteignable(b, p));
    }
  });
});
