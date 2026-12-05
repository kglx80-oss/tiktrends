/**
 * Spatial · la SOUS-NAVIGATION au téléphone · une rangée qui défile.
 *
 * La maquette prévoit que la sous-navigation défile de côté
 * (`.subnav{overflow-x:auto;scrollbar-width:none}`), mais la même feuille donne
 * à toute `.seg` un `flex-wrap:wrap` · les onglets passent à la ligne au lieu
 * de défiler. Au téléphone, chaque onglet est en plus porté à 44 px de haut
 * (`cibles-tactiles`) · chaque rangée s'épaissit d'autant. Mesuré au banc
 * (iPhone 13, 390 × 664 visibles, 114 écrans) · 54 écrans à 3 rangées ou plus,
 * 12 rangées sur les 21 écrans Admin, où l'en-tête et la sous-navigation
 * prennent 135 à 141 % du premier écran. Les onglets de la fiche projet
 * (`.wshead > .seg`) passent à la ligne pour la même raison.
 *
 * `spatial.css` est figée à l'octet (garde `spatial-fondation`) · comme pour
 * les cibles tactiles, la COQUILLE pose au téléphone SEULEMENT un style en
 * ligne aux rangées d'onglets de section (`RANGEES_ONGLETS`) · une seule
 * rangée (`nowrap`) qui défile, d'onglets qui ne rétrécissent pas. Un fondu
 * de bord dit qu'il reste des onglets de ce côté, et l'onglet actif est ramené
 * au centre de la rangée à l'arrivée. Le rendu serveur et le bureau ne
 * changent pas.
 */

/**
 * Les rangées d'ONGLETS DE SECTION · une `.seg` qui mène d'une vue à l'autre de
 * la même rubrique. Même cause (`.seg{flex-wrap:wrap}`), même correctif.
 */
export const RANGEES_ONGLETS: ReadonlyArray<{ selecteur: string; motif: string }> = [
  { selecteur: 'nav.seg.subnav', motif: 'sous-navigation d’une rubrique (`SousNav`) · 21 onglets sur 12 rangées dans l’Admin, 7 sur 3 dans Résultats' },
  { selecteur: '.wshead > .seg', motif: 'onglets de la fiche projet (Brief & références, Canvas, Créations, Activité) · 4 onglets sur 2 rangées' },
  // Même cause (`.steps{flex-wrap:wrap}`) · relevé n° 2, mesuré au banc (main 6cb383ab) · 4 étapes sur 2 rangées (84 px)
  // à 390, 3 rangées (130 px) à 360, puis 3 rangées de 44 px une fois les étapes portées à la cible · le choix de
  // marque passait sous la barre « Annuler · Écrire le brief ». Une rangée de 44 px · la marque remonte de 38 px
  // (390) et 84 px (360), entière au-dessus de la barre.
  { selecteur: 'nav.steps', motif: 'étapes de l’assistant « Nouveau projet » · 4 étapes sur 2 à 3 rangées, le choix de marque sous la barre d’action' },
];

/** Toutes les rangées d'onglets de section, en un sélecteur. */
export const SELECTEUR_RANGEE_ONGLETS = RANGEES_ONGLETS.map((r) => r.selecteur).join(', ');

/** L'onglet de la vue courante · un lien de page (`SousNav`), un bouton enfoncé (fiche projet) ou l'étape en cours (assistant). */
export const SELECTEUR_ONGLET_ACTIF = 'a[aria-current="page"], button[aria-pressed="true"], button[aria-current="step"]';

/**
 * L'onglet qui devient actif SANS être touché · l'étape en cours d'un
 * assistant (`aria-current="step"`), qui avance par la barre d'action en bas
 * d'écran. La rangée est déjà là · sans recentrage, l'étape suivante restait
 * sous le fondu ou hors de la rangée (relecture de #1190). Un onglet de page
 * (`aria-current="page"`) ou enfoncé (`aria-pressed`) vient d'être touché ·
 * il est visible, la rangée ne bouge pas sous le doigt.
 */
export function recentrerQuandActif(ariaCurrent: string | null): boolean {
  return ariaCurrent === 'step';
}

