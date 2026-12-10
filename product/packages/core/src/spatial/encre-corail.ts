import type { SectionSpatiale } from './types';

/**
 * Spatial · l'ENCRE SOMBRE posée sur le dégradé d'accent · le corail de
 * l'Accueil (#1185), puis Studios et la Bibliothèque (10/12/2026). Pur.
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
 * les sections à l'encre sombre seulement (`spatial.css` reste figé).
 *
 * DÉCISION DU PROPRIÉTAIRE (10/12/2026) · la même encre s'étend à Studios
 * (`#8b5cf6` → `#ec4899`) et à la Bibliothèque (`#3b82f6` → `#8b5cf6`), dont
 * le blanc de la maquette restait sous 4,5 (3,53 et 3,68 aux arrêts). La
 * dette `DETTE_ENCRE_ACCENT` est vidée · la garde refuse désormais TOUTE
 * section sous le seuil. Aux arrêts, `#120810` fait 4,64 et 5,57 (Studios),
 * 5,35 et 4,64 (Bibliothèque) · le noir pur ferait 4,96, l'écart ne justifie
 * pas une seconde encre.
 *
 * Mesuré au banc AVANT/APRÈS (main 7c61cd1c, `next build` + `next start`,
 * Postgres local semé `l9_*`, Chromium · 1440 × 900 et 390 × 844, sombre et
 * clair, mêmes valeurs dans les deux thèmes, hors (¹)). Deux captures · texte
 * visible, texte rendu transparent · « médiane » · l'encre sur la médiane du
 * fond sous la boîte du texte ; « lettres » · 5e centile des rapports pixel à
 * pixel sous les seules lettres (pixels qui changent entre les deux captures,
 * dilatés d'un pixel). Bureau · arrivée par le rail (navigation client). Le
 * pire des quatre formats et thèmes ·
 *
 *  | section · texte                               | taille, graisse | avant · méd. / lettres | après · méd. / lettres |
 *  | --------------------------------------------- | --------------- | ---------------------- | ---------------------- |
 *  | Studios · entrée active du rail « Studios »   | 13 px, 600      | 4,19 / 4,14            | 4,70 / 4,64            |
 *  | Studios · son sous-titre (75 % → plein)       | 11 px, 400      | 2,97 / 2,84            | 4,83 / 4,68            |
 *  | Studios · onglet actif « Projets »            | 13 px, 500      | 4,07 / 3,87            | 4,83 / 4,69            |
 *  | Studios · « Tous · N »                        | 13 px, 500      | 4,06 / 3,85            | 4,83 / 4,68            |
 *  | Studios · « Nouveau projet »                  | 15 px, 600      | 4,16 / 4,08            | 4,72 / 4,65            |
 *  | Studios · « Le type, le brief… » (85 % → plein)| 11,5 px, 400   | 3,35 / 3,13            | 4,85 / 4,68            |
 *  | Studios · pastille de la cloche (« 3 »)       | 10,5 px, 700    | 4,06 / 3,97            | 4,81 / 4,69            |
 *  | Bibliothèque · entrée active « Bibliothèque » | 13 px, 600      | 4,00 / 3,88            | 4,92 / 4,81            |
 *  | Bibliothèque · son sous-titre (75 % → plein)  | 11 px, 400      | 2,99 / 2,92            | 4,85 / 4,73            |
 *  | Bibliothèque · « Nouveau »                    | 14 px, 600      | 3,91 / 3,84 (¹)        | 4,92 / 4,81 (¹)        |
 *  | Bibliothèque · pastille de la cloche (« 3 »)  | 10,5 px, 700    | 4,09 / 3,98            | 4,80 / 4,71            |
 *
 * Témoins inchangés à ±0 · Accueil (onglet, « Commencer », pastille · 6,48 à
 * 6,62 méd.), Veille (`#1f1300`, 7,66 à 8,78 méd.), initiale du logo de marque
 * sur le corail (6,61 méd., Studios et Bibliothèque comprises). Pages profondes
 * de Studios (projet, « Nouveau projet ») après · 4,61 à 4,72 aux lettres.
 *
 * (¹) le bouton « Nouveau » au téléphone (la note de #1185 · 3,84 aux 5 % les
 * pires) · au chargement, il passe SOUS la barre d'onglets flottante
 * (390 × 844 · bouton de 742 à 787 px, barre par-dessus) · les pires pixels
 * de la boîte du texte sont ceux de la BARRE, pas du dégradé (avant · 1,03
 * en clair ; après · 3,65 à la boîte, 4,89 aux lettres encore visibles).
 * Centré à l'écran, la boîte du texte est entière dans le bouton (texte
 * 58 × 17 px à 38 px du bord gauche et 13 px du haut d'un bouton de
 * 296 × 45 px) · 4,94 à la boîte et aux lettres. Artefact de mesure, pas un
 * défaut de lisibilité · aucun rembourrage à corriger.
 *
 * Deux textes SECONDAIRES posés sur le dégradé sont estompés par la feuille ·
 * le sous-titre de l'entrée active du rail ouvert (`color-mix(var(--on) 75%,
 * transparent)`) et celui de « Nouveau projet » (`.ctanew small{opacity:.85}`).
 * Sous l'encre sombre, 75 % ferait 3,54 et 85 % 4,04 à l'arrêt le plus
 * clair · ils prennent l'encre pleine sur les sections à l'encre sombre
 * (`styleTexteSecondaireSurAccent`, style en ligne · `spatial.css` reste figé).
 *
 * Le logo de marque du rail (`.rail .logo`, `#brandsw`) n'est PAS peint sur
 * l'accent de la section · la feuille lui donne le corail fixe
 * (`linear-gradient(135deg,#f43f73,#ff8a3d)`, sombre et clair) dans toutes les
 * sections · il garde l'encre du corail partout (6,61 au banc, Studios et
 * Bibliothèque comprises). Idem l'initiale de « Tous les modules ».
 */

