/**
 * Spatial · les COUCHES BASSES de la coquille · le rail (barre du bas au
 * téléphone), l'orbe Jarvis (`#jv`) et la barre d'action (`#orn`). Pur.
 *
 * La feuille de la maquette est figée à l'octet (garde `spatial-fondation`) et
 * pose deux règles contradictoires sous 760 px · `.jv{bottom:150px}` puis
 * `body .jv{bottom:24px;right:14px}` (la seconde gagne), `.rail` centré puis
 * collé à gauche (la seconde gagne). Résultat mesuré au banc (main 35233d06,
 * Playwright, 390 × 664 et 360 × 740) ·
 *
 *  | couche            | bas (px) | hauteur | largeur                         |
 *  | ----------------- | -------- | ------- | ------------------------------- |
 *  | rail              | 14       | 66      | 272 · 322 avec la Tour de contrôle |
 *  | orbe (téléphone)  | 24       | 46      | 46, à 14 px du bord droit       |
 *  | barre `#orn`      | 86       | 62      | selon ses boutons, centrée      |
 *
 * L'orbe était donc DANS la bande du rail · à 390 px elle mord de 4 px le rail
 * du compte fondateur (x 330-376 contre 12-334), à 360 px de 34 px et couvre
 * le bouton « Plus de modules » (`elementFromPoint` → l'orbe). Au bureau
 * (1440 × 900), l'orbe de 54 px à 22 px du bord droit (x 1364-1418) couvre les
 * 26 derniers px du contenu (fenêtre jusqu'à 1420, marge intérieure 30 px) ·
 * le bouton « Voir les lots à conclure » de l'Accueil, l'envoi de Jarvis.
 *
 * Le correctif tient en trois valeurs, posées en ligne par la coquille ·
 *  · au téléphone, l'orbe passe AU-DESSUS du rail (bande à part, aucune largeur
 *    d'écran ne peut plus les faire se croiser) ; la barre `#orn` la masque
 *    déjà (règle de la feuille `body:has(.orn:not([hidden])) .jv`) ;
 *  · au bureau, la marge droite de l'application laisse à l'orbe sa propre
 *    gouttière · le contenu s'arrête avant elle ;
 *  · la réserve du bas du contenu couvre la plus haute couche.
 *
 * Une valeur « téléphone » et une valeur « bureau » dans UN SEUL style en ligne,
 * sans attendre l'hydratation (le rendu serveur ne sait pas la largeur · un
 * style posé après coup ferait sauter la page à chaque chargement) · le seuil
 * de la maquette (760 px) est porté par `clamp()` ·
 * `clamp(petit, (100vw - 760.5px) * 1000, grand)` vaut `petit` à 760 px et
 * moins, `grand` à 761 px et plus (le facteur rend la transition plus étroite
 * qu'un pixel). `100vw` compte la barre de défilement, comme la requête média.
 */

import { PREFIXE_SPATIAL } from '../bascule';

/** Les mesures de la maquette (px CSS), relevées au banc · voir le tableau. */
export const COUCHES_BASSES = {
  /** `.rail{bottom:calc(14px + safe)}` au téléphone. */
  railBas: 14,
  /** 8 + 48 (« Plus de modules », en ligne) + 8, bordures 1 + 1. */
  railHauteur: 66,
  /** `.orn{bottom:calc(86px + safe)}` au téléphone. */
  ornBas: 86,
  /** 8 + 44 (bouton à cible tactile) + 8, bordures 1 + 1. */
  ornHauteur: 62,
  /** `.jv .orb{width:46px;height:46px}` au téléphone. */
  orbeTelephone: 46,
  /** `.jv .orb{width:54px}` au bureau, `.jv{right:calc(22px + safe)}`. */
  orbeBureau: 54,
  orbeBureauDroite: 22,
  /** `.win{padding:26px 30px 32px}` au bureau · la marge intérieure de la fenêtre. */
  fenetreMargeDroite: 30,
  /** `.app{padding-right:max(20px, safe)}` au bureau, `max(12px, safe)` au téléphone. */
  appMargeBureau: 20,
  appMargeTelephone: 12,
  /** `.app{padding-block:12px 170px}` au téléphone · la réserve de la maquette sous le contenu. */
  reserveMaquette: 170,
  /** `.sheet{bottom:calc(206px + safe)}` au téléphone · la feuille (marques, modules) monte depuis là. */
  sheetBas: 206,
  /** La marge laissée au-dessus de la feuille, sous le haut de l'écran. */
  sheetMargeHaut: 16,
  /** `.notif{top:calc(86px + safe)}` · les panneaux de l'en-tête (cloche, profil) partent de là. */
  panneauHaut: 86,
  /** `.notif{width:min(430px,calc(100vw - 24px))}` · ce que la largeur retire à l'écran, deux marges égales supposées. */
  panneauRetraitLargeur: 24,
  /** L'écart entre deux couches empilées, et entre le contenu et la couche la plus haute. */
  ecart: 10,
} as const;

