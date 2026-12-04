import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

/**
 * Aucune sortie de build ne doit pouvoir entrer dans le dépôt, même sous la
 * forme d'un LIEN SYMBOLIQUE.
 *
 * Pourquoi · `product/.gitignore` portait `.next/` (barre finale). Git ne
 * l'applique qu'aux dossiers : un lien `apps/web/.next -> /dev/shm/…` (build
 * hors disque, pratique courante des sessions) n'était pas ignoré, et une
 * branche l'a commité. Dans l'image Docker (`COPY apps ./apps`, sans
 * `.dockerignore`) le lien est mort : `next build` ne peut rien écrire dans
 * `.next`, le déploiement échoue à chaque tick.
 *
 * On interroge le VRAI moteur d'exclusion de Git (`git check-ignore
 * --no-index`) sur des chemins ABSENTS : Git les traite comme des fichiers,
 * exactement comme un lien symbolique. Un motif `x/` les laisse passer.
 *
 * Mutation faite (restaurée) : remettre `.next/` dans `product/.gitignore`
 * ⇒ « apps/web/sonde/.next ne serait pas ignoré ».
 */

const RACINE = resolve(__dirname, '../../../..');
const SORTIES = [
  'product/apps/web/sonde/.next',
  'product/apps/web/sonde/node_modules',
  'product/packages/sonde/dist',
  'product/sonde/.turbo',
  'product/apps/web/sonde/coverage',
];

/**
 * Vrai seulement si la règle qui exclut vient de `product/.gitignore` : un
 * fichier d'exclusion global du poste (`core.excludesFile`,
 * `.git/info/exclude`) ne doit pas rendre la garde verte à tort.
 */
function ignore(chemin: string): boolean {
  const r = spawnSync('git', ['check-ignore', '--no-index', '-v', chemin], { cwd: RACINE, encoding: 'utf8' });
  if (r.status !== 0 && r.status !== 1) throw new Error(`git check-ignore a échoué (${r.status}) · ${r.stderr}`);
  return r.status === 0 && r.stdout.startsWith('product/.gitignore:');
}

describe('dépôt · sorties de build ignorées, liens symboliques compris', () => {
  it.each(SORTIES)('%s (vu comme un lien) est ignoré', (chemin) => {
    expect(ignore(chemin), `${chemin.replace('product/', '')} ne serait pas ignoré`).toBe(true);
  });

  it('aucune sortie de build n’est suivie par Git', () => {
    const suivis = execFileSync('git', ['ls-files', '-z'], { cwd: RACINE, encoding: 'utf8' })
      .split('\0')
      .filter((p) => /(^|\/)(\.next|node_modules|\.turbo)(\/|$)/.test(p));
    expect(suivis, 'sortie de build commitée').toEqual([]);
  });
});
