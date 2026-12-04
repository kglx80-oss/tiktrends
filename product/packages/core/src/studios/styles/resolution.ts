/**
 * Studios · RÉSOUDRE le style d'un projet (lot L2) · quel style du catalogue
 * de l'agence se fige à la compilation, et pourquoi.
 *
 * Pur · ni base, ni réseau, ni modèle. SANS LE CATALOGUE : ce module est
 * exporté par le baril `@tiktrends/core` (l'étape Direction s'en sert dans le
 * navigateur), il ne lit donc aucun texte de style. Il reçoit la liste
 * PUBLIQUE des styles (identifiant, version, libellé, modes admis), que le
 * serveur seul construit depuis le catalogue (`stylesPublics`,
 * `studios/styles/publics.ts`, hors du baril).
 *
 * ── Décisions du propriétaire (02/12) appliquées ici ─────────────────────────
 *
 *  · les styles sont ceux de l'agence, Jarvis les PROPOSE selon l'angle ·
 *    `styleProposePourAngle` ;
 *  · sans choix explicite, le système fait un CHOIX AUTOMATIQUE · troisième
 *    source de `resoudreStyle`, derrière l'interrupteur `style_automatique`
 *    (coupé par défaut, voir plus bas) ;
 *  · le texte du style reste secret, son NOM peut être montré · seuls
 *    identifiant, version, libellé et modes passent ici ;
 *  · le style est figé au niveau du PROJET · la référence vit dans le brief
 *    (`brief.styleRef`), la résolution ne dépend que du brief et du mode.
 *
 * ── L'ordre de priorité ──────────────────────────────────────────────────────
 *
 *  1. EXPLICITE · `brief.styleRef` (la carte cliquée à l'étape Direction). Il
 *     doit exister au catalogue, à la MÊME version, et être admis dans le
 *     mode. Sinon REFUS nommé (`statut: 'refuse'`) · jamais de repli
 *     silencieux sur un autre style, jamais de style inadmis figé (une recette,
 *     sans typographie, ne part pas en pub entière). Le serveur refuse AVANT
 *     tout appel payant.
 *  2. RECONNU · le style que la règle existante a nommé dans l'intention de
 *     style (`choisirDirection`) · comportement de `main` inchangé : figé s'il
 *     est admis dans le mode ; sinon AUCUN style, et c'est dit dans `note`
 *     (on ne lui substitue pas un choix automatique qui contredirait le texte
 *     écrit par le client).
 *  3. AUTOMATIQUE · seulement si l'interrupteur est allumé · le style proposé
 *     pour l'angle (`styleProposePourAngle`), choix `automatique`.
 *  4. AUCUN · la sortie est celle de `main`, au caractère près (gardé contre
 *     une capture prise sur main, `apps/web/test/styles-l2-sans-style-db.test.ts`).
 *
 * ── Le choix automatique est un DÉFAUT ÉDITORIAL, pas une mesure ─────────────
 *
 * Aucune donnée mesurée ne dit aujourd'hui quel style réussit le mieux pour
 * quel angle · les taux qualité par style relèvent du lot L5 (relectures
 * Studios, verdict seulement si n ≥ 8 et si l'intervalle de Wilson exclut le
 * taux général). La table `STYLE_PAR_FAMILLE_ANGLE` est donc un choix
 * ÉDITORIAL, lisible et déterministe, À REMPLACER PAR LA MESURE dès que L5 en
 * donne une · aucun seuil n'y est posé. C'est pour cela qu'elle ne s'applique
 * pas d'elle-même : allumée, elle change le prompt (donc l'image) de tous les
 * projets sans style · l'interrupteur `style_automatique` reste coupé tant que
 * le propriétaire ne l'a pas validé. Éteint, elle ne sert qu'à METTRE EN AVANT
 * une carte (« Proposé pour cet angle »), que le client choisit ou non.
 *
 * La famille d'angle vient de `classifyAngle` (`angles.ts`, règle existante,
 * mots-clés français, déterministe) appliquée à l'angle du brief (texte libre,
 * sinon libellé de la référence Adsmap). Sans angle reconnu (`other`), le
 * défaut est `STYLE_AUTOMATIQUE_DEFAUT` (le packshot studio, le plus neutre).
 */

import type { ModeStyle } from './catalogue';
import type { ChoixStyle } from './forme';
import type { RefStyleBrief } from '../brief';
import { classifyAngle, type AngleKey } from '../../angles';

