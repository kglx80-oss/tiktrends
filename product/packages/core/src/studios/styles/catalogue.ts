/**
 * Studios · le CATALOGUE UNIQUE des styles créatifs (lot L1 du plan « styles
 * appelés dans les Studios »).
 *
 * Pur · ni base, ni réseau, ni modèle.
 *
 * ── Le défaut ────────────────────────────────────────────────────────────────
 *
 * Trois sources décrivaient un « style » sans se parler :
 *  · les 14 directions artistiques (`AD_DIRECTIONS`, `ad-directions.ts`) ·
 *    scène, lumière, typographie, disposition, finition ;
 *  · les 8 recettes du pack de prompts (`styleRecipes`, `02-PROMPTS.json`) ·
 *    matière, lumière, composition ;
 *  · `choisirDirection` (`image/idee-angle.ts`), qui reconnaît les unes et les
 *    autres dans l'intention de style, mais ne rend qu'un résumé (lumière et
 *    finition) qu'un modèle de langue paraphrase ensuite.
 *
 * Aucun objet ne disait « ce style, à cette version, envoie exactement ce
 * texte ». On ne pouvait donc ni le figer au devis, ni le tracer, ni affirmer
 * que le prompt final le contient.
 *
 * ── Ce que ce module pose ────────────────────────────────────────────────────
 *
 *  · `StyleCreatif` · un identifiant STABLE (les clés historiques sont
 *    conservées · les recettes produites et les essais d'ambiance s'y
 *    rattachent), une version, un libellé, des fragments nommés et les modes
 *    de fabrication où le style a le droit de partir ;
 *  · `empreinteStyle` · déterministe, change dès qu'un fragment change ;
 *  · `blocStyle(style, mode)` · le texte EXACT que le prompt final reçoit.
 *    En pub entière, les cinq fragments (c'est le modèle qui écrit la
 *    typographie, il doit savoir laquelle). En calques et en image clé vidéo,
 *    scène, lumière et finition seulement · le texte est posé ensuite (ou au
 *    montage), une consigne de typographie ferait écrire le modèle dans les
 *    pixels.
 *
 * Les recettes du pack n'ont ni typographie ni disposition, et leur invariant
 * dit « Texte sur calques séparés » : elles ne partent qu'en calques et en
 * image clé. Leur copie ici est gardée égale au pack embarqué par un test du
 * serveur (`apps/web/test/styles-catalogue-pack.test.ts`). NB : la matière
 * (`material`, le cœur de ces recettes) devient la ligne `Finish:` · elle est
 * sous-pondérée dans le bloc, à revoir avec le gabarit (sans changer ici le
 * texte des prompts).
 *
 * Le texte d'un style est une consigne INTERNE, à garder côté serveur (même
 * règle que `VIDE_PROMPTS_SPATIAL`). Ce module n'est donc PAS atteint depuis
 * le baril `@tiktrends/core` (voir `styles/index.ts`) · ce qui protège
 * AUJOURD'HUI le texte des 8 RECETTES seulement. Les fragments des 14
 * directions restent publics : ils viennent d'`AD_DIRECTIONS`
 * (`ad-directions.ts`), exporté par le baril depuis avant ce lot · fuite
 * antérieure, traitée par une PR dédiée (fragments hors baril, mêmes gardes).
 */

import { AD_DIRECTIONS } from '../../ad-directions';
import { empreinteContenu } from '../version';

export const MODES_STYLE = ['entiere', 'calques', 'image_cle'] as const;
/** `entiere` · le modèle dessine la pub, texte compris ; `calques` · le texte est posé par des calques ; `image_cle` · image clé d'un plan vidéo. */
export type ModeStyle = (typeof MODES_STYLE)[number];

/** Les fragments nommés d'un style · typographie et disposition absentes quand le style ne part jamais en entière. */
export interface FragmentsStyle {
  scene: string;
  lumiere: string;
  finition: string;
  typo?: string;
  disposition?: string;
}

export interface StyleCreatif {
  /** Clé STABLE · celle des directions et des recettes historiques, jamais renommée. */
  id: string;
  version: string;
  libelle: string;
  origine: 'direction' | 'recette';
  fragments: FragmentsStyle;
  /** Les modes où ce style a le droit de partir. */
  modes: readonly ModeStyle[];
}

