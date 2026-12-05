/**
 * Spatial · les CIBLES TACTILES au téléphone.
 *
 * La maquette dessine pour la souris · `.btn.sm` à 34 px de haut, les puces à
 * 32-35 px, la cloche à 40 px, l'avatar à 38 px, les onglets de sous-navigation
 * à 33 px, les interrupteurs à 26-28 px. Mesuré au banc (planche finale, 36
 * écrans à 390 px) · 918 éléments interactifs sous 44 px, presque tous issus de
 * ces quelques primitives répétées sur chaque page.
 *
 * `spatial.css` est figée à l'octet (garde `spatial-fondation`) · on n'y ajoute
 * aucune règle. La coquille applique donc, au téléphone SEULEMENT, un style en
 * ligne aux primitives listées ici. Le rendu serveur et le bureau ne changent
 * pas (la parité avec la maquette tient à 1280).
 *
 * Deux façons d'atteindre la cible ·
 *  · `agrandir` · l'élément porte un fond ou une bordure (bouton, puce, onglet,
 *    pastille) · il grandit jusqu'à la cible (`min-height` / `min-width`), son
 *    contenu reste centré.
 *  · `deborder` · l'élément a une géométrie dessinée qu'un agrandissement
 *    casserait (le bouton glissant d'un interrupteur est posé en haut de sa
 *    piste) · la ZONE tactile s'étend par une bordure transparente, le fond est
 *    rogné à la boîte intérieure (`background-clip: padding-box`) et une marge
 *    négative de la même largeur garde la mise en page · rien ne bouge à l'œil.
 *    La maquette compte les bordures dans la taille (`*{box-sizing:border-box}`)
 *    · la largeur et la hauteur posées ajoutent donc les deux bordures, sans
 *    quoi la piste serait écrasée d'autant.
 *  · `zone` · une case à cocher DESSINÉE (bordure visible de 1,5 px, fond voilé)
 *    · `agrandir` la déformerait, `deborder` remplacerait sa bordure par la
 *    bordure transparente. La case ne change donc pas · c'est un ENFANT vide
 *    (`[data-zone-tactile]`, rendu par l'écran, inerte au bureau) que la
 *    coquille pose en absolu, centré sur la case, à la taille de la cible. Un
 *    enfant d'un bouton reçoit le doigt pour lui · le clic part de la case.
 *    Dans une LIGNE répétée (la liste), deux zones voisines se recouvriraient
 *    si le pas des lignes (hauteur + écart) restait sous la cible · la case
 *    reçoit alors la marge verticale qui porte la ligne au pas voulu.
 *
 * Les seuils · 44 px (WCAG 2.5.5, niveau AAA ; 44 pt des consignes Apple), le
 * plancher absolu à 24 px (WCAG 2.5.8, niveau AA). Ils valent À L'ÉCRAN · la
 * maquette zoome la vue de trois sections (`ZOOM_VUE_SECTION`), la valeur posée
 * y est divisée d'autant.
 */

export const CIBLE_TACTILE_PX = 44;
export const CIBLE_MINIMALE_PX = 24;

/**
 * Le zoom que `spatial.css` applique à la vue d'une section
 * (`body[data-sec=…] #win>.view{zoom:…}`) · 44 px posés dans la Veille n'en
 * font que 39,6 à l'écran. Recopié de la feuille, une garde web le relit.
 */
export const ZOOM_VUE_SECTION: Readonly<Record<string, number>> = { veille: 0.9, resultats: 0.95, bibliotheque: 0.95 };

/** La cible à poser (px CSS) pour qu'elle fasse `CIBLE_TACTILE_PX` à l'écran sous ce zoom. */
export function cibleSousZoom(zoom = 1): number {
  return Math.ceil(CIBLE_TACTILE_PX / (zoom > 0 ? zoom : 1));
}

/**
 * Ce qui est INTERACTIF · le même filtre que la mesure du banc. Une primitive
 * n'est touchée que si l'élément est interactif (`span.me` · un avatar affiché,
 * `.msg.me` · une bulle de conversation, ne le sont pas).
 */
export const SELECTEUR_INTERACTIF =
  'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],[role=radio],[role=menuitem]';

export type ModeCibleTactile = 'agrandir' | 'deborder' | 'zone';

/** `zone` · l'attribut de l'enfant vide qui porte la zone tactile (rendu par l'écran dans la case). */
export const ATTRIBUT_ZONE_TACTILE = 'data-zone-tactile';

/**
 * `zone` · le style que l'écran donne lui-même à l'enfant vide quand la case
 * hôte est une boîte flexible ou une grille AVEC un écart (`gap`) · sinon, au
 * bureau, l'enfant vide est un élément du flux et l'écart l'ajoute à la case
 * (la pastille de tag s'élargissait de 6 px · relecture de #1193). Hors du
 * flux, 0 × 0, il est inerte au bureau ; au téléphone, la coquille lui donne
 * sa place et sa taille (`styleZoneTactile`, même `position`).
 */
