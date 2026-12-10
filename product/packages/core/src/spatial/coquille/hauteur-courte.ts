/**
 * Spatial · l'écran COURT · le téléphone tenu en paysage. Pur.
 *
 * Toutes les règles « téléphone » de la maquette (feuille figée à l'octet) et
 * de la coquille (`couches-basses`) se prennent sur la LARGEUR seule (seuil
 * 760 px). Un téléphone en paysage (667 × 375, 740 × 360) est sous ce seuil ·
 * il reçoit la mise en page du portrait, pensée pour 650 px de haut et plus ·
 * rail en barre du bas (bande de 80 px), orbe au-dessus du rail (bas à 90 px,
 * donc à mi-hauteur de l'écran), barre d'action à 86 px, en-tête sur deux
 * rangées. Mesuré au banc (main 6cb383ab, Playwright, compte admin et
 * fondateur), voir `MESURES_PAYSAGE` · la lecture du premier écran (du bas de
 * l'en-tête et de la sous-nav jusqu'à la première couche fixe qui coupe la
 * colonne de contenu) tombe à 14-18 % de la hauteur sur la plupart des écrans.
 *
 * Sous le seuil de HAUTEUR (`ecranCourt`), la coquille replie ses couches ·
 *  · le rail passe sur le CÔTÉ (colonne fixe à gauche, sa largeur est
 *    l'épaisseur de la barre du bas, 66 px) · le contenu s'écarte d'autant ;
 *  · l'orbe redescend dans le coin, dans une gouttière à droite (le contenu
 *    s'arrête avant elle, comme au bureau) · la barre d'action redescend à la
 *    place du rail ; la réserve sous le contenu ne compte plus que la barre ;
 *  · la feuille (« Tous les modules », marques) et les panneaux de l'en-tête
 *    descendent jusqu'au bas de l'écran ;
 *  · l'en-tête tient sur la hauteur de ses outils · titre et sous-titre
 *    empilés à côté d'eux, le titre au pas inférieur de l'échelle de la maquette.
 *
 * Le portrait (390, 360) et le bureau ne changent pas · la règle exige la
 * largeur du téléphone ET un écran au moins 1,5 fois plus large que haut ET une
 * hauteur sous le seuil.
 *
 * Écarts ASSUMÉS ·
 *  · un SAUT à l'hydratation, en paysage · le rendu serveur ne connaît pas
 *    l'écran et sert la mise en page du portrait ; la coquille lit la requête
 *    média au montage (`matchMedia`) et replie ses couches · au premier
 *    affichage d'une page chargée à froid, le rail passe du bas au côté et le
 *    contenu remonte, une fois (même compromis que l'en-tête du téléphone,
 *    `en-tete`, et les cibles tactiles). Une navigation dans l'application ne
 *    saute pas. L'éviter demanderait l'écran côté serveur (Client Hints), ou
 *    une règle dans la feuille, figée ;
 *  · le CLAVIER sur un portrait très court · 360 × 640 clavier ouvert donne
 *    360 × 270 (1,33, intact), mais un écran plus bas encore (360 × 230,
 *    1,57) passe le rapport · la coquille replie alors ses couches pendant la
 *    saisie. Cas résiduel, non traité (geler la lecture pendant la saisie
 *    demanderait de suivre le focus de tout champ) ;
 *  · une fenêtre de BUREAU étroite et basse (≤ 760 px de large, ratio ≥ 1,5,
 *    ≤ 640 px de haut · 700 × 460, 760 × 500) reçoit la mise en page courte ·
 *    voulu, la contrainte est la même que celle du téléphone en paysage (peu
 *    de hauteur sous des couches pensées pour le portrait). 700 × 500 (ratio
 *    1,4) n'y tombe pas.
 */

import { COUCHES_BASSES } from './couches-basses';

const C = COUCHES_BASSES;
const SURE_HAUT = 'env(safe-area-inset-top, 0px)';
const SURE_BAS = 'env(safe-area-inset-bottom, 0px)';
const SURE_GAUCHE = 'env(safe-area-inset-left, 0px)';
const SURE_DROITE = 'env(safe-area-inset-right, 0px)';

/** La largeur du téléphone dans la maquette (`max-width:760px`). */
export const LARGEUR_TELEPHONE_MAX = 760;

/** La part du premier écran que le contenu doit garder (objectif du lot · 60 %). */
export const PART_CONTENU_MIN = 0.6;

