import { styleTableDefilante } from '../admin/outils';
import { bordsMasques, masqueFondu, type MesureDefilement } from './sous-nav-defilante';

/**
 * Spatial · les TABLES qui défilent de côté au téléphone.
 *
 * Une table trop large pour l'écran défile dans sa tuile (`styleTableDefilante`,
 * #1167 · ou la feuille, pour la matrice des droits) au lieu de rogner ses
 * cellules. Parcours téléphone complet (main 95506420, banc, 390 × 844 et
 * 360 × 780) · deux défauts restaient ·
 *
 * 1 · Rien ne dit qu'il reste des colonnes à droite. La barre de défilement
 *     n'apparaît qu'au geste (iOS, Android) · la table semble finir au bord de
 *     la tuile. Mesuré au banc · « Tous les espaces » et « Comptes de test »
 *     (`/console`) 700 px dans 294 (390) et 264 (360) visibles, « Équipe
 *     interne » 700 dans 294, la matrice des droits 650 dans 294 (264 à 360).
 *     La coquille pose, AU TÉLÉPHONE SEULEMENT, le fondu de bord de la
 *     sous-navigation (`bordsMasques`, `masqueFondu`) sur le bord qui cache
 *     encore des colonnes · il suit le défilement et disparaît au bout.
 *     `spatial.css` est figée (garde `spatial-fondation`) · tout passe en
 *     ligne, comme pour les rangées d'onglets.
 *
 * 2 · Une table VIDE défilait quand même · son message (« Aucun membre
 *     inscrit… », `/admin/equipe`) vivait dans la piste de 700 px et ne se
 *     lisait qu'en défilant de côté (294 px visibles à 390). Sans ligne,
 *     aucune colonne à protéger · la table ne défile pas, le message tient dans
 *     la largeur de l'écran.
 */

/**
 * Les tables qui peuvent défiler de côté · le fondu ne se pose que sur celle
 * qui déborde VRAIMENT (`scrollWidth > clientWidth`), mesurée à chaque
 * défilement et à chaque changement de taille.
 */
export const TABLES_DEFILANTES: ReadonlyArray<{ selecteur: string; motif: string }> = [
  { selecteur: '.atable', motif: 'table de l’Admin, de la Console, d’Analytics, de la Veille ou des Sauvegardes (`styleTableDefilante`) · 700 px dans 294 visibles à 390' },
  { selecteur: '.amx', motif: 'matrice des droits (Rôles & droits, `.amx{overflow-x:auto}` de la feuille) · 650 px dans 294 visibles à 390' },
  { selecteur: '.vtl', motif: 'frise du montage vidéo (`styleTableDefilante(largeurMinFrise)`) · une piste par scène' },
];

/** Toutes les tables défilantes, en un sélecteur. */
export const SELECTEUR_TABLES_DEFILANTES = TABLES_DEFILANTES.map((t) => t.selecteur).join(', ');

/**
 * Le style d'une table défilante au téléphone · `styleTableDefilante` quand la
 * table a des lignes ; rien quand elle est vide · son message (`Vide`) tient
 * alors dans la tuile au lieu de vivre dans une piste plus large que l'écran.
 */
export function styleTableTelephone(largeurMin: number, lignes: number): ReturnType<typeof styleTableDefilante> | undefined {
  return lignes > 0 ? styleTableDefilante(largeurMin) : undefined;
}

/**
 * Ce qui, rendu DANS une table, s'affiche par-dessus tout l'écran · la fenêtre
 * de la maquette (`.paywrap`, position fixe) ou tout dialogue modal. Un masque
 * posé sur un ancêtre s'applique aussi à ses descendants fixes · la fenêtre
 * « Gérer un membre » (rendue dans sa ligne de « Équipe interne ») n'était plus
 * visible que dans le rectangle de la table, alors qu'elle captait les touches
 * sur tout l'écran (relecture de #1194). Tant qu'une surcouche est ouverte dans
 * la table, le fondu se lève.
 */
export const SELECTEUR_SURCOUCHE_DANS_TABLE = '.paywrap, [aria-modal="true"]';

/** Une table défile de côté seulement si son débordement horizontal le permet (`auto` ou `scroll`). */
export function defileDeCote(overflowX: string): boolean {
  return overflowX === 'auto' || overflowX === 'scroll';
}

/**
 * Le masque d'une table au téléphone, ou `null` (rien à poser) · une table qui
 * ne défile pas (`overflow-x` ni `auto` ni `scroll` · elle peut déborder sans
 * qu'on puisse la faire défiler), une table qui tient dans l'écran, ou une
 * table qui contient une surcouche ouverte n'en reçoivent aucun. Sinon, le
 * fondu sur les bords qui cachent des colonnes (`masqueFondu`).
 */
export function masqueTable(t: MesureDefilement & { overflowX: string; largeur: number; surcouche: boolean }): string | null {
  if (t.surcouche || !defileDeCote(t.overflowX)) return null;
  return masqueFondu(bordsMasques(t), t.largeur);
}
