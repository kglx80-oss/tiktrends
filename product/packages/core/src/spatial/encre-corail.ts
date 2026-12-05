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
 *  | initiale de « Tous les modules »        | 11,5 px, 700    | 4,5   | ≤ 3,62 (arrêts) |
 *  | sous-titre actif du rail ouvert (75 %)  | 11 px           | 4,5   | 1,90 (arrêts) |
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
 * Le sous-titre de l'entrée active du rail ouvert est peint par la feuille
 * en `color-mix(var(--on) 75%, transparent)` · même avec l'encre du corail,
 * 4,03:1 à l'arrêt `#f43f73`. La coquille lui pose l'encre PLEINE (5,44), sur
 * le corail seulement (`spatial.css` reste figé).
 *
 * Restent avec leur encre blanche, hors de ce correctif · Studios (`#8b5cf6` →
 * `#ec4899`) et Bibliothèque (`#3b82f6` → `#8b5cf6`). Les deux métriques
 * (banc, 1440 × 900 et 390 × 844, sombre et clair · au pixel, l'encre
 * sombre SIMULÉE par `--on` posé sur `<body>`) ·
 *
 *  | section      | encre     | arrêts (min) | pixel, médiane du fond | pixel, 5 % les pires |
 *  | ------------ | --------- | ------------ | ---------------------- | -------------------- |
 *  | Studios      | blanc     | 3,53         | 4,07 à 4,17            | 3,88 à 4,09          |
 *  | Studios      | `#120810` | 4,64         | 4,71 à 4,83            | 4,64 à 4,68          |
 *  | Studios      | noir      | 4,96         | ·                      | ·                    |
 *  | Bibliothèque | blanc     | 3,68         | 3,85 à 4,11            | 1,04 à 3,98 (¹)      |
 *  | Bibliothèque | `#120810` | 4,64         | 4,79 à 5,11            | 3,84 à 4,96 (¹)      |
 *  | Bibliothèque | noir      | 4,96         | ·                      | ·                    |
 *
 * (¹) le bouton « Nouveau » au téléphone · la boîte du texte touche le bord du
 * bouton · ses pires pixels sont hors du dégradé (le blanc y tombe à 1,04).
 * Textes mesurés · « Projets », « Tous · 5 » (13 px, 500), « Nouveau projet »
 * (15 px, 600), pastille « 3 » (10,5 px, 700), « Nouveau » (14 px, 600).
 *
 * L'encre sombre PASSE 4,5 sur les deux sections, aux arrêts et au pixel, mais
 * de peu (0,14 à 0,45 au-dessus du seuil) · l'étendre est une décision laissée
 * au propriétaire. D'ici là, la garde les déclare (`DETTE_ENCRE_ACCENT`) · la
 * liste ne peut pas grandir.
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
  studios: 'blanc sur #8b5cf6 → #ec4899 · 3,53 aux arrêts, 4,07 au pixel · l’encre sombre y passerait de peu (4,64 aux arrêts, 4,71 au pixel) · décision du propriétaire',
  bibliotheque: 'blanc sur #3b82f6 → #8b5cf6 · 3,68 aux arrêts, 3,85 au pixel · l’encre sombre y passerait de peu (4,64 aux arrêts, 4,79 au pixel) · décision du propriétaire',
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
