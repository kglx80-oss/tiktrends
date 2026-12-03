/**
 * Deux façons de fabriquer une publicité, et ce que chacune garantit.
 *
 * ── Ce qu'on faisait, et son plafond ─────────────────────────────────────────
 *
 * On demandait une SCÈNE au modèle d'images, puis on posait la typographie
 * par-dessus en CSS. Le produit était donc fidèle — c'est sa photo qui sert de
 * référence — et le texte toujours net, puisque c'est nous qui l'écrivons.
 *
 * Le plafond est le compositeur. Il traduit un sous-ensemble de CSS en SVG : ni
 * masque, ni fusion, ni grain, ni détourage. On obtient une mise en page propre,
 * jamais une publicité qui a l'air fabriquée par une agence.
 *
 * ── Ce qu'on ajoute ──────────────────────────────────────────────────────────
 *
 * Le modèle produit la publicité ENTIÈRE, typographie comprise, à partir de la
 * photo du produit et de la copie écrite par Jarvis. C'est ce que fait
 * l'outil auquel on nous compare, et un essai côte à côte l'a montré meilleur
 * sur les trois points qui comptent : étiquette intacte, français juste, mise
 * en page publiable.
 *
 * ── Pourquoi les deux restent ────────────────────────────────────────────────
 *
 * Un modèle d'images écrit du texte *le plus souvent* juste. Pas toujours. La
 * composition, elle, ne peut pas se tromper sur une accroche : elle la recopie.
 *
 * Supprimer la composition échangerait donc une garantie contre une moyenne. On
 * garde les deux, et **chaque mode dit ce qu'il garantit** · c'est la seule
 * façon de choisir en connaissance de cause plutôt que par habitude.
 *
 * Pur : ni base, ni réseau, ni modèle.
 */

import { directionPrompt, type AdDirection } from './ad-directions-publiques';

export const PRODUCTION_MODES = ['composee', 'entiere'] as const;
export type ProductionMode = typeof PRODUCTION_MODES[number];

export const PRODUCTION_LABEL: Record<ProductionMode, string> = {
  composee: 'Composée',
  entiere: 'Générée entièrement',
};

/** Ce que le mode fait, en une phrase. */
export const PRODUCTION_RESUME: Record<ProductionMode, string> = {
  composee: 'Le modèle produit la scène, on pose les textes par-dessus.',
  entiere: 'Le modèle produit la publicité complète, typographie comprise.',
};

/**
 * Ce que le mode APPORTE · décrit par son mécanisme, sans promesse absolue
 * (CDC v8 · N07). En composée, on écrit le texte et on compose la vraie photo ·
 * c'est factuel. En entière, le modèle génère tout · la photo GUIDE le rendu,
 * elle ne le garantit pas · c'est la relecture qui contrôle le résultat.
 */
export function garanties(mode: ProductionMode): string[] {
  // Sous « Garanti », seulement des traitements DÉTERMINISTES · pas la qualité
  // PROBABILISTE d'un rendu. « Le rendu est celui d'une agence » promettait une
  // qualité qu'aucune mécanique ne garantit · retiré de cette liste (CDC v8 ·
  // F10 · distinguer garantie d'un traitement et qualité d'un rendu).
  return mode === 'composee'
    ? ['Tes textes sont posés tels quels', 'La mise en page est prévisible', 'Ta photo produit est composée telle quelle']
    : ['Ta photo produit guide le rendu', 'Chaque pub est relue · mots et packaging vérifiés'];
}

/** Ce que le mode NE garantit PAS · dit d'avance, pas découvert après. */
export function reserves(mode: ProductionMode): string[] {
  return mode === 'composee'
    ? ['Le rendu reste sobre · le compositeur ne sait ni détourer, ni fusionner, ni texturer']
    : [
        'Le texte est écrit par le modèle · il se trompe parfois d’accent ou de lettre',
        'La mise en page varie d’une génération à l’autre',
      ];
}

/**
 * La composition pose-t-elle une couche de texte par-dessus ?
 *
 * C'est la seule question que la maquette a besoin de poser. Une publicité
 * entière porte déjà ses mots : lui superposer les nôtres les écrirait deux
 * fois, l'une sur l'autre.
 */
export function poseUneCouche(mode: ProductionMode | null | undefined): boolean {
  return mode !== 'entiere';
}

/**
 * Le texte est-il DANS l'image par construction ?
 *
 * Sert au contrôle des ratés de fabrication. « Du texte est cuit dans l'image »
 * est un défaut quand on comptait écrire par-dessus, et c'est exactement ce
 * qu'on a demandé dans l'autre mode · signaler l'un pour l'autre transformerait
 * la réussite en alerte, et l'écran perdrait sa crédibilité d'un coup.
 */
export function texteAttenduDansImage(mode: ProductionMode | null | undefined): boolean {
  return mode === 'entiere';
}

/**
 * La mise en page a-t-elle encore un sens ?
 *
 * En mode entier, c'est le modèle qui la décide · imposer une coquille, la faire
 * tourner ou l'essayer n'aurait aucun effet sur le rendu. Un réglage sans effet
 * est pire qu'un réglage absent : on croit avoir dirigé.
 */
