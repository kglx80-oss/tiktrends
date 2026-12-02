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
 * serveur (`apps/web/test/styles-catalogue-pack.test.ts`).
 *
 * Le texte d'un style est une consigne INTERNE · il reste côté serveur, jamais
 * montré au client (même règle que `VIDE_PROMPTS_SPATIAL`).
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

/** Version des directions artistiques · elles n'en portaient pas, la première est posée ici. */
export const VERSION_DIRECTIONS = '1.0.0';

const MODES_DIRECTION: readonly ModeStyle[] = ['entiere', 'calques', 'image_cle'];
const MODES_RECETTE: readonly ModeStyle[] = ['calques', 'image_cle'];

/**
 * Les 8 recettes du pack (`docs/studios-v2/02-PROMPTS.json`, `styleRecipes`) ·
 * id, version, titre et les trois descriptions, recopiés tels quels.
 */
export const RECETTES_STYLE_PACK: ReadonlyArray<{ id: string; version: string; title: string; material: string; lighting: string; composition: string }> = [
  { id: 'photo_clean', version: '1.0.0', title: 'Photographie produit épurée', material: 'Photographie réaliste', lighting: 'lumière studio diffuse', composition: 'fond sobre, ombre de contact douce' },
  { id: 'clay_playful', version: '1.0.0', title: 'Décor modelé ludique', material: 'pâte modelée mate, volumes légèrement irréguliers', lighting: 'lumière douce et ombres courtes', composition: 'décor simple aux formes arrondies' },
  { id: 'paper_layers', version: '1.0.0', title: 'Papier découpé', material: 'papier mat, superpositions et bords découpés', lighting: 'ombres légères entre couches', composition: 'plans graphiques séparés, peu de textures' },
  { id: 'three_d_soft', version: '1.0.0', title: 'Animation 3D douce', material: 'volumes 3D stylisés et matériaux lisibles', lighting: 'éclairage doux avec profondeur', composition: 'silhouettes claires et arrière-plan non chargé' },
  { id: 'editorial_flat', version: '1.0.0', title: 'Illustration éditoriale', material: 'aplats et traits réguliers', lighting: 'contrastes maîtrisés', composition: 'composition hiérarchisée et espace négatif' },
  { id: 'retro_cartoon', version: '1.0.0', title: 'Dessin animé rétro', material: 'traits affirmés et couleurs limitées', lighting: 'ombres simplifiées', composition: 'formes expressives sans reprendre personnage connu' },
  { id: 'ugc_natural', version: '1.0.0', title: 'Mise en scène naturelle', material: 'photographie quotidienne crédible', lighting: 'lumière ambiante plausible', composition: 'cadrage simple, pas de faux témoignage' },
  { id: 'technical_demo', version: '1.0.0', title: 'Démonstration produit', material: 'réalisme lisible et repères graphiques', lighting: 'éclairage révélant détails réels', composition: 'un usage validé, composants visibles' },
];

/** Le catalogue · les 14 directions (clés conservées), puis les 8 recettes du pack. */
export const CATALOGUE_STYLES: readonly StyleCreatif[] = [
  ...AD_DIRECTIONS.map((d): StyleCreatif => ({
    id: d.key, version: VERSION_DIRECTIONS, libelle: d.label, origine: 'direction',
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

/** Empreinte DÉTERMINISTE de ce qu'un style envoie · id, version, fragments, modes (le libellé n'entre pas dans le prompt). */
export function empreinteStyle(s: StyleCreatif): string {
  const f = s.fragments;
  return empreinteContenu({
    id: s.id, version: s.version, modes: [...s.modes],
    fragments: { scene: f.scene, lumiere: f.lumiere, finition: f.finition, typo: f.typo ?? null, disposition: f.disposition ?? null },
  });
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