const C = COUCHES_BASSES;
const SURE_BAS = 'env(safe-area-inset-bottom, 0px)';
const SURE_DROITE = 'env(safe-area-inset-right, 0px)';
/** Le seuil de la maquette (`max-width:760px`) · entre 760 et 761 px. */
const SEUIL = '760.5px';

/** Hauteur (px, au-dessus de la zone sûre) où commence l'orbe au téléphone · juste au-dessus du rail. */
export const ORBE_BAS_TELEPHONE = C.railBas + C.railHauteur + C.ecart;

/** Le haut de la plus haute couche du téléphone (px, au-dessus de la zone sûre) · orbe ou barre d'action. */
export const HAUT_COUCHES_TELEPHONE = Math.max(ORBE_BAS_TELEPHONE + C.orbeTelephone, C.ornBas + C.ornHauteur);

/**
 * Le dégagement sous un contenu qui doit rester visible AU-DESSUS du rail seul
 * (le compositeur de Jarvis, sur la page Jarvis où l'orbe n'est pas posée) ·
 * en px, la zone sûre s'ajoute.
 */
export const DEGAGEMENT_RAIL_TELEPHONE = C.railBas + C.railHauteur + C.ecart;

/** La marge droite (px) de l'application au bureau · la fenêtre s'arrête là où le contenu dégage l'orbe d'un écart. */
export const MARGE_DROITE_BUREAU = C.orbeBureauDroite + C.orbeBureau + C.ecart - C.fenetreMargeDroite;

/** `bottom` de l'orbe · au-dessus du rail au téléphone, à sa place de la maquette (22 px) au bureau. */
export function basOrbe(): string {
  return `calc(clamp(${C.orbeBureauDroite}px, (${SEUIL} - 100vw) * 1000, ${ORBE_BAS_TELEPHONE}px) + ${SURE_BAS})`;
}

/** `padding-right` de l'application · la maquette au téléphone, la gouttière de l'orbe au bureau. */
export function margeDroiteApplication(): string {
  return `clamp(max(${C.appMargeTelephone}px, ${SURE_DROITE}), (100vw - ${SEUIL}) * 1000, calc(${MARGE_DROITE_BUREAU}px + ${SURE_DROITE}))`;
}

/**
 * La page qui porte déjà Jarvis à l'écran (son compositeur) · l'orbe « Demander
 * à Jarvis sur cette page » y est redondante et couvrait le bouton d'envoi
 * (bureau) · elle n'est pas posée. Le tiroir reste ouvert à la touche J.
 */
