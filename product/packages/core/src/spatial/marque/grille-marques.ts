/**
 * Spatial · la GRILLE DE MARQUES (`.brands` · `.bcard`) · le nombre de
 * colonnes selon la largeur MESURÉE de la grille. Pur.
 *
 * ── Le défaut mesuré (banc local, 2026-12-01, groupe G4) ─────────────────────
 *
 * La feuille de la maquette pose `.brands{grid-template-columns:repeat(3,
 * minmax(0,1fr))}` et aucune règle mobile · à 390 px de large, chaque carte
 * fait ~104 px (liste `/brands`) et ~91 px (Réglages › Espace, la grille vit
 * dans une tuile). Les noms se coupent lettre par lettre, un nom long déborde
 * sur la carte voisine (`div.bcard > strong` · +24 px à 390, +34 à 360 ;
 * +37 / +47 dans Espace, où il recouvre « Vélo Urbain »), la ligne des
 * comptes aussi (+24 / +34), « Rendre active » sort de sa carte, « Ouvrir la
 * fiche » passe sur deux lignes.
 *
 * `spatial.css` est figée à l'octet (garde `spatial-fondation`) · la grille
 * reçoit donc un style en ligne, et SEULEMENT quand elle tient moins de trois
 * colonnes · à 1440 (et partout où trois cartes tiennent) rien n'est posé, la
 * parité avec la maquette tient.
 *
 * ── La règle ─────────────────────────────────────────────────────────────────
 *
 * Autant de colonnes que la grille en tient sans qu'aucune carte ne descende
 * sous sa largeur minimale (`CARTE_MARQUE_MIN_PX`), écart de la feuille
 * compris (10 px), entre 1 et les 3 de la maquette. Une largeur inconnue
 * (rendu serveur, avant la mesure) · les 3 de la maquette.
 *
 * Deux cartes, deux minimums, mesurés au banc (application construite,
 * Chromium, cibles tactiles de 44 px posées · police et graisse réelles) ·
 *
 * | carte                        | ce qui doit tenir sur une ligne                          | mesuré                     | minimum |
 * | ---------------------------- | -------------------------------------------------------- | -------------------------- | ------- |
 * | liste `/brands` (`liste`)    | « Ouvrir la fiche » et « Supprimer » côte à côte         | 114 + 6 + 116 + 22 = 258 px | 260 px  |
 * | Réglages › Espace (`espace`) | le mot le plus long d'un nom (« Extraordinairement »)    | 117 + 22 = 139 px           | 140 px  |
 *
 * (22 px · le rembourrage de la carte, 10 + 10, et sa bordure, 1 + 1 ; 6 px ·
 * l'écart des gestes. « Nord-Pas-de-Calais », 122 px, se coupe à ses traits
 * d'union, sans aide.)
 *
 * La carte de la liste porte trois gestes · sous 260 px ils s'empilent un par
 * ligne et la carte s'allonge pour rien · une colonne pleine se lit mieux.
 * Celle d'Espace ne porte qu'un logo, un nom et une ligne · deux colonnes y
 * tiennent dès 290 px de grille.
 *
 * Largeur de la grille (px) et colonnes, mesurées au banc ·
 *
 * | écran             | 1440     | 390     | 360     | 320     |
 * | ----------------- | -------- | ------- | ------- | ------- |
 * | liste `/brands`   | 1028 · 3 | 332 · 1 | 302 · 1 | 262 · 1 |
 * | Réglages › Espace |  468 · 3 | 294 · 2 | 264 · 1 | 224 · 1 |
 *
 * Avant · 3 colonnes partout · cartes de 104 / 94 / 81 px (liste), 91 / 81 /
 * 68 px (Espace), 7 à 9 éléments par carte sortis de leur carte (liste), le
 * nom long d'Espace coupé en plein mot sur la carte voisine. À 1440, aucun
 * style n'est posé · cartes, hauteur de page et colonnes identiques
 * (liste 3 × 336 px, Espace 3 × 149 px · 3 × 140 + 2 × 10 = 440 ≤ 468).
 *
 * ── Les noms ─────────────────────────────────────────────────────────────────
 *
 * Un nom de marque passe À LA LIGNE, entre ses mots, et ne se coupe au milieu
 * d'un mot que si ce mot seul est plus large que la carte
 * (`overflow-wrap:anywhere`, le filet). Pas d'ellipse · la carte est la seule
 * place où le nom se lit en entier avant d'ouvrir la fiche, et deux marques
 * aux noms proches (« Maison Solène », « Maison Solène Suisse ») ne doivent
 * jamais se confondre en « Maison Solè… ». La hauteur en plus est bornée par
 * la longueur du nom et partagée par la rangée.
 */

/** Les colonnes de la maquette (`.brands`, `spatial.css`). Recopié · la garde web relit la feuille. */
export const COLONNES_GRILLE_MARQUES_MAQUETTE = 3;
/** L'écart entre deux cartes (`.brands{gap:10px}`). Recopié · la garde web relit la feuille. */
export const ECART_GRILLE_MARQUES_PX = 10;

export type CarteMarque = 'liste' | 'espace';

/** La largeur sous laquelle une carte ne descend pas (px CSS) · voir le tableau mesuré ci-dessus. */
export const CARTE_MARQUE_MIN_PX: Readonly<Record<CarteMarque, number>> = { liste: 260, espace: 140 };

/** Le nombre de colonnes que tient une grille de `largeur` px (1 à 3) · 3 pour une largeur inconnue. */
export function colonnesGrilleMarques(largeur: number | null | undefined, carte: CarteMarque): number {
  if (largeur == null || !Number.isFinite(largeur) || largeur <= 0) return COLONNES_GRILLE_MARQUES_MAQUETTE;
  const min = CARTE_MARQUE_MIN_PX[carte];
  const tient = Math.floor((largeur + ECART_GRILLE_MARQUES_PX) / (min + ECART_GRILLE_MARQUES_PX));
  return Math.max(1, Math.min(COLONNES_GRILLE_MARQUES_MAQUETTE, tient));
}

/**
 * Le style en ligne de la grille (propriétés React) · `null` aux colonnes de la
 * maquette, pour que le bureau et le rendu serveur gardent la parité.
 */
export function styleGrilleMarques(colonnes: number): { gridTemplateColumns: string } | null {
  if (colonnes >= COLONNES_GRILLE_MARQUES_MAQUETTE) return null;
  return { gridTemplateColumns: `repeat(${Math.max(1, Math.floor(colonnes))},minmax(0,1fr))` };
}

/**
 * Le style en ligne d'un TEXTE de la carte (nom, ligne, comptes) · il passe à
 * la ligne entre ses mots, et au milieu d'un mot plus large que la carte
 * seulement. Posé partout (bureau compris) · sans effet tant que le texte tient.
 */
export const STYLE_TEXTE_CARTE_MARQUE = { overflowWrap: 'anywhere' } as const;