/**
 * Mesuré au banc (px CSS, Chromium, agent iPhone 13, compte admin, fondateur
 * pour la Tour de contrôle) · AVANT · main 6cb383ab ; APRÈS · ce lot. `chrome` ·
 * bas de l'en-tête et de la sous-nav ; `couche` · haut de la première couche
 * fixe qui coupe la colonne de contenu (la hauteur de l'écran si aucune) ·
 *
 *  | écran               | taille    | avant · chrome, couche, lecture | après            |
 *  | ------------------- | --------- | ------------------------------- | ---------------- |
 *  | Accueil             | 667 × 375 | 173 · 239 (orbe) · 17,6 %       | 127 · 375 · 66,1 % |
 *  | Studios             | 667 × 375 | 173 · 239 (orbe) · 17,6 %       | 127 · 375 · 66,1 % |
 *  | un projet (canevas) | 667 × 375 | 103 · 239 (orbe) · 36,3 %       |  69 · 375 · 81,6 % |
 *  | Jarvis              | 667 × 375 | 103 · 295 (rail) · 51,2 %       |  69 · 375 · 81,6 % |
 *  | Adsmap              | 667 × 375 | 172 · 239 (orbe) · 17,9 %       | 142 · 375 · 62,1 % |
 *  | fiche marque        | 667 × 375 | 173 · 239 (orbe) · 17,6 %       | 127 · 375 · 66,1 % |
 *  | Veille              | 667 × 375 | 187 · 239 (orbe) · 13,9 %       | 138 · 375 · 63,2 % |
 *  | Accueil             | 740 × 360 | 173 · 224 (orbe) · 14,2 %       | 127 · 360 · 64,7 % |
 *  | Studios             | 740 × 360 | 173 · 224 (orbe) · 14,2 %       | 127 · 360 · 64,7 % |
 *  | un projet (canevas) | 740 × 360 | 103 · 224 (orbe) · 33,6 %       |  69 · 360 · 80,8 % |
 *  | Jarvis              | 740 × 360 | 103 · 280 (rail) · 49,2 %       |  69 · 360 · 80,8 % |
 *  | Adsmap              | 740 × 360 | 172 · 224 (orbe) · 14,4 %       | 128 · 360 · 64,4 % |
 *  | fiche marque        | 740 × 360 | 173 · 224 (orbe) · 14,2 %       | 127 · 360 · 64,7 % |
 *  | Veille              | 740 × 360 | 187 · 224 (orbe) · 10,3 %       | 138 · 360 · 61,7 % |
 *
 * Le portrait (390 × 844, 360 × 740) et le bureau (1440 × 900, 1280 × 800)
 * mesurent EXACTEMENT les mêmes valeurs avant et après (36 écrans × taille).
 */
export interface MesurePaysage {
  ecran: string; largeur: number; hauteur: number;
  avant: { chrome: number; couche: number };
  apres: { chrome: number; couche: number };
}
export const MESURES_PAYSAGE: readonly MesurePaysage[] = [
  { ecran: 'Accueil', largeur: 667, hauteur: 375, avant: { chrome: 173, couche: 239 }, apres: { chrome: 127, couche: 375 } },
  { ecran: 'Studios', largeur: 667, hauteur: 375, avant: { chrome: 173, couche: 239 }, apres: { chrome: 127, couche: 375 } },
  { ecran: 'un projet (canevas)', largeur: 667, hauteur: 375, avant: { chrome: 103, couche: 239 }, apres: { chrome: 69, couche: 375 } },
  { ecran: 'Jarvis', largeur: 667, hauteur: 375, avant: { chrome: 103, couche: 295 }, apres: { chrome: 69, couche: 375 } },
  { ecran: 'Adsmap', largeur: 667, hauteur: 375, avant: { chrome: 172, couche: 239 }, apres: { chrome: 142, couche: 375 } },
  { ecran: 'fiche marque', largeur: 667, hauteur: 375, avant: { chrome: 173, couche: 239 }, apres: { chrome: 127, couche: 375 } },
  { ecran: 'Veille', largeur: 667, hauteur: 375, avant: { chrome: 187, couche: 239 }, apres: { chrome: 138, couche: 375 } },
  { ecran: 'Accueil', largeur: 740, hauteur: 360, avant: { chrome: 173, couche: 224 }, apres: { chrome: 127, couche: 360 } },
  { ecran: 'Studios', largeur: 740, hauteur: 360, avant: { chrome: 173, couche: 224 }, apres: { chrome: 127, couche: 360 } },
  { ecran: 'un projet (canevas)', largeur: 740, hauteur: 360, avant: { chrome: 103, couche: 224 }, apres: { chrome: 69, couche: 360 } },
  { ecran: 'Jarvis', largeur: 740, hauteur: 360, avant: { chrome: 103, couche: 280 }, apres: { chrome: 69, couche: 360 } },
  { ecran: 'Adsmap', largeur: 740, hauteur: 360, avant: { chrome: 172, couche: 224 }, apres: { chrome: 128, couche: 360 } },
  { ecran: 'fiche marque', largeur: 740, hauteur: 360, avant: { chrome: 173, couche: 224 }, apres: { chrome: 127, couche: 360 } },
  { ecran: 'Veille', largeur: 740, hauteur: 360, avant: { chrome: 187, couche: 224 }, apres: { chrome: 138, couche: 360 } },
];