/**
 * L'encre sombre · `--on-accent` du sombre de `tokens.css` (garde · égalité). Son nom
 * date de l'Accueil · elle vaut aussi pour Studios et la Bibliothèque
 * (`ENCRE_SOMBRE_PAR_SECTION`), et pour le logo de marque, toujours sur le corail.
 */
export const ENCRE_SUR_CORAIL = '#120810';

/** Les sections qui gardent l'accent de `:root` (le corail) · aucune règle `body[data-sec=X]` ne le remplace. */
export const SECTIONS_AU_CORAIL: readonly SectionSpatiale[] = ['accueil'];

/**
 * L'encre posée sur le dégradé d'accent, par section, quand celle de la
 * maquette (blanche) reste sous 4,5:1 · l'Accueil (#1185), Studios et la
 * Bibliothèque (décision du propriétaire du 10/12/2026). Les autres sections
 * gardent la leur (`body[data-sec=X]{--on}`), ADMIN+ compris.
 */
export const ENCRE_SOMBRE_PAR_SECTION: Readonly<Partial<Record<SectionSpatiale, string>>> = {
  accueil: ENCRE_SUR_CORAIL,
  studios: ENCRE_SUR_CORAIL,
  bibliotheque: ENCRE_SUR_CORAIL,
};

/** Les sections dont le dégradé d'accent reçoit l'encre sombre. */
export const SECTIONS_ENCRE_SOMBRE = Object.keys(ENCRE_SOMBRE_PAR_SECTION) as readonly SectionSpatiale[];

/**
 * Les sections dont l'encre reste sous 4,5:1 sur leur dégradé, mesurées et
 * laissées hors correctif · VIDE depuis la décision du 10/12/2026 · la garde
 * refuse toute section sous le seuil. La liste ne peut pas grandir.
 */
export const DETTE_ENCRE_ACCENT: Readonly<Partial<Record<SectionSpatiale, string>>> = {};

/** L'encre à poser sur le dégradé d'accent d'une section · `null` · celle de la maquette convient. */
export function encreSurAccent(section: SectionSpatiale | null | undefined): string | null {
  return (section && Object.hasOwn(ENCRE_SOMBRE_PAR_SECTION, section) && ENCRE_SOMBRE_PAR_SECTION[section]) || null;
}

/**
 * Le style en ligne de `<body>` · la variable `--on` de la section, posée au
 * rendu serveur (layout racine) et à chaque changement de section (coquille).
 * Un style en ligne l'emporte sur `:root{--on}` et `body[data-sec=X]{--on}` ·
 * aucune autre section n'en reçoit (leur règle reste maîtresse).
 */
export function styleEncreSection(section: SectionSpatiale | null | undefined): { '--on': string } | undefined {
  const encre = encreSurAccent(section);
  return encre ? { '--on': encre } : undefined;
}

/**
 * Comment la feuille estompe un texte SECONDAIRE posé sur le dégradé · par sa
 * couleur (`color-mix(var(--on) 75%, transparent)`, sous-titre de l'entrée
 * active du rail ouvert) ou par son opacité (`.ctanew small{opacity:.85}`).
 */
export type EstompeSurAccent = 'couleur' | 'opacite';

/**
 * Le style en ligne d'un texte secondaire posé sur le dégradé · l'encre PLEINE
 * sur les sections à l'encre sombre (estompée, elle tombe à 3,54 ou 4,04 à
 * l'arrêt le plus clair) · `undefined` ailleurs, la feuille reste maîtresse.
 */
