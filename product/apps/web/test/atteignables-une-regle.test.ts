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
 * `packages/core/src/acces-par-identifiant.ts`) ; une seule porte web
 * (`getMarquesAtteignables`), que `getPorteeMarques` relaie ; une seule
 * lecture de session (`lib/portee-socle.ts`) ; un seul filtre SQL et un seul
 * test de ligne. Cette garde refuse qu'une troisième définition réapparaisse,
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
      ou(/marquesALire\(\s*\{\s*active\s*:\s*null\b/),
      'une deuxième définition des marques atteignables · appeler `getMarquesAtteignables` (lib/portee-identifiant.ts), ou `marquesAtteignables` au noyau',
    ).toEqual(['packages/core/src/acces-par-identifiant.ts']);
  });

  it('côté application, une seule porte appelle la règle du noyau', () => {
    const appelants = ou(/\bmarquesAtteignables\(/).filter((f) => f.startsWith('apps/'));
    expect(appelants, 'la règle du noyau appelée hors de la porte · passer par `getMarquesAtteignables`').toEqual(['apps/web/lib/portee-identifiant.ts']);
  });

  it('chaque pièce n’est définie qu’une fois', () => {
    const definie = (nom: string) => ou(new RegExp(`(function\\s+${nom}\\b|\\b(const|let)\\s+${nom}\\s*=)`));
    expect(definie('marquesAtteignables')).toEqual(['packages/core/src/acces-par-identifiant.ts']);
    expect(definie('objetAtteignable')).toEqual(['packages/core/src/acces-par-identifiant.ts']);
    expect(definie('getMarquesAtteignables')).toEqual(['apps/web/lib/portee-identifiant.ts']);
    expect(definie('filtreMarquesLisibles'), 'un deuxième filtre SQL de portée').toEqual(['apps/web/lib/portee-socle.ts']);
    expect(definie('ligneLisible'), 'un deuxième test de ligne de portée').toEqual(['apps/web/lib/portee-socle.ts']);
  });

  it('une seule lecture des restrictions de marque dans les portes hors Studios', () => {
    const lecteurs = ou(/studioMemberBrandScopes/).filter((f) => f.startsWith('apps/web/lib/') && !f.startsWith('apps/web/lib/studios/'));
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

  it('`ligneLisible` avec les communs rend `objetAtteignable`, ligne par ligne', () => {
    for (const p of portees) for (const b of [null, 'a1', 'a2', 'z']) {
      expect(socle.ligneLisible(b, p, { communs: true }), `${b} · ${JSON.stringify(p)}`).toBe(objetAtteignable(b, p));
    }
  });
});
