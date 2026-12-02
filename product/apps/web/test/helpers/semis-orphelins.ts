/**
 * Règle pure · quels dossiers `tt-pg-memoire-*` sont des ORPHELINS qu'on peut
 * supprimer sans risque au démarrage d'une exécution vitest.
 *
 * Pourquoi · `semis-global.ts` dépose une image de base migrée (~44 Mo) dans
 * `tmpdir()/tt-pg-memoire-XXXXXX/` et ne la retire qu'à son teardown. Une
 * exécution tuée (137 mémoire, délai dépassé, Ctrl-C) n'a pas de teardown :
 * le dossier reste. Constaté le 2/12 : 16 dossiers, 634 Mo, en 14 h.
 *
 * Le danger est l'inverse · supprimer le dossier d'une exécution CONCURRENTE
 * encore en cours (plusieurs worktrees testent en parallèle sur la même
 * machine). L'image n'est écrite qu'une fois, au démarrage : l'âge du dossier
 * (mtime) est donc le temps écoulé depuis le début de son exécution. Un
 * dossier plus vieux que la plus longue exécution possible est orphelin.
 *
 * Seuil MESURÉ, pas posé d'instinct · durée de `@tiktrends/web:test` (vitest
 * run complet) sur la machine de développement chargée (charge 20-22, 4 vCPU,
 * plusieurs agents en parallèle), 2/12, journaux des portes :
 *
 *   | exécution                 | durée     |
 *   | ------------------------- | --------- |
 *   | jarvis-portes1b           | 1 436 s   |
 *   | marques-portes-1          | 1 636 s   |
 *   | jarvis-portes1f           | 2 642 s   |
 *   | portes-admin-couts        | 2 672 s   |
 *   | jarvis-portes1g           | 2 722 s   |
 *   | portes-admin-v2           | 2 722 s   |
 *   | portes-tmp-tests-2        | 2 873 s   |  ← maximum, 47,9 min
 *
 * 3 × le maximum = 2,4 h ; plancher demandé 2 h. On prend 3 h (3,8 × le
 * maximum). Même si une exécution dépassait ce seuil, les bases de ses
 * fichiers de test (`pgMemoire` / `pgMemoireBrut`) ne casseraient pas : sans
 * image, elles retombent sur `initdb` + migrations (plus lent, même base · repli
 * prouvé par `pg-memoire-repli.test.ts`). Seule la garde d'instantané
 * (`pg-memoire-instantane.test.ts`, « image du semis introuvable ») échouerait,
 * et c'est voulu : elle vérifie que l'image est servie.
 */

export const PREFIXE_SEMIS = 'tt-pg-memoire-';

/** Âge minimal (ms) d'un dossier de semis pour qu'il soit tenu pour orphelin. */
export const AGE_ORPHELIN_MS = 3 * 60 * 60 * 1000;

/** Nom exact que produit `mkdtemp(join(tmpdir(), PREFIXE_SEMIS))` : préfixe + 6 caractères. */
const NOM_SEMIS = /^tt-pg-memoire-[A-Za-z0-9]{6}$/;

export type EntreeTmp = { nom: string; dossier: boolean; mtimeMs: number };

/**
 * Noms des entrées à supprimer · dossiers de semis seulement (nom exact, pas un
 * lien ni un fichier), d'âge au moins `ageMinMs`. Une date dans le futur (horloge
 * reculée) n'est jamais orpheline.
 */
export function semisOrphelins(entrees: readonly EntreeTmp[], maintenantMs: number, ageMinMs: number = AGE_ORPHELIN_MS): string[] {
  return entrees
    .filter((e) => e.dossier && NOM_SEMIS.test(e.nom) && maintenantMs - e.mtimeMs >= ageMinMs)
    .map((e) => e.nom);
}
