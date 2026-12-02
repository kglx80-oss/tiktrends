/**
 * Spatial · fiche projet · la MISE EN PAGE qui dépend de la largeur
 * disponible · canvas en couloirs, panneau Jarvis, brief, journal. Pur · ni
 * DOM, ni mesure · l'écran mesure, ce module décide.
 *
 * ── Relevé au banc (2026-12-01, compte admin, menu déployé) ────────────────
 *
 * | fenêtre          | `.ws` | intérieur du plateau (`.ws` − 34) |
 * | ---------------- | ----- | --------------------------------- |
 * | 1920 × 1080      | 1124  | 1090                              |
 * | 1440 × 900       | 1064  | 1030                              |
 * | 1280 × 800       |  904  |  870                              |
 * | 390 (iPhone 13)  |  332  |  298                              |
 * | 360              |  302  |  268                              |
 *
 * La maquette pose cinq couloirs de 200 px, 34 px d'écart (`min-width:1140px`)
 * à côté d'un panneau de 300 px · il faudrait 1488 px de `.ws`, aucun écran
 * relevé ne les a. D'où, avant correctif : à 1440 « Mesure » coupée sous le
 * panneau et « Itération » (avec « Ouvrir la copie ») hors cadre ; au
 * téléphone un seul couloir visible, sans indice qu'il faut faire glisser.
 *
 * Largeur minimale (`min-content`) d'un nœud, mesurée au banc avec ses gestes
 * réels · pastilles insécables (maquette) · FICHE MARQUE 132, COPIE (« Ouvrir
 * la copie ») 135, BRIEF 145, « Ouvrir cette version » 165, « Ouvrir dans
 * Adsmap » 169, PROJET SOURCE (« Ouvrir le projet source ») 179 · à 1440 la
 * frise donne 178,8 px par couloir, la plus longue pastille débordait. Les
 * pastilles d'un nœud passent donc à la ligne (`Noeud`) · relevé après · FICHE
 * MARQUE 100, COPIE 100, PROJET SOURCE 100, BRIEF et DIRECTION 145 (le plus
 * large, `NOEUD_LE_PLUS_LARGE`).
 *
 * Relevé du 2026-12-02 (même banc, 1440, `min-content` dans un couloir) ·
 * RÉSULTAT à barres (trois barres « A 70 % ») 90 ; un nœud BRIEF seul 73,
 * dans un cadre de lot (marge 8 + bordure 1, de chaque côté) 91 ; cadre de
 * LOT de production (une création) 117 ; cadre de LOT DE TEST sans entête
 * (résultat à barres + apprentissage) 150, avec son entête (« Ouvrir le lot
 * de test ») 160 · le plus large, `NOEUD_EN_CADRE`. Couloir à 1440 · 178,8.
 *
 * ── Les décisions ──────────────────────────────────────────────────────────
 *
 *  · FRISE (les couloirs côte à côte, comme la maquette) dès que les cinq
 *    tiennent à `COULOIR_MIN` · sinon PILE (un couloir par rangée, ses nœuds
 *    en grille) · jamais de défilement de côté à découvrir. 170 · à 1440 la
 *    frise tient avec 44 px de marge (couloirs de 178 px) ; à 1280 elle
 *    exigerait des couloirs de 146 px, sous tous les nœuds relevés · pile.
 *  · Le panneau Jarvis passe DESSOUS seulement si cela REND la frise
 *    possible (`.ws` mesurée · 1440, 1920). Si les couloirs s'empilent de
 *    toute façon (1280, `.ws` 904), il reste À CÔTÉ comme dans la maquette
 *    (qui le passe elle-même dessous sous 1100 px de fenêtre) · sauf si la
 *    pile, à côté de lui, tombait sous `PILE_LISIBLE`. Non mesurée (rendu
 *    serveur), la maquette décide.
 *  · Le saut au chargement · la largeur est lue au montage, avant que le
 *    navigateur ne peigne (`useLayoutEffect`) · aucun saut en navigation dans
 *    l'application. Le premier rendu SERVEUR, lui, ne connaît pas la largeur ·
 *    il montre la frise de la maquette, panneau à côté, jusqu'à l'hydratation
 *    (au téléphone, la frise puis la pile). Écart déclaré, non corrigé ici ·
 *    il faudrait connaître la largeur côté serveur.
 *  · Le brief prend la colonne large, références et fiche marque la colonne
 *    étroite · sous `BRIEF_BASE + COTE_BRIEF_BASE`, tout s'empile.
 *  · Une ligne du journal garde au moins `TEXTE_JOURNAL_MIN` à sa phrase · le
 *    lien passe à la ligne plutôt que d'écraser la phrase (relevé · 90 px à
 *    390, quatre lignes pour « Dupliqué en « … » »). Ligne relevée · 294 px à
 *    390, 264 à 360 (224 à 320, les marges étant fixes) ; icône 34 + écart
 *    12 ; « Ouvrir la copie » 117. 160 · à 320 la phrase tient encore à côté
 *    de l'icône (46 + 160 ≤ 224) ; à 390 le lien passe dessous (46 + 160 +
 *    12 + 117 > 294). Un premier essai à 240 laissait l'icône seule sur sa
 *    ligne à 360 (relevé au banc).
 */

/** Le nœud le plus large relevé après correctif (`min-content`, BRIEF et DIRECTION CRÉATIVE). */
export const NOEUD_LE_PLUS_LARGE = 145;