/**
 * Mesurés aussi, et sous 60 % après ce lot · ce qui les retient n'est pas une
 * couche de la coquille, c'est le contenu de l'écran ·
 *  · Tour de contrôle · le bandeau Admin+ (texte et « Retour à l'outil »,
 *    92 à 120 px) entre l'en-tête et la sous-nav ;
 *  · lots de test · la barre d'action de l'écran (« Itérer », `#orn`) reste
 *    posée sur le contenu, par construction · elle descend de mi-hauteur
 *    (227 px) au bas de l'écran.
 * La garde exige qu'ils GAGNENT (la lecture au moins triplée) · pas qu'ils passent.
 */
export const EXCEPTIONS_PAYSAGE: readonly (MesurePaysage & { raison: string })[] = [
  { ecran: 'Tour de contrôle', largeur: 667, hauteur: 375, avant: { chrome: 273, couche: 295 }, apres: { chrome: 256, couche: 375 }, raison: 'bandeau Admin+' },
  { ecran: 'lots de test', largeur: 667, hauteur: 375, avant: { chrome: 172, couche: 227 }, apres: { chrome: 128, couche: 299 }, raison: 'barre d’action « Itérer » de l’écran' },
  { ecran: 'Tour de contrôle', largeur: 740, hauteur: 360, avant: { chrome: 245, couche: 280 }, apres: { chrome: 227, couche: 360 }, raison: 'bandeau Admin+' },
  { ecran: 'lots de test', largeur: 740, hauteur: 360, avant: { chrome: 172, couche: 212 }, apres: { chrome: 128, couche: 284 }, raison: 'barre d’action « Itérer » de l’écran' },
];

/** La bande du rail en barre du bas (px, au-dessus de la zone sûre) · sa marge basse et son épaisseur (14 + 66). */
export const BANDE_RAIL_BAS = C.railBas + C.railHauteur;

/**
 * Le chrome (bas de l'en-tête et de la sous-nav, px) en mise en page téléphone
 * à 667 × 375, relevé sur les 88 écrans Spatial du banc (main 6cb383ab,
 * `releve-2.json`, comptes admin et fondateur) · valeur → nombre d'écrans.
 * 273 · la Tour de contrôle (bandeau Admin+) ; 103 · le canevas d'un projet et
 * Jarvis (sans sous-nav).
 */
export const CHROMES_PAYSAGE_BANC: Readonly<Record<number, number>> = {
  101: 2, 103: 18, 111: 1, 115: 1, 124: 1, 168: 5, 172: 15, 173: 19, 187: 3, 273: 23,
};

/** La médiane d'une distribution `valeur → effectif` (effectif pair · la moyenne des deux du milieu). */
export function medianeDistribution(d: Readonly<Record<number, number>>): number {
  const valeurs = Object.entries(d).flatMap(([v, n]) => Array.from({ length: n }, () => Number(v))).sort((a, b) => a - b);
  const m = valeurs.length / 2;
  return valeurs.length % 2 ? valeurs[Math.floor(m)]! : (valeurs[m - 1]! + valeurs[m]!) / 2;
}

/** Le chrome médian des 88 écrans · 173 px (min 101, 3e quartile et max 273). */
export const CHROME_PAYSAGE_MEDIAN = medianeDistribution(CHROMES_PAYSAGE_BANC);

/**
 * Le SEUIL de hauteur (px) · sous lui, la mise en page du téléphone laisse
 * moins de `PART_CONTENU_MIN` au contenu sur l'écran médian ·
 * `(chrome médian + bande du rail) ÷ (1 − part)` = (173 + 80) ÷ 0,4 = 632,5,
 * arrondi à la dizaine supérieure · 640. Marges · le plus haut paysage mesuré
 * (375) est 265 px dessous ; le portrait le plus court du lot (360 × 740) est
 * 100 px au-dessus.
 */
