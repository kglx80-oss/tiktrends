/**
 * Les directions artistiques · ce que le baril `@tiktrends/core` peut porter
 * sans livrer leur texte au navigateur : les CLÉS et les LIBELLÉS d'écran, le
 * type, et les deux formateurs (ils ne font que mettre en forme une direction
 * reçue, ils ne contiennent aucun fragment).
 *
 * Le texte des 14 directions (scène, lumière, typographie, disposition,
 * finition) vit dans `ad-directions.ts`, HORS du baril (serveur seulement).
 * Une garde vérifie que cette liste et la sienne ont les mêmes clés et les
 * mêmes libellés, dans le même ordre.
 *
 * Pur : ni base, ni réseau, ni modèle.
 */

export interface AdDirection {
  key: string;
  label: string;
  /** Ce que ça donne, en une ligne · pour choisir sans générer. */
  hint: string;
  /** Où le produit se trouve, et ce qui l'entoure. */
  scene: string;
  /** La lumière, nommée. */
  lumiere: string;
  /** Le registre typographique · absent, le modèle en invente un à chaque fois. */
  typo: string;
  /** Où la copie se pose par rapport au produit. */
  disposition: string;
  /** La finition · grain, contraste, étalonnage. */
  finition: string;
}

export interface DirectionPublique { key: string; label: string }

/** Clés et libellés d'écran des 14 directions · sans aucun fragment de texte. */
export const DIRECTIONS_PUBLIQUES: readonly DirectionPublique[] = [
  { key: 'studio', label: 'Studio packshot' },
  { key: 'lifestyle', label: 'Lifestyle capté' },
  { key: 'editorial', label: 'Éditorial magazine' },
  { key: 'nature', label: 'Nature organique' },
  { key: 'bold', label: 'Aplat pop' },
  { key: 'cinematic', label: 'Nuit cinématique' },
  { key: 'flatlay', label: 'Vue du dessus' },
  { key: 'energy', label: 'Énergie sport' },
  { key: 'preuve', label: 'Chiffre géant' },
  { key: 'temoignage', label: 'Témoignage' },
  { key: 'comparatif', label: 'Comparatif' },
  { key: 'promo', label: 'Promo assumée' },
  { key: 'main', label: 'En main' },
  { key: 'affiche', label: 'Affiche typographique' },
];

/** Le libellé d'écran d'une clé de direction · `null` si elle est inconnue. */
export function libelleDirection(key?: string | null): string | null {
  return key ? DIRECTIONS_PUBLIQUES.find((d) => d.key === key)?.label ?? null : null;
}

/**
 * La direction, écrite pour le modèle.
 *
 * Les quatre fragments sont NOMMÉS dans la consigne. Fondus en un paragraphe,
 * ils se diluent · un modèle qui lit « Typography: … » traite la typographie
 * comme une instruction, pas comme une ambiance.
 */
export function directionPrompt(d: AdDirection): string {
  return [
    `Scene: ${d.scene}`,
    `Lighting: ${d.lumiere}`,
    `Typography: ${d.typo}`,
    `Layout: ${d.disposition}`,
    `Finish: ${d.finition}`,
  ].join('\n');
}

/**
 * La direction pour une SCÈNE seule · sans typographie ni disposition.
 *
 * En mode composé, c'est nous qui posons le texte : demander au modèle un
 * registre typographique lui ferait écrire des mots qu'on recouvrirait, et
 * dicter une disposition réserverait de la place à un texte qui n'ira pas là.
 */
export function directionScenePrompt(d: AdDirection): string {
  return [`Scene: ${d.scene}`, `Lighting: ${d.lumiere}`, `Finish: ${d.finition}`].join('\n');
}
