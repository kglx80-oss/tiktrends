/**
 * Spatial · les cibles tactiles que l'ÉCRAN pose lui-même, et les liens dans
 * le texte · au téléphone (complète `cibles-tactiles`).
 *
 * 1. Le plancher de l'écran sous le zoom de la vue. Une quarantaine d'écrans
 *    écrivent eux-mêmes `minHeight: 44` sur leurs gestes (puces « Grille /
 *    Liste » de la Veille, gestes « Analyser avec Jarvis » d'Adsmap, « Suivre »
 *    du Radar…). La coquille respecte la valeur en ligne d'un écran · mais la
 *    maquette zoome la vue de trois sections (`ZOOM_VUE_SECTION`) et ces 44 px
 *    n'en font que 39,6 à l'écran dans la Veille, 41,8 en Résultats et en
 *    Bibliothèque. Mesuré au banc à 390 px (relevé du 01/12) · `button.chip`
 *    40 px, `a.btn.sm` et `a.chip` 42 px, `button.btn.pri` 40 px, sur
 *    /veille, /saved, /radar, /tags, /veille/scale, /adsmap et ses fiches.
 *    Règle · une valeur plancher en px À LA CIBLE OU AU-DESSUS (l'écran vise la
 *    cible) est portée à la cible sous le zoom ; une valeur SOUS la cible reste
 *    un choix délibéré de l'écran (la coquille la garde, comme avant).
 *
 * 2. Le lien dans une phrase (« un ticket au support », « Registre IA »,
 *    « voir toutes les marques ») · 14 à 15 px de haut, la hauteur de sa ligne.
 *    L'agrandir épaissirait la ligne · on étend sa ZONE · il passe en
 *    `inline-block` (il ne se coupe plus entre deux lignes), reçoit le
 *    rembourrage qui porte sa boîte à la cible, et une marge négative égale ·
 *    sa boîte de marge garde la taille du texte, la ligne ne bouge pas.
 */
import { CIBLE_TACTILE_PX, cibleSousZoom } from './cibles-tactiles';

/** Les propriétés plancher qu'un écran pose pour atteindre la cible. */
export const PROPRIETES_PLANCHER = ['min-height', 'min-width'] as const;

/** Les éléments qui portent une valeur plancher en ligne (sérialisation React ou CSSOM). */
export const SELECTEUR_PLANCHER = '[style*="min-height"],[style*="min-width"]';

/**
 * La valeur qui remplace le plancher `valeur` posé par l'écran sous ce zoom,
 * ou `null` s'il tient déjà (ou s'il n'est pas une valeur de cible).
 */
export function plancherSousZoom(valeur: string, zoom = 1): string | null {
  const m = /^(\d+(?:\.\d+)?)px$/.exec(valeur.trim());
  if (!m) return null;
  const v = Number(m[1]);
  if (v < CIBLE_TACTILE_PX) return null;
  const cible = cibleSousZoom(zoom);
  return v >= cible ? null : `${cible}px`;
}

/**
 * Le style d'un lien dans une phrase dont la boîte (px CSS, avant zoom) mesure
 * `hauteur` × `largeur` · la zone s'étend sur chaque axe trop court, la marge
 * négative rend à la ligne exactement ce que le rembourrage prend. Vide si le
 * lien atteint déjà la cible.
 */
export function styleLienEnLigne(hauteur: number, largeur: number, zoom = 1): Record<string, string> {
  const cible = cibleSousZoom(zoom);
  const v = Math.max(0, Math.ceil((cible - hauteur) / 2));
  const h = Math.max(0, Math.ceil((cible - largeur) / 2));
  if (!v && !h) return {};
  return {
    ...(v ? { paddingTop: `${v}px`, paddingBottom: `${v}px`, marginTop: `-${v}px`, marginBottom: `-${v}px` } : {}),
    ...(h ? { paddingLeft: `${h}px`, paddingRight: `${h}px`, marginLeft: `-${h}px`, marginRight: `-${h}px` } : {}),
  };
}

/** Une boîte à l'écran (`getBoundingClientRect`). */
export interface BoiteEcran { top: number; bottom: number; left: number; right: number }

/**
 * La zone étendue d'un lien ne doit recouvrir AUCUN autre contrôle · pour
 * chaque côté, ce que la zone (`zone`) mord sur un contrôle voisin situé de ce
 * côté du texte (`texte`), en px à l'écran. La coquille rend autant de marge
 * négative de ce côté · la ligne s'ouvre de ce peu, le voisin s'écarte, la zone
 * garde sa taille (mesuré au banc · « voir toutes les marques » mordait d'1 px
 * sur la première carte projet).
 */
export function chevauchementsLien(zone: BoiteEcran, texte: BoiteEcran, voisins: readonly BoiteEcran[]): { haut: number; bas: number; gauche: number; droite: number } {
  const r = { haut: 0, bas: 0, gauche: 0, droite: 0 };
  for (const v of voisins) {
    const ix = Math.min(zone.right, v.right) - Math.max(zone.left, v.left);
    const iy = Math.min(zone.bottom, v.bottom) - Math.max(zone.top, v.top);
    if (ix <= 0 || iy <= 0) continue;
    if (v.top >= texte.bottom) r.bas = Math.max(r.bas, zone.bottom - v.top);
    else if (v.bottom <= texte.top) r.haut = Math.max(r.haut, v.bottom - zone.top);
    else if (v.left >= texte.right) r.droite = Math.max(r.droite, zone.right - v.left);
    else if (v.right <= texte.left) r.gauche = Math.max(r.gauche, v.right - zone.left);
  }
  return r;
}
