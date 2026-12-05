import { CIBLE_TACTILE_PX, cibleSousZoom, styleZoneTactile } from './cibles-tactiles';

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
 *
 * 3 · Les autres liens SEULS du parcours téléphone complet (main 95506420,
 *     banc, 390 × 844 et 360 × 780) · même correctif que le site d'une marque,
 *     la hauteur de LIGNE mesurée de chacun (`LIGNES_LIENS_SEULS`). Sous le
 *     zoom d'une vue (la Veille, 0,9), la cible posée grandit d'autant
 *     (`cibleSousZoom`) · 44 px À L'ÉCRAN.
 */

/** La ligne du site dans une carte de marque · `small` à 11,5 px, 13 px de haut (banc, 390 et 360). */
export const LIGNE_SITE_MARQUE_PX = 13;

/**
 * La hauteur d'une LIGNE (px CSS, avant le zoom de la vue) des liens seuls
 * relevés au parcours téléphone complet (main 95506420, banc, mesurée à 390 et
 * 360 · identique aux deux largeurs) ·
 *
 * | Lien                                              | Écran                 | Boîte mesurée            | Ligne  |
 * |---------------------------------------------------|-----------------------|--------------------------|--------|
 * | site d'un concurrent (`.sech a.faint`, 12 px)     | `/admin/intelligence` | 53 à 69 × 17,4           | 17,4   |
 * | « Support » (`.sech a.faint`, 12 px)              | `/console`            | 45 × 17,4                | 17,4   |
 * | titre d'un ticket (`.atr a`, 13 px)               | `/console`            | 189 × 34,8 (deux lignes) | 18,85  |
 * | « Tous les formats » (`a.back2`, 13 px, zoom 0,9) | `/veille/formats/[f]` | 111 × 17 à l'écran       | 18,85  |
 *
 * Le titre d'un ticket passe à la ligne · on retient UNE ligne (le cas le plus
 * court) · un titre de deux lignes et plus dépasse déjà la cible avec la même
 * extension.
 */
export const LIGNES_LIENS_SEULS = { petit: 17.4, courant: 18.85 } as const;

/**
 * Le style d'un lien seul au téléphone (propriétés React) · sa zone s'étend en
 * hauteur jusqu'à la cible sous le zoom de sa vue, par un rembourrage et une
 * marge négative égaux · le texte et la mise en page ne bougent pas.
 * `affichage` · `inline-flex` garde l'icône d'un lien qui en porte une
 * (« Tous les formats ») alignée sur son texte.
 */
export function styleLienSeulTelephone(
  hauteurLigne: number = LIGNE_SITE_MARQUE_PX,
  { zoom = 1, affichage = 'inline-block', margeBas = 0 }: { zoom?: number; affichage?: 'inline-block' | 'inline-flex'; margeBas?: number } = {},
): Record<string, string> {
  const v = Math.max(0, Math.ceil((cibleSousZoom(zoom) - hauteurLigne) / 2));
  // La marge du bas que la feuille donne au lien (`margeBas`) est GARDÉE · la marge posée en ligne la remplace, elle la retranche
  // donc du rembourrage (« Tous les formats » · `.back2{margin-bottom:14px}` · sans cela, la suite remontait de 14 px).
  return { display: affichage, position: 'relative', paddingTop: `${v}px`, paddingBottom: `${v}px`, marginTop: `-${v}px`, marginBottom: `${margeBas - v}px` };
}

/** La marge du bas de « Tous les formats » dans la feuille (`.back2{margin-bottom:14px}`), gardée par `margeBas`. */
export const MARGE_BAS_RETOUR_PX = 14;

/**
 * La cellule de table (`.atr > span`) qui porte un lien seul · la feuille la
 * rogne (`.atr>span{overflow:hidden;text-overflow:ellipsis}`), et rognait avec
 * elle la zone étendue du lien · le titre d'un ticket (`/console`) ne
 * répondait que sur ≈ 32 px, l'extension du haut coupée (relecture de #1193).
 * Au téléphone, la cellule laisse déborder (le titre passe déjà à la ligne,
 * l'ellipse n'y joue pas).
 */
export const STYLE_CELLULE_LIEN_SEUL: Readonly<Record<string, string>> = { overflow: 'visible' };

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