export const SEUIL_HAUTEUR_COURTE = Math.ceil((CHROME_PAYSAGE_MEDIAN + BANDE_RAIL_BAS) / (1 - PART_CONTENU_MIN) / 10) * 10;

/**
 * Le rapport largeur ÷ hauteur exigé (`min-aspect-ratio: 3/2`) · PAS
 * l'orientation · `(orientation: landscape)` bascule à l'ouverture du clavier
 * dans les vues web et les navigateurs qui redimensionnent la fenêtre · un
 * portrait de 360 × 640 devient 360 × 270 pendant la saisie (1,33) et le rail
 * sauterait sous le doigt. Un téléphone en paysage est à 1,78 et plus
 * (568 × 320, 667 × 375 · 1,78 ; 740 × 360 · 2,06) ; un portrait clavier
 * ouvert entre 1,0 et 1,35 ; un portrait court (375 × 548) ne perd pas 140 px
 * de largeur pour une colonne.
 */
export const RAPPORT_ECRAN_COURT = { largeur: 3, hauteur: 2 } as const;

/** La requête média de l'écran court · largeur du téléphone, rapport ≥ 3/2, hauteur sous le seuil. */
export const MEDIA_ECRAN_COURT = `(max-width: ${LARGEUR_TELEPHONE_MAX}px) and (min-aspect-ratio: ${RAPPORT_ECRAN_COURT.largeur}/${RAPPORT_ECRAN_COURT.hauteur}) and (max-height: ${SEUIL_HAUTEUR_COURTE}px)`;

/** La même règle, pour un écran donné (px CSS) · `min-aspect-ratio: 3/2` vaut 2 × largeur ≥ 3 × hauteur. */
export function ecranCourt(e: { largeur: number; hauteur: number }): boolean {
  return e.largeur <= LARGEUR_TELEPHONE_MAX && e.largeur * RAPPORT_ECRAN_COURT.hauteur >= e.hauteur * RAPPORT_ECRAN_COURT.largeur && e.hauteur <= SEUIL_HAUTEUR_COURTE;
}

/** La part du premier écran laissée au contenu · du bas du chrome au haut de la couche qui coupe. */
export function partContenu(m: { hauteur: number; chrome: number; couche: number }): number {
  return Math.max(0, Math.min(m.couche, m.hauteur) - m.chrome) / m.hauteur;
}

/** `.rail{gap:6px}` de la feuille · l'écart entre deux entrées du rail, repris par la grille. */
export const ECART_ENTREES_RAIL = 6;
/** La hauteur d'une entrée du rail au téléphone · `.rail a{width:44px;height:44px}` (« Plus de modules » · 48). */
export const ENTREE_RAIL_PX = 44;
/** La marge de l'application au téléphone (12 px) · le rail et la gouttière de l'orbe s'y posent. */
const MARGE = C.appMargeTelephone;
/** La colonne du rail · sa marge gauche, son épaisseur (celle de la barre du bas) et un écart. */
export const RETRAIT_RAIL_COTE = MARGE + C.railHauteur + C.ecart;
/** La gouttière de l'orbe · le contenu (marge intérieure de la fenêtre comprise, 16 px) s'arrête un écart avant elle. */
export const FENETRE_MARGE_TELEPHONE = 16;
export const ORBE_DROITE_TELEPHONE = 14;
export const GOUTTIERE_ORBE_COURTE = ORBE_DROITE_TELEPHONE + C.orbeTelephone + C.ecart - FENETRE_MARGE_TELEPHONE;
/**
 * Les panneaux de l'en-tête (cloche, profil) sur un écran court · bornés par
 * l'ÉCRAN VISIBLE (`100svh`, barres du navigateur affichées) et défilants en
 * entier. Mesuré (modèle `COUCHES_BASSES` · châssis 191, titre de groupe 17,
 * notification courte 67) à 100svh = 290 (667 × 375 et 740 × 360 barres
 * affichées) ·
 *
 *  | option                                   | haut | hauteur | liste visible sans défiler |
 *  | ---------------------------------------- | ---- | ------- | -------------------------- |
 *  | sous l'en-tête court (76), au bas visible | 76   | 200     | 9 px · le châssis seul     |
 *  | par-dessus l'en-tête (12), au bas visible | 12   | 266     | 75 px · une notification   |
 *  | plancher 275 sous l'en-tête (avant)       | 76   | 275     | 84 px, mais le bas à 351 · hors de l'écran visible, « Se déconnecter » inatteignable |
 *
 * Retenu · PAR-DESSUS l'en-tête, à la marge de l'application · la liste montre
 * une notification d'emblée, sans plancher qui pousse le panneau hors de
 * l'écran. Le panneau couvre la cloche · il se ferme comme ailleurs (Échap,
 * toucher hors du panneau, à gauche). Tout reste atteignable · le panneau
 * défile en entier et ses rangées gardent leur hauteur (grille `max-content` ·
 * en colonne flexible, la liste `.nlist`, qui défile seule, était écrasée à
 * zéro sous le châssis).
 */