export function styleTexteSecondaireSurAccent(section: SectionSpatiale | null | undefined, estompe: EstompeSurAccent): { color: 'var(--on)' } | { opacity: 1 } | undefined {
  if (!encreSurAccent(section)) return undefined;
  return estompe === 'couleur' ? { color: 'var(--on)' } : { opacity: 1 };
}

/**
 * Une ICÔNE qui hérite de l'encre `--on` mais que la feuille pose sur le VERRE ·
 * `.ico{background:dégradé;color:var(--on)}`, puis `.pickc .ico{background:#ffffff26}`
 * remplace le fond sans remplacer l'encre (`svg.i{stroke:currentColor}`). Sous
 * l'encre sombre, le trait sombre tombe sur le verre sombre · 1,63:1 calculé
 * (relecture de #1198), sous le 3:1 d'un élément graphique (WCAG 1.4.11). Elle
 * reprend l'encre du texte (`var(--fg)`), celle que le thème clair lui donne
 * déjà (`html[data-theme="clair"] .pickc .ico{color:var(--fg)}`) · `undefined`
 * hors des sections à l'encre sombre, la feuille reste maîtresse.
 */
export function styleIconeSurVerre(section: SectionSpatiale | null | undefined): { color: 'var(--fg)' } | undefined {
  return encreSurAccent(section) ? { color: 'var(--fg)' } : undefined;
}

/**
 * Les porteurs d'encre `--on` dont une règle PLUS FORTE de la feuille remplace le
 * fond (verre) sans remplacer la couleur · la garde (`spatial-icones-sur-verre-rendu`)
 * les trouve en lisant `spatial.css` et `spatial-clair.css`, et refuse tout
 * sélecteur absent de cette liste. `corrigee` · un style en ligne du noyau lui
 * rend une encre lisible, prouvé au rendu ; `dette` · mesuré et laissé hors
 * correctif (la liste ne peut pas grandir).
 *
 * Les rapports des motifs sont CALCULÉS sur la feuille, thème sombre (le clair
 * donne déjà `color:var(--fg)` à ces icônes) · couches de verre composées sur
 * les deux extrêmes de l'image floutée (noir / blanc), comme la garde. Le banc
 * (`next start` + Chromium, 1440 × 900 et 390 × 844, médiane des pixels du
 * trait · encre sur le fond réel sous le trait) suit, mesuré sur `main` pour
 * les dettes (elles n'en dépendent pas).
 */
export interface IconeSurVerre {
  readonly selecteur: string;
  readonly section: SectionSpatiale;
  readonly statut: 'corrigee' | 'dette';
  readonly motif: string;
}

export const ICONES_SUR_VERRE: readonly IconeSurVerre[] = [
  { selecteur: '.pickc .ico', section: 'studios', statut: 'corrigee', motif: 'Nouveau projet · icônes de « Livrable » et « Point de départ » · encre sombre de Studios sur le verre · `styleIconeSurVerre` · calculé sur la feuille (verre de l’icône, carte, fenêtre, sur base noire / blanche) · 1,61 / 2,66:1 avant, 12,21 / 7,40:1 après · banc · PR #1198' },
  { selecteur: '.pickc .ico', section: 'jarvis', statut: 'dette', motif: 'Jarvis · tuiles de questions · encre de la maquette (#0b1220) sur le verre, antérieure à l’encre sombre · calculé ≈ 1,53 / 2,53:1 · banc (main, pixels du trait, médiane) · 1,98:1 sombre, 11,39:1 clair' },
  { selecteur: '.feed .it .ico', section: 'accueil', statut: 'dette', motif: 'Accueil · fil des nouveautés et assistant · encre du corail sur le verre depuis #1185, sauf quand la nouveauté porte sa couleur · calculé ≈ 1,47 / 2,44:1 sur une tuile · banc (main, pixels du trait, médiane) · 1,49 à 1,66:1 sombre, 11,1 à 12,4:1 clair' },
  { selecteur: '.obpts .ico', section: 'accueil', statut: 'dette', motif: 'Parcours d’accueil · « Créer, Tester, Apprendre » · encre du corail sur le verre depuis #1185 · calculé ≈ 1,47 / 2,44:1 sur une tuile · banc (main, `/onboarding?redo=1`, médiane) · 1,74 à 1,76:1 sombre, 10,6 à 10,7:1 clair' },
  { selecteur: '.obopt .ico', section: 'accueil', statut: 'dette', motif: 'Parcours d’accueil · profils non choisis · encre du corail sur le verre depuis #1185 · calculé ≈ 1,47 / 2,44:1 sur une tuile · banc (main, étape « Tu es plutôt… », médiane) · 1,75 à 1,78:1 sombre, 9,1 à 10,7:1 clair' },
];