/** Ce que le navigateur peut savoir d'un style · jamais son texte. */
export interface StylePublic {
  id: string;
  version: string;
  libelle: string;
  /** Les modes de fabrication où le style a le droit de partir. */
  modes: readonly ModeStyle[];
}

/** Libellés d'écran des modes · « · », jamais de tiret cadratin. */
export const LIBELLES_MODE_STYLE: Readonly<Record<ModeStyle, string>> = {
  entiere: 'pub entière (texte écrit par le modèle)',
  calques: 'texte posé en calques',
  image_cle: 'image clé vidéo',
};

/**
 * DÉFAUT ÉDITORIAL (voir l'en-tête) · la famille d'angle vers le style
 * proposé. Toutes les cibles sont des directions artistiques, admises dans
 * les trois modes · l'admissibilité est tout de même vérifiée à la
 * résolution (une cible inadmise retombe sur le défaut, puis sur aucun).
 */
export const STYLE_PAR_FAMILLE_ANGLE: Readonly<Record<AngleKey, string>> = {
  testimonial: 'temoignage', // un visage, une citation · le témoignage
  social_proof: 'preuve', // le chiffre (avis, clients) en grand
  objection: 'comparatif', // deux moitiés, un verdict
  offer: 'promo', // l'offre assumée
  gift: 'flatlay', // le cadeau posé, vu du dessus
  product_feature: 'main', // le produit en main · échelle et geste
  educational: 'affiche', // le texte est le sujet
  problem: 'lifestyle', // la scène réelle où le problème se vit
  lifestyle: 'lifestyle', // le moment capté
  other: 'studio', // rien de reconnu · le packshot neutre
};

/** Le style proposé quand l'angle ne dit rien (ou que sa cible n'est pas admise). */
export const STYLE_AUTOMATIQUE_DEFAUT = 'studio';

/** Ce que la résolution lit du brief · un brief d'avant L2 (sans `styleRef`) se lit tel quel. */
export interface BriefPourStyle {
  styleRef?: RefStyleBrief | null;
  angle?: string;
  angleRef?: { label?: string } | null;
}

/** La famille de l'angle du brief · texte libre d'abord, sinon libellé de la référence Adsmap. */
export function familleAngleDuBrief(b: BriefPourStyle): AngleKey {
  const t = typeof b.angle === 'string' && b.angle.trim() ? b.angle : typeof b.angleRef?.label === 'string' ? b.angleRef.label : '';
  return classifyAngle(t);
}

const admis = (s: StylePublic, modes: readonly ModeStyle[]) => modes.length > 0 && modes.every((m) => s.modes.includes(m));
const parId = (catalogue: readonly StylePublic[], id: string | null | undefined) => (typeof id === 'string' ? catalogue.find((s) => s.id === id) ?? null : null);

/**
 * Le style PROPOSÉ pour l'angle du brief, admis dans TOUS les modes donnés ·
 * l'étape Direction passe les deux modes image (le mode n'est choisi qu'au
 * devis), la compilation passe son mode. Déterministe : ne dépend que de
 * l'angle, des modes et des identifiants du catalogue (jamais de son ordre).
 * `null` si ni la cible ni le défaut ne sont admis.
 */
export function styleProposePourAngle(b: BriefPourStyle, modes: readonly ModeStyle[], catalogue: readonly StylePublic[]): StylePublic | null {
  for (const id of [STYLE_PAR_FAMILLE_ANGLE[familleAngleDuBrief(b)], STYLE_AUTOMATIQUE_DEFAUT]) {
    const s = parId(catalogue, id);
    if (s && admis(s, modes)) return s;
  }
  return null;
}

export interface ContexteResolutionStyle {
  /** Le mode de fabrication de la compilation. */
  mode: ModeStyle;
  /** La liste publique du catalogue (`stylesPublics`, serveur). */
  catalogue: readonly StylePublic[];
  /** La clé que `choisirDirection` a reconnue dans l'intention de style · `null` sinon. */
  reconnu: string | null;
  /** L'interrupteur `style_automatique` · coupé par défaut. */
  automatique: boolean;
}

export type ResolutionStyle =
  | { statut: 'retenu'; style: StylePublic; choix: ChoixStyle }
  | { statut: 'aucun'; note: string | null }
  | { statut: 'refuse'; styleId: string; motif: string };