/** Le cadre de lot le plus large relevé (`min-content`, LOT DE TEST avec son entête). */
export const NOEUD_EN_CADRE = 160;

/** Écart entre deux couloirs · la maquette (la flèche entre deux couloirs s'y loge). */
export const ECART_COULOIRS = 34;

/** Largeur minimale d'un couloir en frise · voir le relevé ci-dessus. */
export const COULOIR_MIN = 170;

/**
 * Largeur minimale d'une colonne de nœuds quand les couloirs s'empilent ·
 * au-dessus du nœud le plus large relevé (`NOEUD_LE_PLUS_LARGE`, 145 ; 179
 * était la mesure AVANT que les pastilles ne passent à la ligne) et du nœud
 * dans un cadre de lot (`NOEUD_EN_CADRE`). 180 · une colonne au téléphone
 * (298 − 12 de marge du couloir), deux à 1280 à côté du panneau.
 */
export const NOEUD_MIN_PILE = 180;

/** Le cadre du plateau · `padding:16px` et bordure de 1 px, de chaque côté (maquette). */
export const CADRE_PLATEAU = 34;

/** Le panneau Jarvis et l'écart qui le sépare du plateau (maquette `.ws`). */
export const PANNEAU_JARVIS = 300;
export const ECART_PLATEAU = 16;

/**
 * Le plancher de lisibilité d'une pile À CÔTÉ du panneau (largeur intérieure
 * du plateau) · la pile la plus étroite relevée au banc et tenue pour lisible,
 * celle du téléphone de 360 px (268 · une colonne, chaque nœud entier). En
 * dessous, le panneau passe dessous. À 1280 la pile à côté a 554 px.
 */
export const PILE_LISIBLE = 268;

export type DispositionCouloirs = 'frise' | 'pile';

/** La largeur que demandent `n` couloirs côte à côte. */
export function largeurFrise(n: number): number {
  const k = Math.max(1, Math.floor(n));
  return k * COULOIR_MIN + (k - 1) * ECART_COULOIRS;
}

/** La largeur de base du plateau · la frise entière et son cadre. */
export function baseFlexPlateau(n: number): number {
  return largeurFrise(n) + CADRE_PLATEAU;
}

/**
 * Frise ou pile, selon la largeur INTÉRIEURE du plateau. `null` (rendu
 * serveur, pas encore mesuré) · la frise de la maquette.
 */
export function dispositionCouloirs(interieur: number | null, n: number): DispositionCouloirs {
  if (interieur === null || !Number.isFinite(interieur)) return 'frise';
  return interieur >= largeurFrise(n) ? 'frise' : 'pile';
}

/**
 * Le panneau Jarvis tient-il à côté du plateau sans lui retirer la frise ?
 * (`.ws` mesurée · le plateau à `baseFlexPlateau`, l'écart, le panneau.)
 */
export function panneauJarvisACote(largeurWs: number, n: number): boolean {
  return largeurWs >= baseFlexPlateau(n) + ECART_PLATEAU + PANNEAU_JARVIS;
}

export type PlacementPanneau = 'cote' | 'dessous';

/**
 * L'hystérésis du panneau · passer dessous allonge la page, ce qui peut faire
 * paraître la barre de défilement du document (Windows, 15 à 17 px, pas de
 * `scrollbar-gutter`) · `.ws` perd cette largeur, repasserait sous le seuil,
 * le panneau remonterait, la barre disparaîtrait · un clignotement sans fin
 * (fenêtre de ~1396 à 1413 px, menu déployé, projet peu rempli). Une fois
 * dessous, le panneau y reste tant que `.ws` ne perd pas plus de 20 px sous
 * le seuil · plus que toute barre de défilement classique.
 */
export const MARGE_DEFILEMENT = 20;

/**
 * Où va le panneau Jarvis, selon la largeur MESURÉE de `.ws` · dessous
 * seulement quand cela rend la frise possible (ou quand la pile à côté
 * tomberait sous `PILE_LISIBLE`) · à côté sinon, la maquette décide (elle le
 * passe dessous sous 1100 px de fenêtre). `null` (rendu serveur) · à côté.
 * `precedent` · le placement affiché · déjà dessous, il y reste jusqu'à
 * `MARGE_DEFILEMENT` sous le seuil (voir ci-dessus). Dans cette marge, les
 * couloirs peuvent s'empiler sous le panneau passé dessous · un état stable,
 * au lieu d'un clignotement.
 */
export function placementPanneauJarvis(largeurWs: number | null, n: number, precedent: PlacementPanneau = 'cote'): PlacementPanneau {
  if (largeurWs === null || !Number.isFinite(largeurWs) || panneauJarvisACote(largeurWs, n)) return 'cote';
  const marge = precedent === 'dessous' ? MARGE_DEFILEMENT : 0;
  if (largeurWs - CADRE_PLATEAU >= largeurFrise(n) - marge) return 'dessous';
  return largeurWs - ECART_PLATEAU - PANNEAU_JARVIS - CADRE_PLATEAU >= PILE_LISIBLE ? 'cote' : 'dessous';
}

/** Brief · la colonne large (le brief) et l'étroite (références, fiche marque), en largeur de base. */
export const BRIEF_BASE = 520;
export const COTE_BRIEF_BASE = 280;

/** Journal · la largeur gardée à la phrase avant que le lien ne passe à la ligne. */
export const TEXTE_JOURNAL_MIN = 160;