export function coquilleUtile(mode: ProductionMode | null | undefined): boolean {
  return poseUneCouche(mode);
}

export function estMode(v: unknown): v is ProductionMode {
  return typeof v === 'string' && (PRODUCTION_MODES as readonly string[]).includes(v);
}

/* -------------------------------------------------------------------------- */
/*  La consigne de publicité entière                                           */
/* -------------------------------------------------------------------------- */

/** La copie à faire écrire par le modèle, dans l'image. */
export interface CopiePub {
  kicker?: string;
  headline: string;
  subhead?: string;
  benefits?: string[];
  cta?: string;
  badge?: string;
  brandName?: string;
}

/** Une ligne de consigne, ou rien · les vides ne se demandent pas. */
function ligne(role: string, texte?: string): string | null {
  const t = (texte ?? '').trim();
  return t ? `- ${role}: ${t}` : null;
}

/**
 * Ce qu'on demande au modèle pour une publicité complète.
 *
 * ── Trois exigences, dans cet ordre ──────────────────────────────────────────
 *
 * 1. **Le produit ne bouge pas.** C'est le seul point éliminatoire : une
 *    publicité qui déforme l'étiquette est inutilisable, quelle que soit sa
 *    beauté. La consigne nomme donc ce qu'il y a SUR l'étiquette plutôt que de
 *    dire « garde le produit », qu'un modèle interprète comme « garde l'idée ».
 * 2. **Les mots sont donnés, pas suggérés.** On liste les chaînes exactes. Un
 *    modèle à qui on décrit une accroche en invente une autre, et la copie
 *    écrite par Jarvis — celle qui porte l'angle, l'offre et la mémoire — serait
 *    remplacée par une phrase quelconque.
 * 3. **Le français est rappelé explicitement**, accents compris. C'est la faute
 *    la plus fréquente et la plus visible.
 *
 * ── Ce qu'on ne fait pas ─────────────────────────────────────────────────────
 *
 * On ne décrit pas une mise en page précise. Le modèle en compose une meilleure
 * que celle qu'on lui dicterait · c'est même la raison d'être de ce mode. On
 * fixe la hiérarchie, pas les coordonnées.
 */
/**
 * La charte couleur de la marque, tournée en consigne de direction artistique.
 *
 * Les couleurs extraites du site (`schema.brands.colors`) n'atteignaient jamais
 * le modèle d'image · elles ne servaient qu'à teinter un bouton en overlay. La
 * scène, elle, était décidée par un catalogue générique · d'où « ça ne colle pas
 * à la DA du site ». On les réinjecte comme une consigne DOUCE : teinter la
 * composition et les fonds, jamais recolorer un vrai produit (son packaging
 * garde ses couleurs, l'exigence produit est ailleurs dans le prompt).
 *
 * `''` quand il n'y a pas de couleur · le prompt reste léger. Au plus cinq
 * couleurs · au-delà, ce n'est plus une charte, c'est du bruit.
 */
export function palettePourPrompt(colors?: string[] | null): string {
  const propres = (colors ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 5);
  if (!propres.length) return '';
  return `Brand colour palette · echo these tones in the composition, backgrounds, lighting and text colours so the ad matches the brand's identity: ${propres.join(', ')}. Do not recolour any real product · keep its own packaging colours.`;
}