export function orbeSurChemin(chemin: string): boolean {
  const propre = (chemin.split(/[?#]/)[0] ?? '').replace(/\/+$/, '');
  // Le chemin de l'adresse (`/jarvis`) ou le chemin interne de l'arbre Spatial (`/sp/jarvis`, réécriture).
  return propre !== '/jarvis' && propre !== `${PREFIXE_SPATIAL}/jarvis`;
}

/**
 * La hauteur du fil de Jarvis au téléphone · son bas (le compositeur et
 * « Envoyer ») s'arrête au-dessus du rail sur le PREMIER écran (`100svh` · la
 * hauteur avec les barres du navigateur affichées). `haut` · la position du
 * haut du fil dans la page (px). Jamais sous `plancher` · sur un écran trop
 * court, le fil garde une hauteur utilisable et le compositeur s'atteint en
 * faisant défiler.
 */
export function hauteurFilTelephone(haut: number, plancher = 300): { height: string; minHeight: string } {
  const retrait = Math.max(0, Math.round(haut)) + DEGAGEMENT_RAIL_TELEPHONE;
  return { height: `calc(100svh - ${retrait}px - ${SURE_BAS})`, minHeight: `${plancher}px` };
}

/**
 * La feuille du téléphone (`#sheet` · marques, « Tous les modules ») · la
 * maquette la pose à 206 px du bas SANS hauteur maximale ni défilement · avec
 * cinq marques et plus (iPhone SE · ~548 px visibles) ou en paysage, son titre
 * et ses premières entrées sortaient par le haut, inatteignables. Elle est
 * bornée à l'écran visible (`100svh`, barres du navigateur affichées) et défile.
 */
export function feuilleTelephone(): { maxHeight: string; overflowY: 'auto' } {
  return { maxHeight: `calc(100svh - ${C.sheetBas + C.sheetMargeHaut}px - ${SURE_BAS})`, overflowY: 'auto' };
}

/**
 * Les panneaux de l'en-tête au téléphone (`.notif` · la cloche `#notif`, le
 * profil `#memenu`) · la maquette les pose à 86 px du haut avec
 * `right:max(20px,…)`, `width:min(430px,calc(100vw - 24px))` et
 * `max-height:calc(100vh - 110px)`. Mesuré au banc (main a6e8372b, Playwright) ·
 *
 *  | écran     | cloche · gauche / droite | bas du panneau / haut du rail |
 *  | --------- | ------------------------ | ----------------------------- |
 *  | 390 × 664 | 4 / 20 px                | 640 / 584 · 56 px dessous     |
 *  | 360 × 740 | 4 / 20 px                | 716 / 660 · 56 px dessous     |
 *
 * Le panneau (z-index 36) couvrait la barre de navigation (z-index 5). Mêmes
 * bornes que la feuille (`feuilleTelephone` · `100svh`, zone sûre) · le bas
 * s'arrête au-dessus du rail d'un écart (`DEGAGEMENT_RAIL_TELEPHONE`), et la
 * marge droite est celle que la largeur suppose (24 px retirés · 12 de chaque
 * côté, la marge de l'application au téléphone) · le panneau est centré.
 */
export function panneauTelephone(): { right: string; maxHeight: string } {
  return {
    right: `max(${C.panneauRetraitLargeur / 2}px, ${SURE_DROITE})`,
    maxHeight: `calc(100svh - ${C.panneauHaut + DEGAGEMENT_RAIL_TELEPHONE}px - env(safe-area-inset-top, 0px) - ${SURE_BAS})`,
  };
}

/**
 * Une feuille ancrée SOUS son déclencheur (le sélecteur de marque du rail, au
 * bureau) · la feuille de la maquette est posée en bas à droite de l'écran
 * (`.sheet{right:22px;bottom:90px}`), loin du bouton en haut à gauche. `boite`
 * · le rectangle du déclencheur à l'écran ; `hauteurEcran` · la hauteur visible.
 */
export function ancrageSousDeclencheur(boite: { left: number; bottom: number }, hauteurEcran: number, ecart = 8): {
  top: string; left: string; right: string; bottom: string; maxHeight: string; overflowY: 'auto';
} {
  const haut = Math.round(boite.bottom + ecart);
  return { top: `${haut}px`, left: `${Math.round(boite.left)}px`, right: 'auto', bottom: 'auto', maxHeight: `${Math.max(160, Math.round(hauteurEcran - haut - 16))}px`, overflowY: 'auto' };
}