export const PANNEAU_HAUT_COURT = MARGE;
/** La réserve sous le contenu · la barre d'action posée à la place du rail, et un écart. */
export const RESERVE_BAS_COURTE = C.railBas + C.ornHauteur + C.ecart;

/**
 * Les styles en ligne des couches de la coquille sur un écran court (propriétés
 * React). `orbe` · `false` quand la page n'en porte pas (Jarvis) · sans gouttière.
 */
export function couchesCourtes(orbe: boolean) {
  return {
    /**
     * Une GRILLE d'une colonne, rangées à leur hauteur (`max-content`) · en
     * colonne flexible, la feuille ne protège ses enfants (`flex-shrink:0`)
     * qu'au bureau · avec les barres du navigateur affichées (100svh ≈ 280 à
     * 325 px), le rail (266 px, 320 avec la Tour de contrôle) rétrécissait ses
     * boutons sous 44 px au lieu de défiler. Ici il défile, « Plus de modules »
     * reste au bout.
     */
    rail: {
      display: 'grid', gridAutoRows: 'max-content', justifyItems: 'center', alignContent: 'start', rowGap: `${ECART_ENTREES_RAIL}px`,
      top: `calc(${MARGE}px + ${SURE_HAUT})`, bottom: 'auto',
      maxHeight: `calc(100svh - ${2 * MARGE}px - ${SURE_HAUT} - ${SURE_BAS})`, overflowY: 'auto', scrollbarWidth: 'none',
    },
    /** La fenêtre · sa marge haute de téléphone (20 px) ramenée à celle de l'application (12 px). */
    fenetre: { paddingTop: `${MARGE}px` },
    /** La rangée de marque, vide au téléphone (logo et libellé masqués) · elle ajoutait sa marge en tête de colonne. */
    rangeeMarque: { width: 'auto', display: 'none' },
    app: {
      minHeight: '100vh',
      paddingLeft: `calc(${RETRAIT_RAIL_COTE}px + ${SURE_GAUCHE})`,
      paddingBottom: `calc(${RESERVE_BAS_COURTE}px + ${SURE_BAS})`,
      ...(orbe ? { paddingRight: `calc(${GOUTTIERE_ORBE_COURTE}px + ${SURE_DROITE})` } : null),
    },
    orbe: { bottom: `calc(${C.railBas}px + ${SURE_BAS})` },
    /** Centrée sur la colonne de contenu et jamais plus large qu'elle · elle ne passe pas sur le rail (la feuille la centre sur l'écran). */
    barreAction: { bottom: `calc(${C.railBas}px + ${SURE_BAS})`, left: `calc(50% + ${(RETRAIT_RAIL_COTE - MARGE) / 2}px)`, maxWidth: `calc(100vw - ${2 * RETRAIT_RAIL_COTE}px)` },
    feuille: { bottom: `calc(${C.railBas}px + ${SURE_BAS})`, maxHeight: `calc(100svh - ${2 * C.railBas}px - ${SURE_HAUT} - ${SURE_BAS})` },
    /** Les panneaux de l'en-tête (cloche, profil) · voir `PANNEAU_HAUT_COURT`. */
    panneau: {
      top: `calc(${PANNEAU_HAUT_COURT}px + ${SURE_HAUT})`,
      maxHeight: `calc(100svh - ${2 * PANNEAU_HAUT_COURT}px - ${SURE_HAUT} - ${SURE_BAS})`,
      overflowY: 'auto', display: 'grid', gridAutoRows: 'max-content', alignContent: 'start',
    },
  } as const;
}

