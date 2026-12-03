/**
 * Les sorties des directions artistiques figées sur main (capture prise sur
 * d8108869 avant le déplacement des fragments hors du baril ·
 * `fixtures/directions-prompts-main.json`). Le calcul est écrit UNE fois ici :
 * la capture et la garde de non-régression l'appellent toutes les deux.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AD_DIRECTIONS, directionByKey, directionPrompt, directionScenePrompt } from '../src/ad-directions';
import { promptPubEntiere } from '../src/production-mode';
import { choisirDirection, ligneDirection, type RecetteStyleLue } from '../src/studios/image/idee-angle';
import { libelleGagnant } from '../src/adsmap/essai-resultat';

const RECETTES = (JSON.parse(readFileSync(join(__dirname, '../../../../docs/studios-v2/02-PROMPTS.json'), 'utf8')) as { styleRecipes: RecetteStyleLue[] }).styleRecipes;

/** Intentions de style · chaque libellé, les formes explicites, une négation, une égalité, une recette, du vide. */
const INTENTIONS = [
  ...AD_DIRECTIONS.map((d) => d.label),
  ...AD_DIRECTIONS.map((d) => `direction ${d.key}`),
  'Nuit cinématique, contre-jour', 'pas de nuit cinématique', 'Vue du dessus ou nuit cinématique', 'direction artistique en main',
  'Papier découpé, tons pastel', 'Décor modelé ludique', 'lumière douce', '',
];

export function capturerDirections() {
  // `choisirDirection` reçoit les directions en paramètre après le déplacement ;
  // sur main, l'argument en trop est ignoré · même appel des deux côtés.
  const choisir = choisirDirection as unknown as (i: string, r: readonly RecetteStyleLue[], d: unknown) => ReturnType<typeof choisirDirection>;
  return {
    directions: AD_DIRECTIONS.map((d) => ({ key: d.key, label: d.label, prompt: directionPrompt(d), scene: directionScenePrompt(d) })),
    parCle: AD_DIRECTIONS.map((d) => directionByKey(d.key)?.key ?? null).concat([directionByKey('inconnue')?.key ?? null, directionByKey(null)?.key ?? null]),
    pubEntiere: ['studio', 'editorial', 'affiche'].map((k) => promptPubEntiere({ copie: { headline: 'Une accroche' }, sceneBrief: 'bottle on a pool edge', avecProduit: true, direction: directionByKey(k) })),
    choix: INTENTIONS.map((i) => {
      const d = choisir(i, RECETTES, AD_DIRECTIONS);
      return { intention: i, choix: d, ligne: d ? ligneDirection(d) : null };
    }),
    libelles: [...AD_DIRECTIONS.map((d) => d.key), 'inconnue'].map((k) => libelleGagnant({ variable: 'univers', valeur: k } as never)),
  };
}
