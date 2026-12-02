import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dossiersTemporaires } from './helpers/dossiers-temporaires';

/**
 * Garde du nettoyage des dossiers temporaires de test
 * (`test/helpers/dossiers-temporaires.ts`).
 *
 * On lit le RÉSULTAT sur disque : une suite crée deux dossiers (dont un rempli,
 * avec un sous-dossier), et la suite SUIVANTE constate qu'ils n'existent plus.
 * Vitest exécute les `describe` d'un fichier dans l'ordre, et le `afterAll` de
 * la première suite passe avant la seconde.
 *
 * Mutations faites (copie mktemp, restaurée, diff vide) :
 *  - retirer le `rmSync` du `afterAll` ⇒ « … a survécu à la fin de sa suite » ;
 *  - `rmSync` sans `recursive` ⇒ le `afterAll` lève « rm returned EISDIR » et
 *    « … a survécu à la fin de sa suite ».
 */

const vus: string[] = [];

describe('une suite qui crée des dossiers temporaires', () => {
  const creer = dossiersTemporaires('tt-garde-nettoyage-');

  it('les crée, réels et inscriptibles', () => {
    const plein = creer();
    writeFileSync(join(plein, 'preuve.json'), '{}');
    mkdirSync(join(plein, 'F01'));
    writeFileSync(join(plein, 'F01', 'oracle.json'), '{}');
    vus.push(plein, creer());
    for (const d of vus) expect(existsSync(d), `${d} aurait dû être créé`).toBe(true);
  });
});

describe('après la fin de cette suite', () => {
  it('ses dossiers temporaires n’existent plus', () => {
    expect(vus).toHaveLength(2);
    for (const d of vus) expect(existsSync(d), `${d} a survécu à la fin de sa suite`).toBe(false);
  });
});