/** La taille du titre sur un écran court · le pas sous 25 px dans l'échelle de la maquette (20,5 px). */
export const TITRE_EN_TETE_COURT_PX = 20.5;

/** Le sous-titre · la taille de la maquette avant la surcharge à 14 px (`.top .ttl small{font-size:12.5px}`) · une ligne de plus tient. */
export const SOUS_TITRE_COURT_PX = 12.5;

/**
 * L'en-tête sur un écran court · titre et sous-titre empilés dans la colonne
 * de gauche, les outils à droite sur les deux rangées · l'en-tête prend la
 * hauteur de ses outils (44 px) au lieu de deux rangées et d'un écart.
 */
export const STYLE_EN_TETE_COURT = {
  entete: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: '10px', rowGap: '2px', alignItems: 'center', marginBottom: '10px' },
  titre: { display: 'contents' },
  h1: { gridColumn: '1', gridRow: '1', fontSize: `${TITRE_EN_TETE_COURT_PX}px`, overflowWrap: 'break-word' },
  sous: { gridColumn: '1', gridRow: '2', fontSize: `${SOUS_TITRE_COURT_PX}px` },
  outils: { gridColumn: '2', gridRow: '1 / span 2', gap: '6px' },
  recherche: { display: 'grid', placeContent: 'center', padding: '0', borderRadius: '50%', color: 'var(--fg)' },
} as const satisfies Record<string, Readonly<Record<string, string>>>;

/**
 * Les panneaux de l'en-tête sur un écran court · ils passent PAR-DESSUS
 * l'en-tête (`PANNEAU_HAUT_COURT`) et couvrent la cloche et l'avatar qui les
 * ont ouverts · au toucher, rien dans le panneau ne le fermait, et une
 * tabulation au-delà de sa dernière commande atteignait les éléments cachés
 * dessous. Sur un écran court seulement (le portrait et le bureau gardent
 * leur déclencheur visible) ·
 *  · un bouton « Fermer » dans l'en-tête du panneau, cible de 44 px ;
 *  · le panneau se ferme quand le focus ENTRE dans un élément hors de lui
 *    (une perte de focus sans cible · clic sur du vide, passage par la barre
 *    du navigateur · ne ferme rien, l'entrée suivante ailleurs, si) ; le
 *    focus revient au déclencheur.
 */
export type PanneauEnTete = 'notifs' | 'profil';

/** Les panneaux de l'en-tête · ceux qui couvrent leur déclencheur sur un écran court. */
export function estPanneauEnTete(p: string | null | undefined): p is PanneauEnTete {
  return p === 'notifs' || p === 'profil';
}

/**
 * Le déclencheur d'un panneau de l'en-tête (id du DOM) · iOS Safari ne donne
 * PAS le focus à un bouton touché · `document.activeElement` vaut alors
 * `body` et le focus ne reviendrait à rien à la fermeture. La coquille prend
 * alors le déclencheur par son id.
 */
export function idDeclencheurPanneau(p: string | null | undefined): 'bell' | 'me' | null {
  return p === 'notifs' ? 'bell' : p === 'profil' ? 'me' : null;
}

/** Le bouton « Fermer » s'affiche-t-il dans ce panneau ? */
export function fermerDansPanneau(e: { court: boolean; panneau: string | null | undefined }): boolean {
  return e.court && estPanneauEnTete(e.panneau);
}

/** Le focus entre quelque part pendant que le panneau est ouvert · faut-il le fermer ? `cibleHorsPanneau` · `null` sans cible. */
export function fermerAuFocusSortant(e: { court: boolean; panneau: string | null | undefined; cibleHorsPanneau: boolean | null }): boolean {
  return fermerDansPanneau(e) && e.cibleHorsPanneau === true;
}

/** Le libellé du bouton, par panneau · le nom accessible dit ce qu'il ferme. */
export const LIBELLE_FERMER_PANNEAU: Record<PanneauEnTete, string> = { notifs: 'Fermer les notifications', profil: 'Fermer le profil' };

/** Le bouton « Fermer » · rond, cible tactile de 44 px, aligné à droite dans l'en-tête du panneau. */
export const STYLE_FERMER_PANNEAU = {
  width: `${ENTREE_RAIL_PX}px`, height: `${ENTREE_RAIL_PX}px`, flex: 'none', marginLeft: 'auto', borderRadius: '50%',
  border: '1px solid var(--edge2)', background: 'var(--glass2)', color: 'var(--fg)', display: 'grid', placeContent: 'center', cursor: 'pointer', padding: '0',
} as const;
