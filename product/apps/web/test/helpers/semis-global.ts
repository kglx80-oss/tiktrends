import { lstat, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VAR_INSTANTANE, imageBaseMigree } from './pg-memoire';
import { PREFIXE_SEMIS, semisOrphelins, type EntreeTmp } from './semis-orphelins';

/**
 * Supprime, dans `racine`, les dossiers de semis laissés par des exécutions
 * tuées avant leur teardown (règle et seuil mesuré : `semis-orphelins.ts`).
 * Ne lève jamais : un nettoyage raté ne doit pas faire échouer les tests.
 * Rend les noms supprimés.
 */
export async function nettoyerSemisOrphelins(racine: string, maintenantMs: number): Promise<string[]> {
  let noms: string[];
  try {
    noms = (await readdir(racine)).filter((n) => n.startsWith(PREFIXE_SEMIS));
  } catch {
    return [];
  }
  const entrees: EntreeTmp[] = [];
  for (const nom of noms) {
    try {
      const s = await lstat(join(racine, nom));
      entrees.push({ nom, dossier: s.isDirectory(), mtimeMs: s.mtimeMs });
    } catch { /* disparu entre-temps */ }
  }
  const supprimes: string[] = [];
  for (const nom of semisOrphelins(entrees, maintenantMs)) {
    try {
      await rm(join(racine, nom), { recursive: true, force: true });
      supprimes.push(nom);
    } catch { /* droits, course · on laisse */ }
  }
  return supprimes;
}

/**
 * globalSetup vitest · migre UNE base pglite pour toute l'exécution et en publie
 * l'image aux fichiers de test (voir `pg-memoire.ts`). Le processus principal
 * pose la variable avant de lancer les workers, qui en héritent.
 *
 * Au démarrage, retire d'abord les dossiers de semis orphelins (exécutions
 * tuées sans teardown) · seuls ceux d'au moins 3 h, jamais celui d'une
 * exécution concurrente.
 */
export default async function semerBaseMigree(): Promise<() => Promise<void>> {
  await nettoyerSemisOrphelins(tmpdir(), Date.now());
  const dossier = await mkdtemp(join(tmpdir(), PREFIXE_SEMIS));
  const chemin = join(dossier, 'base-migree.tar');
  await writeFile(chemin, await imageBaseMigree());
  process.env[VAR_INSTANTANE] = chemin;
  return async () => {
    delete process.env[VAR_INSTANTANE];
    await rm(dossier, { recursive: true, force: true });
  };
}
