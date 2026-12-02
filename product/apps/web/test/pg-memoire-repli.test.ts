import { describe, it, expect, vi, afterEach } from 'vitest';

/**
 * Repli de `pgMemoireBrut` (`helpers/pg-memoire.ts`) quand l'image du semis
 * DISPARAÎT au moment de la lire · teardown d'une autre exécution ou nettoyage
 * des semis orphelins (`helpers/semis-orphelins.ts`).
 *
 * On simule la course : `existsSync` répond « présent », `readFileSync` lève
 * ENOENT pour ce seul chemin (le reste du disque, dont les migrations, est lu
 * normalement). On lit le RÉSULTAT : une base migrée qui répond (les deux
 * membres de l'équipe plateforme semés par les migrations), et non une
 * exception. Une autre erreur que ENOENT doit, elle, remonter.
 *
 * Mutations faites (copie mktemp, restaurée, diff vide) :
 *  - `try` retiré de `lireImage` (lecture nue) ⇒ « ENOENT · image retirée
 *    pendant la lecture » remonte, le test du repli échoue ;
 *  - `catch` qui avale toute erreur ⇒ « une erreur autre que ENOENT a été
 *    avalée ».
 */

const course = vi.hoisted(() => ({ chemin: '', code: 'ENOENT' }));

vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs')>();
  const existsSync: typeof fs.existsSync = (p) => (p === course.chemin ? true : fs.existsSync(p));
  const readFileSync = ((p: Parameters<typeof fs.readFileSync>[0], ...reste: unknown[]) => {
    if (p === course.chemin) throw Object.assign(new Error(`${course.code} · image retirée pendant la lecture`), { code: course.code });
    return (fs.readFileSync as (...a: unknown[]) => unknown)(p, ...reste);
  }) as typeof fs.readFileSync;
  return { ...fs, existsSync, readFileSync, default: { ...fs, existsSync, readFileSync } };
});

import { VAR_INSTANTANE, pgMemoireBrut } from './helpers/pg-memoire';

const avant = process.env[VAR_INSTANTANE];
afterEach(() => {
  if (avant === undefined) delete process.env[VAR_INSTANTANE]; else process.env[VAR_INSTANTANE] = avant;
});

describe('pgMemoireBrut · image retirée entre existsSync et readFileSync', () => {
  it('ENOENT ⇒ repli sur une base migrée sur place, aucune exception', async () => {
    course.chemin = '/tmp/tt-pg-memoire-disparu/base-migree.tar';
    course.code = 'ENOENT';
    process.env[VAR_INSTANTANE] = course.chemin;
    const pg = await pgMemoireBrut();
    const n = (await pg.query<{ n: number }>('select count(*)::int as n from platform_staff')).rows[0]!.n;
    expect(n, 'la base de repli n’est pas la base migrée').toBe(2);
    await pg.close();
  }, 120_000);

  it('toute autre erreur de lecture remonte', async () => {
    course.chemin = '/tmp/tt-pg-memoire-interdit/base-migree.tar';
    course.code = 'EACCES';
    process.env[VAR_INSTANTANE] = course.chemin;
    let erreur: unknown = null;
    try { await (await pgMemoireBrut()).close(); } catch (e) { erreur = e; }
    expect((erreur as NodeJS.ErrnoException | null)?.code, 'une erreur autre que ENOENT a été avalée').toBe('EACCES');
  }, 120_000);
});