/**
 * Version de chaque direction artistique · elles n'en portaient pas, la
 * première est posée ici. Toute retouche d'un texte d'`AD_DIRECTIONS` doit
 * monter la version de SA direction : la table des empreintes consignées
 * (`test/styles-catalogue.test.ts`) refuse un texte changé à version égale.
 */
export const VERSIONS_DIRECTIONS: Readonly<Record<string, string>> = {
  studio: '1.0.0',
  lifestyle: '1.0.0',
  editorial: '1.0.0',
  nature: '1.0.0',
  bold: '1.0.0',
  cinematic: '1.0.0',
  flatlay: '1.0.0',
  energy: '1.0.0',
  preuve: '1.0.0',
  temoignage: '1.0.0',
  comparatif: '1.0.0',
  promo: '1.0.0',
  main: '1.0.0',
  affiche: '1.0.0',
};

/**
 * Le gabarit du bloc (libellés, ordre, séparateur) · versionné, et couvert par
 * l'empreinte (qui porte les blocs rendus) : retoucher le gabarit change
 * l'empreinte de tous les styles.
 */
export const FORMAT_BLOC_STYLE = 'bloc_style/1' as const;

const MODES_DIRECTION: readonly ModeStyle[] = ['entiere', 'calques', 'image_cle'];
const MODES_RECETTE: readonly ModeStyle[] = ['calques', 'image_cle'];

/**
 * Les 8 recettes du pack (`docs/studios-v2/02-PROMPTS.json`, `styleRecipes`) ·
 * id, version, titre et les trois descriptions, recopiés tels quels.
 */
export interface RecetteStylePack {
  id: string; version: string; title: string; material: string; lighting: string; composition: string;
  scope: string; invariants: readonly string[]; forbiddenTransfers: readonly string[];
}
const INVARIANTS_PACK = ['Produit original et composants conservés', 'Logo non réinterprété', 'Texte sur calques séparés'] as const;
const INTERDITS_PACK = ['personnage de référence', 'produit concurrent', 'marque tierce', 'allégation non sourcée'] as const;
const PACK = { scope: 'background', invariants: INVARIANTS_PACK, forbiddenTransfers: INTERDITS_PACK } as const;

export const RECETTES_STYLE_PACK: readonly RecetteStylePack[] = [
  { id: 'photo_clean', version: '1.0.0', title: 'Photographie produit épurée', material: 'Photographie réaliste', lighting: 'lumière studio diffuse', composition: 'fond sobre, ombre de contact douce', ...PACK },
  { id: 'clay_playful', version: '1.0.0', title: 'Décor modelé ludique', material: 'pâte modelée mate, volumes légèrement irréguliers', lighting: 'lumière douce et ombres courtes', composition: 'décor simple aux formes arrondies', ...PACK },
  { id: 'paper_layers', version: '1.0.0', title: 'Papier découpé', material: 'papier mat, superpositions et bords découpés', lighting: 'ombres légères entre couches', composition: 'plans graphiques séparés, peu de textures', ...PACK },
  { id: 'three_d_soft', version: '1.0.0', title: 'Animation 3D douce', material: 'volumes 3D stylisés et matériaux lisibles', lighting: 'éclairage doux avec profondeur', composition: 'silhouettes claires et arrière-plan non chargé', ...PACK },
  { id: 'editorial_flat', version: '1.0.0', title: 'Illustration éditoriale', material: 'aplats et traits réguliers', lighting: 'contrastes maîtrisés', composition: 'composition hiérarchisée et espace négatif', ...PACK },
  { id: 'retro_cartoon', version: '1.0.0', title: 'Dessin animé rétro', material: 'traits affirmés et couleurs limitées', lighting: 'ombres simplifiées', composition: 'formes expressives sans reprendre personnage connu', ...PACK },
  { id: 'ugc_natural', version: '1.0.0', title: 'Mise en scène naturelle', material: 'photographie quotidienne crédible', lighting: 'lumière ambiante plausible', composition: 'cadrage simple, pas de faux témoignage', ...PACK },
  { id: 'technical_demo', version: '1.0.0', title: 'Démonstration produit', material: 'réalisme lisible et repères graphiques', lighting: 'éclairage révélant détails réels', composition: 'un usage validé, composants visibles', ...PACK },
];

