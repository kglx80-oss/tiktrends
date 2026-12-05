import { CIBLE_TACTILE_PX, styleZoneTactile } from './cibles-tactiles';

/**
 * Spatial · deux cibles ISOLÉES au téléphone, qu'aucune primitive de la
 * coquille ne couvre (relevé n° 2, G9 ; relecture de #1189). Pur.
 *
 * 1 · Le site d'une marque (`/brands`) · un lien SEUL dans sa ligne de carte
 *     (`small`), ni lien de phrase (la coquille n'étend que ceux-là) ni
 *     bouton · 185 × 13 au banc. Sa zone s'étend en hauteur (rembourrage et
 *     marge négative égaux · le texte et la carte ne bougent pas) et passe
 *     devant le `small` des compteurs qui le suit dans la grille `.bcard`
 *     (`position: relative`) · sans cela, la zone utile retombait à ≈ 37 px.
 *
 * 2 · « Retirer cette règle » · une croix de 16 px dans une pastille de règle
 *     (`.pill{padding:4px 11px}`, texte de 12 px · 26 à 27 px de haut). Une
 *     zone invisible de 44 px est centrée sur la croix · elle déborde de 14 px
 *     de chaque côté et de 9 px au-dessus et au-dessous de la pastille. Deux
 *     garde-fous ·
 *      · l'écart texte-croix passe de 6 à 14 px · un doigt posé sur le texte
 *        ne retire jamais la règle ;
 *      · l'écart entre deux RANGÉES de pastilles passe de 6 à 18 px (le pas
 *        des rangées atteint la cible, comme `margeLigneTactile`) · deux zones
 *        voisines ne se chevauchent plus · avec 6, elles se mordaient de 12 px
 *        et toucher le bord retirait la règle d'à côté, sans confirmation.
 */

/** La ligne du site dans une carte de marque · `small` à 11,5 px, 13 px de haut (banc, 390 et 360). */
export const LIGNE_SITE_MARQUE_PX = 13;

/** Le style du lien du site au téléphone (propriétés React). */
export function styleLienSeulTelephone(hauteurLigne: number = LIGNE_SITE_MARQUE_PX): Record<string, string> {
  const v = Math.max(0, Math.ceil((CIBLE_TACTILE_PX - hauteurLigne) / 2));
  return { display: 'inline-block', position: 'relative', paddingTop: `${v}px`, paddingBottom: `${v}px`, marginTop: `-${v}px`, marginBottom: `-${v}px` };
}

/**
 * La pastille d'une règle · 26 px dessinés par la feuille (4 + 4 de rembourrage,
 * croix de 16, 2 de bordure) ; 27 mesurés au banc à 390 sur une pastille d'une
 * ligne (le texte de 12 px arrondit), 62 sur une règle de trois lignes. On
 * retient le plus petit (26) · l'écart des rangées vaut 18, et une pastille de
 * 27 garde 1 px de marge. Sa croix « Retirer », 16 px ; l'écart de la pastille, 6 px.
 */
export const PASTILLE_REGLE = { hauteur: 26, croix: 16, ecart: 6 } as const;

/** L'écart entre deux rangées de pastilles pour que leurs zones de 44 px ne se recouvrent pas. */
export function ecartRangeesPastilles(hauteurPastille: number = PASTILLE_REGLE.hauteur, ecart: number = PASTILLE_REGLE.ecart, cible: number = CIBLE_TACTILE_PX): number {
  return Math.max(ecart, Math.ceil(cible - hauteurPastille));
}

/** Les styles de « Retirer » au téléphone · la croix, sa zone, la rangée de pastilles. */
export function styleRetirerTelephone(): { croix: Record<string, string>; zone: Record<string, string>; rangee: Record<string, string> } {
  const deborde = (CIBLE_TACTILE_PX - PASTILLE_REGLE.croix) / 2;
  return {
    croix: { position: 'relative', marginLeft: `${deborde - PASTILLE_REGLE.ecart}px` },
    zone: styleZoneTactile(),
    rangee: { rowGap: `${ecartRangeesPastilles()}px` },
  };
}
