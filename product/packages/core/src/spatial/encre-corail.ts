import type { SectionSpatiale } from './types';

/**
 * Spatial · l'ENCRE posée sur le corail. Pur.
 *
 * La feuille de la maquette (figée à l'octet) donne à chaque section son
 * accent (`body[data-sec=X]{--acc;--acc2;--on}`) · le dégradé plein des
 * onglets actifs, des boutons principaux, de l'entrée active du rail, des
 * pastilles, et son encre `--on` (36 règles l'emploient). La section sans
 * règle à elle, l'Accueil, garde l'accent de `:root` · le CORAIL
 * (`#f43f73` → `#ff8a3d`), avec une encre BLANCHE.
 *
 * Mesuré au banc (main 6cb383ab, Chromium, capture du fond réel texte rendu
 * transparent, rapport sur la médiane du fond · 1440 × 900 et 390 × 844,
 * sombre et clair, mêmes valeurs) · blanc sur le milieu du dégradé (≈ `#f96458`) ·
 *
 *  | texte                                   | taille, graisse | seuil | mesuré |
 *  | --------------------------------------- | --------------- | ----- | ------ |
 *  | onglet actif « Accueil » (sous-nav)     | 13 px, 500      | 4,5   | 2,99   |
 *  | bouton « Voir les lots à conclure »     | 12,5 px, 600    | 4,5   | 3,00   |
 *  | bouton « Commencer » (marque vide)      | 12,5 px, 600    | 4,5   | 3,02   |
 *  | pastille de la cloche (« 3 »)           | 10,5 px, 700    | 4,5   | 3,08   |
 *  | initiale du logo de marque (rail)       | 17,5 px, 700    | 4,5   | 3,00   |
 *
 * Aucun de ces textes n'est « grand » au sens WCAG (24 px, ou 18,66 px gras) ·
 * le seuil est 4,5:1 partout. Aux deux arrêts du dégradé, le blanc fait 3,62
 * (`#f43f73`) et 2,35 (`#ff8a3d`).
 *
 * Le correctif garde le corail et change l'encre · celle de la palette V5
 * (`--on-accent` du sombre de `packages/ui/tokens.css`, `#120810`), qui a déjà
 * fait ce choix pour son propre rose (« le blanc sur le dégradé plafonne à
 * ~3,49:1 »), et que la maquette fait elle-même pour la section Marque
 * (`#2a0a10` sur `#fb7185` → `#f59e0b`). Sur le corail · 5,44 (`#f43f73`) et
 * 8,39 (`#ff8a3d`). Le thème clair Spatial (`spatial-clair.css`) garde le même
 * dégradé et la même `var(--on)` · même mesure, même correctif. ADMIN+ (ambre,
 * `--on:#1a1100`) n'est pas touché.
 *
 * Restent sous 4,5 avec leur encre blanche, hors de ce correctif (le noir n'y
 * suffit pas non plus · il faudrait assombrir le dégradé, une décision
 * d'identité) · Studios (`#8b5cf6` → `#ec4899` · 4,23 et 3,53 aux arrêts,
 * 4,07 à 4,17 au pixel sur « Projets », « Tous · 5 », « Nouveau projet » ;
 * encre sombre 4,43 sur le violet) et Bibliothèque (`#3b82f6` → `#8b5cf6` ·
 * 3,68 et 4,23).
 * La garde les déclare (`DETTE_ENCRE_ACCENT`) · la liste ne peut pas grandir.
 */

/** L'encre sur le corail · `--on-accent` du sombre de `tokens.css` (garde · égalité). */
export const ENCRE_SUR_CORAIL = '#120810';

/** Les sections qui gardent l'accent de `:root` (le corail) · aucune règle `body[data-sec=X]` ne le remplace. */
export const SECTIONS_AU_CORAIL: readonly SectionSpatiale[] = ['accueil'];

/**
 * Les sections dont l'encre de la maquette reste sous 4,5:1 sur leur dégradé,
 * mesurées et laissées hors de ce correctif (voir plus haut) · la garde refuse
 * toute autre section sous le seuil.
 */
export const DETTE_ENCRE_ACCENT: Readonly<Partial<Record<SectionSpatiale, string>>> = {
  studios: 'blanc sur #8b5cf6 → #ec4899 · 4,23 et 3,53 · l’encre sombre fait 4,43 sur le violet · assombrir le dégradé est une décision d’identité',
  bibliotheque: 'blanc sur #3b82f6 → #8b5cf6 · 3,68 et 4,23 · même cas que Studios (violet)',
};

/** L'encre à poser sur le dégradé d'accent d'une section · `null` · celle de la maquette convient. */
export function encreSurAccent(section: SectionSpatiale | null | undefined): string | null {
  return section && SECTIONS_AU_CORAIL.includes(section) ? ENCRE_SUR_CORAIL : null;
}

/**
 * Le style en ligne de `<body>` · la variable `--on` de la section, posée au
 * rendu serveur (layout racine) et à chaque changement de section (coquille).
 * Un style en ligne l'emporte sur `:root{--on}` · aucune autre section n'en
 * reçoit (leur `body[data-sec=X]{--on}` reste la règle).
 */
export function styleEncreSection(section: SectionSpatiale | null | undefined): { '--on': string } | undefined {
  const encre = encreSurAccent(section);
  return encre ? { '--on': encre } : undefined;
}