/**
 * La largeur du fondu de bord (px CSS) · de l'ordre du rembourrage d'un onglet
 * (`.seg a{padding:7px 14px}`) plus l'écart (`.seg{gap:4px}`), assez pour
 * entamer le libellé suivant sans le rendre illisible.
 */
export const FONDU_BORD_PX = 24;

/**
 * Le style en ligne posé à la rangée au téléphone (propriétés CSS,
 * kebab-case). Une seule rangée qui défile, barre masquée, jamais plus large
 * que son conteneur · la sous-navigation tient déjà les trois derniers de la
 * feuille (`.subnav`), la fiche projet non. `scroll-padding-inline-start` et
 * `-end` gardent un onglet atteint au clavier (focus) hors du fondu.
 */
export function styleSousNavDefilante(): Record<string, string> {
  // Les deux longues plutôt que le raccourci · une propriété longue se pose, se lit et se retire telle quelle.
  return { 'flex-wrap': 'nowrap', 'overflow-x': 'auto', 'scrollbar-width': 'none', 'max-width': '100%', 'scroll-padding-inline-start': `${FONDU_BORD_PX}px`, 'scroll-padding-inline-end': `${FONDU_BORD_PX}px` };
}

/**
 * Le style en ligne posé à chaque onglet de la rangée au téléphone. Les
 * onglets ne rétrécissent pas · sur une seule rangée, un élément flexible se
 * comprime jusqu'à sa largeur minimale, que la cible tactile fixe à 44 px
 * (`min-width`, `cibles-tactiles`) · les libellés (`white-space:nowrap`)
 * débordaient alors les uns sur les autres (vu au banc, Admin à 390 px).
 */
export function styleOngletDefilant(): Record<string, string> {
  return { 'flex-shrink': '0' };
}

export interface MesureDefilement {
  /** `scrollLeft` · ce qui est déjà passé à gauche. */
  defilement: number;
  /** `clientWidth` · la largeur visible. */
  visible: number;
  /** `scrollWidth` · la largeur de toute la rangée. */
  totale: number;
}

/**
 * Les bords derrière lesquels il reste des onglets. Une tolérance d'un pixel ·
 * les largeurs fractionnaires arrondies laissent un reste d'un pixel quand la
 * rangée est au bout.
 */
export function bordsMasques(m: MesureDefilement): { gauche: boolean; droite: boolean } {
  return { gauche: m.defilement > 1, droite: m.defilement + m.visible < m.totale - 1 };
}

/**
 * Le masque du fondu (`mask-image`), sur les seuls bords qui cachent des
 * onglets · `null` quand toute la rangée est visible (rien à poser). Les
 * arrêts sont en pixels depuis le bord gauche de la boîte (`largeur` · sa
 * largeur de bordure à bordure, `offsetWidth`) plutôt qu'en `calc(100% - …)`,
 * que des moteurs de style refusent dans un dégradé.
 */
export function masqueFondu(b: { gauche: boolean; droite: boolean }, largeur: number): string | null {
  if (!b.gauche && !b.droite) return null;
  const l = Math.max(Math.round(largeur), 2 * FONDU_BORD_PX);
  const g = b.gauche ? `transparent 0px, #000 ${FONDU_BORD_PX}px` : '#000 0px';
  const d = b.droite ? `#000 ${l - FONDU_BORD_PX}px, transparent ${l}px` : `#000 ${l}px`;
  return `linear-gradient(to right, ${g}, ${d})`;
}

/**
 * Le `scrollLeft` qui centre l'onglet actif dans la rangée, borné aux deux
 * bouts. `gauche` · la position de l'onglet depuis le début de la rangée
 * (indépendante du défilement), `largeur` · la sienne.
 */
export function defilementCentre(onglet: { gauche: number; largeur: number }, m: Omit<MesureDefilement, 'defilement'>): number {
  const max = Math.max(0, m.totale - m.visible);
  const vise = onglet.gauche + onglet.largeur / 2 - m.visible / 2;
  return Math.round(Math.min(max, Math.max(0, vise)));
}
