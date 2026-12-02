import { afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Dossiers temporaires d'un fichier de test, SUPPRIMÉS à la fin de la suite qui
 * les déclare.
 *
 * Pourquoi · `fc-campagne-db` et `fc-reel-db` créaient leurs dossiers par
 * `mkdtempSync(tmpdir())` sans jamais les retirer : 12 dossiers laissés dans
 * `/tmp` à CHAQUE exécution (1 `fc-campagne-`, 10 `fc-reel-refus-`, 1
 * `fc-reel-ok-`, mesuré le 2/12 avec `TMPDIR` dédié). Constaté sur la machine de
 * développement : 3 380 `fc-campagne-*`, puis 2 820 `fc-reel-refus-*` et 282
 * `fc-reel-ok-*` accumulés.
 *
 * À appeler au niveau du fichier (ou d'un `describe`) pendant la collecte · le
 * `afterAll` est posé dans la suite courante. `creer()` s'appelle ensuite où
 * l'on veut (module, `beforeAll`, `it`). `dossiers-temporaires.test.ts` prouve
 * le RÉSULTAT : après la suite, les dossiers n'existent plus.
 */
export function dossiersTemporaires(prefixe: string): () => string {
  const crees: string[] = [];
  afterAll(() => {
    for (const d of crees.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  return () => {
    const d = mkdtempSync(join(tmpdir(), prefixe));
    crees.push(d);
    return d;
  };
}