export const STYLE_ZONE_HORS_FLUX: Readonly<Record<string, string>> = { position: 'absolute' };

export interface PrimitiveTactile {
  /** Sélecteur CSS de la primitive (classes de `spatial.css`). */
  selecteur: string;
  /** Ce que la maquette lui donne, mesuré au banc à 390 px · le défaut corrigé. */
  motif: string;
  mode: ModeCibleTactile;
  /** `deborder` · la largeur et la hauteur dessinées par `spatial.css` (px), et son rayon. */
  largeur?: number;
  hauteur?: number;
  rayon?: number;
  /** `agrandir` · des propriétés en plus (centrer un lien qui n'est pas une boîte flexible). */
  style?: Readonly<Record<string, string>>;
  /**
   * `zone` · la case vit dans une ligne répétée · le rembourrage vertical de la
   * ligne et l'écart entre deux lignes (px, de `spatial.css`). Le pas des
   * lignes doit atteindre la cible, sinon la zone de la suivante recouvre la sienne.
   */
  ligne?: { rembourrage: number; ecart: number };
}

/**
 * Les champs de saisie de TEXTE · une case à cocher, un bouton radio, un
 * curseur ou un sélecteur de fichier ne grandissent pas (leur dessin natif se
 * déformerait) · ils vivent dans un `<label>` qui porte la cible.
 */
const CHAMPS_TEXTE = ['input:not([type])', ...['text', 'search', 'email', 'url', 'tel', 'number', 'password', 'date'].map((t) => `input[type=${t}]`)].join(',');

/** Centrer le libellé d'un lien qui grandit (un `<a>` n'est pas centré verticalement par nature). */
const CENTRER: Readonly<Record<string, string>> = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center' };

/**
 * Les primitives PARTAGÉES · chacune revient sur la plupart des écrans. Une
 * entrée = une classe de la maquette ; l'ordre ne compte pas.
 */
