import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AD_DIRECTIONS } from '../src/ad-directions';
import { DIRECTIONS_PUBLIQUES, libelleDirection } from '../src/ad-directions-publiques';
import { capturerDirections } from './directions-reference-commune';

/**
 * Le texte des 14 directions quitte le baril, SANS qu'aucun prompt ne change.
 *
 *  · non-régression stricte · `directionPrompt`, `directionScenePrompt`, le
 *    prompt de pub entière avec direction, `choisirDirection` et sa ligne, le
 *    libellé d'un gagnant · égaux au caractère près à la capture prise sur
 *    main d8108869 avant le déplacement (`fixtures/directions-prompts-main.json`) ;
 *  · ce que le baril garde (clés, libellés) est la même liste, dans le même
 *    ordre, que les directions complètes ;
 *  · le module public ne contient aucun fragment de texte.
 */
const MAIN = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'directions-prompts-main.json'), 'utf8'));

describe('directions hors du baril · aucun prompt ne change', () => {
  it('sorties égales au caractère près à la capture prise sur main', () => {
    const maintenant = JSON.parse(JSON.stringify(capturerDirections()));
    for (let i = 0; i < MAIN.directions.length; i++) {
      expect(maintenant.directions[i].prompt, `directionPrompt « ${MAIN.directions[i].key} » différent de main`).toBe(MAIN.directions[i].prompt);
      expect(maintenant.directions[i].scene, `directionScenePrompt « ${MAIN.directions[i].key} » différent de main`).toBe(MAIN.directions[i].scene);
    }
    expect(maintenant, 'une sortie des directions a changé · elle doit rester celle de main').toEqual(MAIN);
  });

  it('les clés et libellés du baril sont exactement ceux des directions complètes, dans le même ordre', () => {
    expect(DIRECTIONS_PUBLIQUES.map((d) => ({ key: d.key, label: d.label })), 'clés ou libellés publics différents des directions complètes').toEqual(AD_DIRECTIONS.map((d) => ({ key: d.key, label: d.label })));
    expect(libelleDirection('affiche')).toBe('Affiche typographique');
    expect(libelleDirection('inconnue')).toBeNull();
  });

  it('le module public (dans le baril) ne contient aucun fragment de texte des directions', () => {
    const source = readFileSync(join(__dirname, '..', 'src', 'ad-directions-publiques.ts'), 'utf8');
    for (const d of AD_DIRECTIONS) {
      for (const [nom, f] of Object.entries({ hint: d.hint, scene: d.scene, lumiere: d.lumiere, typo: d.typo, disposition: d.disposition, finition: d.finition })) {
        expect(source.includes(f), `fragment ${nom} de « ${d.key} » écrit dans le module public du baril`).toBe(false);
      }
    }
  });
});