/** Le catalogue · les 14 directions (clés conservées), puis les 8 recettes du pack. */
export const CATALOGUE_STYLES: readonly StyleCreatif[] = [
  ...AD_DIRECTIONS.map((d): StyleCreatif => ({
    id: d.key, version: VERSIONS_DIRECTIONS[d.key]!, libelle: d.label, origine: 'direction',
    fragments: { scene: d.scene, lumiere: d.lumiere, finition: d.finition, typo: d.typo, disposition: d.disposition },
    modes: MODES_DIRECTION,
  })),
  ...RECETTES_STYLE_PACK.map((r): StyleCreatif => ({
    id: r.id, version: r.version, libelle: r.title, origine: 'recette',
    fragments: { scene: r.composition, lumiere: r.lighting, finition: r.material },
    modes: MODES_RECETTE,
  })),
];

const PAR_ID = new Map(CATALOGUE_STYLES.map((s) => [s.id, s] as const));

export function styleParId(id: string | null | undefined): StyleCreatif | null {
  return typeof id === 'string' ? PAR_ID.get(id) ?? null : null;
}

/**
 * Empreinte DÉTERMINISTE de ce qu'un style envoie · id, version, modes,
 * fragments, et le TEXTE RÉELLEMENT ENVOYÉ dans chaque mode admis (`blocStyle`,
 * gabarit `FORMAT_BLOC_STYLE` compris). Retoucher un fragment, le gabarit
 * (libellés, ordre, séparateur) ou les modes change l'empreinte · le worker ne
 * peut pas valider un prompt différent du devis sous la même empreinte. Le
 * libellé n'entre pas dans le prompt, il n'y entre pas.
 */
export function empreinteStyle(s: StyleCreatif): string {
  return empreinteContenu(formeEmpreinteStyle(s));
}

/**
 * La forme EXACTE que `empreinteStyle` hache · exposée pour qu'un test vérifie
 * ce qu'elle couvre (le bloc réellement envoyé dans chaque mode admis) sans
 * dépendre de la table des empreintes consignées.
 */
export function formeEmpreinteStyle(s: StyleCreatif) {
  const f = s.fragments;
  return {
    format: FORMAT_BLOC_STYLE, id: s.id, version: s.version, modes: [...s.modes],
    fragments: { scene: f.scene, lumiere: f.lumiere, finition: f.finition, typo: f.typo ?? null, disposition: f.disposition ?? null },
    blocs: s.modes.map((m) => [m, blocStyle(s, m)] as const),
  };
}

export function styleAdmis(s: StyleCreatif, mode: ModeStyle): boolean {
  return s.modes.includes(mode);
}

/**
 * Le texte EXACT du style dans le prompt final · `null` quand le style n'est
 * pas admis dans ce mode (ou qu'il lui manque un fragment requis).
 *
 * Fragments NOMMÉS, un par ligne (même forme que `directionPrompt`) · fondus en
 * un paragraphe ils se diluent.
 */
export function blocStyle(s: StyleCreatif, mode: ModeStyle): string | null {
  if (!styleAdmis(s, mode)) return null;
  const f = s.fragments;
  if (mode === 'entiere') {
    if (!f.typo || !f.disposition) return null;
    return [`Scene: ${f.scene}`, `Lighting: ${f.lumiere}`, `Typography: ${f.typo}`, `Layout: ${f.disposition}`, `Finish: ${f.finition}`].join('\n');
  }
  return [`Scene: ${f.scene}`, `Lighting: ${f.lumiere}`, `Finish: ${f.finition}`].join('\n');
}

/**
 * Ce qui rend un catalogue invalide · vide quand il est sain. Les gardes du
 * catalogue (test) l'appellent sur `CATALOGUE_STYLES`.
 */
export function violationsCatalogueStyles(cat: readonly StyleCreatif[]): string[] {
  const v: string[] = [];
  const vus = new Set<string>();
  for (const s of cat) {
    if (vus.has(s.id)) v.push(`style « ${s.id} » : clé en double`);
    vus.add(s.id);
    if (!s.id.trim() || !s.version.trim() || !s.libelle.trim()) v.push(`style « ${s.id} » : identifiant, version ou libellé vide`);
    for (const [nom, val] of Object.entries(s.fragments)) {
      if (val !== undefined && (typeof val !== 'string' || !val.trim())) v.push(`style « ${s.id} » : fragment ${nom} vide`);
    }
    if (!s.modes.length) v.push(`style « ${s.id} » : aucun mode admis`);
    for (const m of s.modes) if (blocStyle(s, m) === null) v.push(`style « ${s.id} » : admis en ${m} sans les fragments que ce mode exige`);
  }
  return v;
}