export const PRIMITIVES_TACTILES: readonly PrimitiveTactile[] = [
  { selecteur: '.btn', mode: 'agrandir', motif: 'bouton · `.btn.sm` 34 px, `.btn` 42 px, `.btn.icon` 42 px de large' },
  { selecteur: '.chip', mode: 'agrandir', motif: 'puce de filtre · 32 à 35 px' },
  { selecteur: '.seg a', mode: 'agrandir', style: CENTRER, motif: 'onglet de sous-navigation (`nav.seg.subnav`) · 33 px' },
  { selecteur: '.seg button', mode: 'agrandir', motif: 'segment de période ou de vue · 33 px' },
  { selecteur: '.steps button', mode: 'agrandir', motif: 'étape de l’assistant « Nouveau projet » (`nav.steps`) · 38 px' },
  { selecteur: '.bell', mode: 'agrandir', motif: 'cloche de l’en-tête · 40 × 40' },
  { selecteur: '.me', mode: 'agrandir', motif: 'avatar de l’en-tête (menu profil) · 38 × 38' },
  { selecteur: '.credit', mode: 'agrandir', motif: 'pastille de crédits de l’en-tête · 40 px' },
  { selecteur: '.sw2', mode: 'deborder', largeur: 44, hauteur: 26, rayon: 20, motif: 'interrupteur · piste de 44 × 26' },
  { selecteur: '.tg', mode: 'deborder', largeur: 46, hauteur: 28, rayon: 30, motif: 'interrupteur · piste de 46 × 28' },
  // Les champs et les contrôles-texte · les 19 cibles sous 24 px de la planche.
  { selecteur: 'select', mode: 'agrandir', motif: 'liste déroulante (tri, filtre, ton) · 38 à 40 px' },
  { selecteur: CHAMPS_TEXTE, mode: 'agrandir', motif: 'champ de saisie · 18 à 22 px posé dans une pilule (recherche, question à Jarvis), 36 à 40 sinon' },
  { selecteur: 'summary', mode: 'agrandir', style: { alignContent: 'center' }, motif: 'résumé dépliable (« Réglages avancés du produit ») · 16 à 18 px' },
  { selecteur: '.cfgm', mode: 'agrandir', motif: 'lien-bouton « Voir les 9 étapes » de la configuration · 14 px' },
  { selecteur: '.more', mode: 'agrandir', style: CENTRER, motif: 'lien « Tous les projets » / « Détail » d’un en-tête de section · 21 px' },
  { selecteur: '.dmore', mode: 'agrandir', motif: 'lien « Toutes les connexions » de la Bibliothèque · 20 px' },
  { selecteur: '.tnc', mode: 'deborder', largeur: 22, hauteur: 22, rayon: 6, motif: 'flèche « Replier » d’un dossier de l’arbre · 22 × 22, dessin gardé' },
  // Les onglets, listes et icônes propres à un écran · Studios, Fiche projet, Pubs du moment, Sauvegardes, Bibliothèque, Admin.
  { selecteur: '.pacts a', mode: 'agrandir', motif: 'geste « Itérer » d’une carte projet (Studios) · 30 × 30' },
  { selecteur: '.pacts button', mode: 'agrandir', motif: 'geste « Archiver » / « Restaurer » d’une carte projet (Studios) · 30 × 30' },
  { selecteur: '.pill', mode: 'agrandir', motif: 'pastille cliquable « Ouvrir la fiche », « Cibler Jarvis » (fiche projet) · 27 px' },
  { selecteur: '.jx', mode: 'zone', hauteur: 24, motif: 'geste « Renommer » d’une conversation (Jarvis) · rond de 24 × 24 posé en absolu sur la ligne, dessin gardé' },
  { selecteur: '.jact', mode: 'agrandir', motif: 'geste « Copier » sous une réponse de Jarvis (écran et tiroir) · 78 × 25' },
  // Relevé n° 2 (G9) · les cibles encore sous 44 px une fois les zones étendues comptées.
  { selecteur: '.itsteps button', mode: 'agrandir', motif: 'étape de « Nouvelle itération » (`ol.itsteps`) · 42 px' },
  { selecteur: '.bladd', mode: 'agrandir', motif: '« Ajouter une hypothèse » de la Boucle · 188 × 36 (34 sous le zoom de Résultats)' },
  { selecteur: '.dstar', mode: 'zone', hauteur: 28, motif: 'menu « … » d’une carte de fichier (Bibliothèque) · rond de 28 × 28 en coin de carte, 27 à l’écran, dessin gardé' },
  { selecteur: '.dtr .dstar', mode: 'zone', hauteur: 28, ligne: { rembourrage: 6, ecart: 4 }, motif: 'menu « … » d’une ligne de la liste (Bibliothèque) · 28 × 28 dans une ligne de 42 espacée de 4' },
  { selecteur: '.xtabs button', mode: 'agrandir', motif: 'onglets « Toutes les pubs / Tendance / Suivies » (Pubs du moment) · 26 px' },
  { selecteur: '.xfc', mode: 'agrandir', motif: 'tri et filtres (Pubs du moment) · 29 à 31 px' },
  { selecteur: '.xi', mode: 'agrandir', motif: 'icône « Sauvegarder » d’une carte (Pubs du moment) · 32 × 32' },
  { selecteur: '.play', mode: 'agrandir', motif: 'lecture d’une vidéo sauvegardée · 46 px, 41 sous le zoom de la Veille' },
  { selecteur: '.colls nav button', mode: 'agrandir', motif: 'collections (Sauvegardes) · 35 px' },
  { selecteur: '.btabs button', mode: 'agrandir', motif: 'espaces « Assets de la marque / Créations » (Bibliothèque) · 38 px' },
  { selecteur: '.dsec button', mode: 'agrandir', motif: 'sections « Mon drive / Récents / Corbeille » (Bibliothèque) · 35 px' },
  { selecteur: '.crumb button', mode: 'agrandir', motif: 'fil d’Ariane du drive (Bibliothèque) · 27 px' },
  { selecteur: '.tnb', mode: 'agrandir', motif: 'dossier de l’arbre (Bibliothèque) · 31 px' },
  { selecteur: '.facts button', mode: 'agrandir', motif: 'case de sélection d’un dossier (Bibliothèque) · 28 × 28' },
  { selecteur: '.dchk', mode: 'zone', hauteur: 26, motif: 'case de sélection d’un fichier, carte de la grille (Bibliothèque) · 26 × 26, bordure dessinée' },
  { selecteur: '.dtr .dchk', mode: 'zone', hauteur: 22, ligne: { rembourrage: 6, ecart: 4 }, motif: 'case d’un fichier ou d’un dossier, ligne de la liste (Bibliothèque) · 22 × 22 dans une colonne de 30, lignes de 42 espacées de 4 · pas de 43,7 px à l’écran' },
  // Parcours téléphone complet (main 95506420) · la pastille d'un tag du drive, 102 × 26 à 390 et 360 (27 px posés, 25,5 à
  // l'écran sous le zoom 0,95). Une bordure et un fond dessinés · `agrandir` l'épaissirait, `deborder` remplacerait sa
  // bordure. Les pastilles passent à la ligne (`.tgl{gap:6px;flex-wrap:wrap}`) · la marge porte le pas des rangées à la cible.
  { selecteur: '.tgchip', mode: 'zone', hauteur: 27, ligne: { rembourrage: 0, ecart: 6 }, motif: 'pastille d’un tag (« Inspiration », Bibliothèque) · 102 × 26, bordure et fond dessinés, rangées espacées de 6' },
  { selecteur: '.astrip-b', mode: 'agrandir', motif: 'retour à l’outil du bandeau Admin+ · 28 px' },
  { selecteur: '.amc', mode: 'agrandir', motif: 'case de la matrice des droits (Admin · Rôles & droits) · 76 × 30, 102 cases espacées de 4 px' },
  { selecteur: '.pal .res a', mode: 'agrandir', motif: 'entrée de la palette ⌘K (page, projet, action, thème) · 39 px' },
  { selecteur: '.search', mode: 'agrandir', motif: 'bouton « Rechercher » de l’en-tête, rond de 44 px au téléphone (`en-tete`) · 39,6 px à l’écran sous le zoom de la Veille' },
];