export function promptPubEntiere(o: {
  copie: CopiePub;
  /** Le brief de scène écrit par Jarvis. */
  sceneBrief: string;
  /** Une photo du produit est fournie en référence. */
  avecProduit: boolean;
  /** La charte couleur de la marque · consigne douce de direction artistique. */
  palette?: string[] | null;
  /** La DA visuelle dérivée du site (déjà tournée en contrainte de prompt) ·
      style maison appliqué à chaque créa, superposé à la direction. */
  daVisuelle?: string | null;
  /** L'ancrage produit (déjà tourné en consigne) · interdit qu'un accessoire
      ou une surface sorte du monde du produit. */
  ancrage?: string | null;
  /** Direction artistique · scène, lumière, typographie, disposition, finition. */
  direction?: AdDirection | null;
  /** Prompt maison · remplace la direction quand il est choisi. */
  universPrompt?: string;
  /**
   * Studios (L3) · la direction FIGÉE au devis, déjà écrite (en-tête et bloc
   * du catalogue des styles) · posée telle quelle à la place de la direction.
   * Absente partout ailleurs : le prompt reste celui d'avant.
   */
  directionFigee?: string;
  /**
   * Renforts ciblés sur les défauts que CETTE marque a mesurément (accents
   * perdus, texte illisible). Vides le plus souvent · une marque neuve ne durcit
   * rien. Décidés sur la seule mesure, jamais d'instinct.
   */
  durcissements?: string[];
  /**
   * Tendances de mise en page GAGNANTES de la catégorie, distillées de la veille
   * (`briefLayout`). Une consigne de direction artistique, pas une règle · le
   * modèle garde la main. Vides tant que la catégorie n'a pas été décrite.
   */
  tendancesMarche?: string[];
  /**
   * Format de la publicité · `4:5` par défaut (l'ancienne chaîne). Studios
   * passe le ratio réellement servi au fournisseur (`ratioFal`) : demander une
   * 4:5 dans un corps 9:16 fait composer la typographie hors cadre.
   */
  format?: string;
  /**
   * Longueur maximale du brief de scène · 600 par défaut (le brief court de
   * Jarvis). Studios y met la consigne COMPILÉE, bornée par son contrat : la
   * couper à 600 caractères perdrait la scène validée.
   */
  sceneMax?: number;
  /** Un logo de la marque est fourni parmi les images de référence. */
  logo?: boolean;
  /**
   * Nombre de VUES du même produit fournies (Studios peut en envoyer jusqu'à
   * trois) · au-delà d'une, la consigne dit que ce sont des vues d'un seul
   * exemplaire, pour qu'aucun modèle ne dessine trois produits.
   */
  vuesProduit?: number;
}): string {
  const c = o.copie;
  const textes = [
    ligne('eyebrow, small uppercase', c.kicker),
    ligne('HEADLINE, large and dominant', c.headline),
    ligne('supporting line', c.subhead),
    ...(c.benefits ?? []).slice(0, 3).map((b, i) => ligne(`bullet ${i + 1}, with a small check mark`, b)),
    ligne('call-to-action button', c.cta),
    ligne('offer badge', c.badge),
    ligne('brand wordmark, small', c.brandName),
  ].filter(Boolean).join('\n');

  const produit = o.avecProduit && (o.vuesProduit ?? 1) > 1
    ? `The first ${o.vuesProduit} provided images are views of the SAME single product · one physical item seen from different angles, never several items. Reproduce it strictly identically: same packaging shape, same cap, same label artwork, same label text and its typography, same badges and logos, same colours, same real-world proportions. Do not redraw, restyle, translate or paraphrase anything printed on the packaging. The label must stay as sharp and legible as in the references.`
    : o.avecProduit
    ? 'The provided image is the EXACT product. Reproduce it strictly identically: same packaging shape, same cap, same label artwork, same label text and its typography, same badges and logos, same colours, same real-world proportions. Do not redraw, restyle, translate or paraphrase anything printed on the packaging. The label must stay as sharp and legible as in the reference.'
    : 'No product photo is provided · invent nothing branded, and keep the composition centred on the scene.';

  // La direction est écrite fragment par fragment, chacun nommé · fondus en un
  // paragraphe ils se diluent, et le modèle traite la typographie comme une
  // ambiance au lieu d'une instruction.
  const uni = o.directionFigee
    ? o.directionFigee
    : o.direction
    ? `Art direction:\n${directionPrompt(o.direction)}`
    : o.universPrompt ? `Art direction: ${o.universPrompt}` : '';

  // La charte du site · une orientation de couleur, placée avec la direction
  // artistique, jamais sur le produit réel.
  const palette = palettePourPrompt(o.palette);
  // Le style maison du site · contrainte de DA, superposée à la direction.
  const daSite = (o.daVisuelle ?? '').trim();
  // L'ancrage produit · placé JUSTE APRÈS la direction · il post-qualifie ses
  // cases ouvertes (« un accessoire », « des objets ») pour qu'elles se
  // remplissent sur-sujet, sans figer le décor.
  const ancrage = (o.ancrage ?? '').trim();

  // Les renforts vivent JUSTE APRÈS la règle de copie et AVANT les textes · un
  // renfort noyé en fin de prompt se lit comme une note, placé sur l'exigence
  // qu'il durcit il se lit comme une consigne. Chacun est nommé « CRITICAL » ·
  // ils ne sont là que parce que la mesure a montré ce défaut installé ici.
  const renforts = (o.durcissements ?? []).map((d) => `CRITICAL · ${d}`).join('\n');

  // Les tendances de marché vivent avec la direction artistique · c'est une
  // orientation de mise en page, pas une exigence. Placées après la scène et la
  // direction, avant la consigne de rendu.
  const marche = (o.tendancesMarche ?? []).join('\n');

  return [
    `Produce a COMPLETE, ready-to-publish ${o.format ?? '4:5'} social media advertisement · not a bare photograph.`,
    produit,
    o.logo ? 'The brand logo is provided among the reference images · place it small and reproduce it exactly as provided, without redrawing, restyling or recolouring it.' : '',
    `Scene: ${o.sceneBrief.slice(0, o.sceneMax ?? 600)}`,
    uni,
    ancrage,
    daSite,
    palette,
    marche,
    'Render the advertising typography DIRECTLY INSIDE the image, integrated into the design.',
    'The copy below is FINAL · reproduce each string exactly, character for character, in FRENCH with all accents and apostrophes. Do not translate, rewrite, shorten or invent any wording.',
    renforts,
    textes,
    'Typographic hierarchy: the headline dominates the frame, the rest supports it. Clean modern performance-marketing art direction, high contrast, generous margins, crisp legible type at every size.',
    'Do NOT add any text that is not listed above.',
  ].filter(Boolean).join('\n\n');
}