/**
 * Les sorties GRATUITES d'un style explicite qui ne peut plus partir · une
 * proposition manuelle sur `brief.styleRef` (`changementStyleCatalogue`),
 * offerte sur la page du projet (`ParcoursImage`) et nommée dans le refus.
 */
export const SORTIE_STYLE_REPRENDRE = 'Reprendre la version actuelle';
export const SORTIE_STYLE_LAISSER = 'Laisser choisir';
const GRATUIT = 'gratuitement, sur la page du projet';

/** Le motif d'un style explicite inadmis dans un mode · le même au serveur et à l'écran. */
export function motifStyleInadmis(s: Pick<StylePublic, 'libelle' | 'modes'>, mode: ModeStyle): string {
  return `Le style « ${s.libelle} » ne part pas en ${LIBELLES_MODE_STYLE[mode]} · il n’est admis qu’en ${s.modes.map((m) => LIBELLES_MODE_STYLE[m]).join(' ou ')}. Passe le texte en calques, ou « ${SORTIE_STYLE_LAISSER} », ${GRATUIT}.`;
}

/**
 * Le verdict d'un style EXPLICITE (`brief.styleRef`), sans mode (existe-t-il, à
 * la même version ?) ou pour un mode (y est-il admis ?). Un refus porte son
 * motif, qui nomme la sortie gratuite, et le style actuel du catalogue quand
 * seule la version a changé (« Reprendre la version actuelle »).
 */
export type VerdictRefStyle =
  | { ok: true; style: StylePublic }
  | { ok: false; styleId: string; motif: string; actuel: StylePublic | null };

export function verdictRefStyle(ref: unknown, catalogue: readonly StylePublic[], mode: ModeStyle | null): VerdictRefStyle {
  const r = (typeof ref === 'object' && ref !== null ? ref : {}) as { id?: unknown; version?: unknown };
  const id = typeof r.id === 'string' ? r.id : '';
  const s = parId(catalogue, id);
  if (!s) return { ok: false, styleId: id, actuel: null, motif: `Le style choisi n’est plus au catalogue de l’agence · « ${SORTIE_STYLE_LAISSER} » le retire, ${GRATUIT}.` };
  if (s.version !== r.version) return { ok: false, styleId: s.id, actuel: s, motif: `Le style « ${s.libelle} » a changé depuis ton choix (version ${String(r.version)} → ${s.version}) · « ${SORTIE_STYLE_REPRENDRE} » ou « ${SORTIE_STYLE_LAISSER} », ${GRATUIT}.` };
  if (mode !== null && !admis(s, [mode])) return { ok: false, styleId: s.id, actuel: null, motif: motifStyleInadmis(s, mode) };
  return { ok: true, style: s };
}

/**
 * Le style à figer pour une compilation · voir l'ordre de priorité en tête du
 * module. Un `styleRef` présent mais mal formé (ni objet, ni identifiant) est
 * un refus, pas un oubli. NB : l'écriture d'une version ne contrôle PAS la
 * forme du brief (défaut préexistant, à traiter à part) · un brief dont la
 * forme est fausse est lu « illisible » et la compilation le refuse avant tout
 * appel ; cette règle ne voit donc d'ordinaire que des références bien formées.
 */
export function resoudreStyle(brief: BriefPourStyle, c: ContexteResolutionStyle): ResolutionStyle {
  const mode = LIBELLES_MODE_STYLE[c.mode];
  const ref = brief.styleRef;
  if (ref !== undefined && ref !== null) {
    const v = verdictRefStyle(ref, c.catalogue, c.mode);
    return v.ok ? { statut: 'retenu', style: v.style, choix: 'explicite' } : { statut: 'refuse', styleId: v.styleId, motif: v.motif };
  }
  const r = parId(c.catalogue, c.reconnu);
  if (r) {
    if (admis(r, [c.mode])) return { statut: 'retenu', style: r, choix: 'reconnu' };
    return { statut: 'aucun', note: `le style « ${r.libelle} » nommé dans l’intention de style ne part pas en ${mode} · aucun style figé` };
  }
  if (c.automatique) {
    const p = styleProposePourAngle(brief, [c.mode], c.catalogue);
    if (p) return { statut: 'retenu', style: p, choix: 'automatique' };
  }
  return { statut: 'aucun', note: null };
}