/** La largeur de bordure transparente qui porte une piste de `hauteur` px à la cible. */
export function debordTactile(hauteur: number, cible = CIBLE_TACTILE_PX): number {
  return Math.max(0, Math.ceil((cible - hauteur) / 2));
}

/**
 * Le style en ligne (propriétés React, camelCase) qu'une primitive reçoit au
 * téléphone, sous le zoom de la vue qui la contient (1 hors de la vue). Jamais de couleur visible ni de taille dessinée changée en mode
 * `deborder` · seule la zone qui reçoit le doigt grandit.
 */
export function styleCibleTactile(p: PrimitiveTactile, zoom = 1): Record<string, string> {
  const cible = cibleSousZoom(zoom);
  if (p.mode === 'zone') {
    // La case garde son dessin · seule une ligne trop serrée la reçoit, en marge (jamais en taille).
    const marge = p.ligne ? margeLigneTactile(p.hauteur ?? 0, p.ligne, cible) : 0;
    return marge > 0 ? { marginTop: `${marge}px`, marginBottom: `${marge}px` } : {};
  }
  if (p.mode === 'agrandir') {
    return { minHeight: `${cible}px`, minWidth: `${cible}px`, ...(p.style ?? {}) };
  }
  const b = debordTactile(p.hauteur ?? 0, cible);
  return {
    // Boîte de bordure (`border-box`) · dessin + deux bordures.
    width: `${(p.largeur ?? 0) + 2 * b}px`,
    height: `${(p.hauteur ?? 0) + 2 * b}px`,
    borderWidth: `${b}px`,
    borderStyle: 'solid',
    borderColor: 'transparent',
    backgroundClip: 'padding-box',
    margin: `-${b}px`,
    // Le rayon extérieur porte la bordure · la boîte intérieure garde le rayon de la maquette.
    borderRadius: `${(p.rayon ?? 0) + b}px`,
  };
}

/**
 * `zone` · la marge verticale de la case qui porte le PAS d'une ligne répétée
 * (hauteur de ligne + écart) à la cible · la ligne mesure au moins deux
 * rembourrages plus la boîte de marge de la case. Zéro si la ligne suffit.
 */
export function margeLigneTactile(hauteur: number, ligne: { rembourrage: number; ecart: number }, cible = CIBLE_TACTILE_PX): number {
  return Math.max(0, (cible - ligne.ecart - 2 * ligne.rembourrage - hauteur) / 2);
}

/**
 * `zone` · le style de l'enfant vide · une boîte transparente de la taille de
 * la cible, centrée sur la case quelle que soit sa taille dessinée. Aucune
 * couleur, aucun fond · rien ne se voit, seul le doigt la trouve.
 */
export function styleZoneTactile(zoom = 1): Record<string, string> {
  const cible = cibleSousZoom(zoom);
  return { position: 'absolute', left: '50%', top: '50%', width: `${cible}px`, height: `${cible}px`, marginLeft: `-${cible / 2}px`, marginTop: `-${cible / 2}px` };
}

/**
 * `zone` · l'enfant se pose par rapport à la case · une case déjà positionnée
 * (la carte de la grille la place en absolu) le reste ; une case statique (la
 * ligne de la liste) devient relative. Ses décalages repassent à `auto` · la
 * feuille en donne à la case de la grille (`.dchk{…top:12px;left:12px}`) qu'une
 * case statique ignore mais qu'une case relative appliquerait (mesuré au banc ·
 * 11,4 px de glissement à l'écran).
 */
export function styleHoteZone(positionCalculee: string): Record<string, string> {
  if (['absolute', 'fixed', 'relative', 'sticky'].includes(positionCalculee)) return {};
  return { position: 'relative', top: 'auto', right: 'auto', bottom: 'auto', left: 'auto' };
}
