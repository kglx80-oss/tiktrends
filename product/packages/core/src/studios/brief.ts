/**
 * Studios · le BRIEF canonique d'un projet (cahier 01 §2.1, §4.2, §4.3,
 * contrat `brief_build_output` de 03-CONTRATS).
 *
 * Pur · ni base, ni réseau, ni modèle.
 *
 * Le contenu `brief` d'une version de projet EST le `result` du contrat
 * `brief_build_output` : treize champs canoniques REQUIS, auxquels la V5 ajoute
 * des champs OPTIONNELS (persona, objectif typé, plateformes, angle, concept,
 * désir · voir `CLES_BRIEF_V5`), sans migration (le brief vit en `jsonb`) et en
 * pleine compatibilité ascendante. Ce module en donne :
 *
 *  · les TYPES (les autres lots les importent, aucun type concurrent) ;
 *  · la validation de FORME (le contrat, sans Ajv · utilisable côté client) ;
 *  · la validation RELATIONNELLE : chaque fait cite une source ou un produit
 *    du projet ; l'hypothèse citée existe et la variable testée lui correspond ;
 *    une observation n'affirme pas de narration sans transcription (FLOW-02) ;
 *    aucun champ importable ne reprend l'annonceur source (§4.2 point 5) ;
 *  · la COMPLÉTUDE : ce qui manque, sans bloquer la consultation (§4.1) ;
 *  · la COMPOSITION déterministe depuis sources, hypothèse et produit
 *    (aucun appel modèle : le brief se construit même sans IA) ;
 *  · l'EXPORT lisible (Markdown) et machine (JSON), pour produire ailleurs
 *    sans rien acheter (FLOW-10).
 *
 * ── L'hypothèse vit DANS le brief ────────────────────────────────────────────
 *
 * Le contrat ne porte que `hypothesisId` et `testedVariable`. Le reste du
 * protocole (énoncé, témoin, traitement, mesure, règle de décision, limites)
 * est rangé en FAITS de nature `hypothesis` dont l'identifiant dérive de celui
 * de l'hypothèse (`hyp_1`, `hyp_1.temoin`, …). Le brief reste ainsi conforme au
 * contrat ET autosuffisant : l'exporter suffit à reprendre le test ailleurs.
 */

import type { SourceReferenceStudio } from './sources/reference';
import { LIBELLES_DROIT_SOURCE, LIBELLES_STATUT_SOURCE, LIBELLES_TYPE_SOURCE } from './sources/reference';
import { LIBELLES_ELEMENT, LIBELLES_MODALITE, controlerNarrationObservee } from './sources/modalites';
import { structureImportable, fuitesConcurrent, type ChampImportable } from './sources/import';
import { idSourceProduit, type ReferenceProduitStudio } from './sources/produit';
import type { HypotheseTest } from './sources/hypotheses';
import { libelleVariable } from './variantes/test';
import { STYLE_ID_MAX, STYLE_VERSION_MAX } from './styles/forme';
import {
  violationsFormeReferenceAdsmap, violationPorteeReferenceAdsmap,
  type ReferenceAdsmap, type KindReferenceAdsmap, type PorteeAdsmap, type ResolveurReferencesAdsmap,
} from './references-adsmap';

/* ─────────────────────────────── Types ───────────────────────────────────── */

export type NatureFait = 'observed' | 'measured' | 'declared' | 'hypothesis';
export type ConfianceFait = 'low' | 'medium' | 'high';

export interface FaitBrief {
  id: string;
  claim: string;
  sourceIds: string[];
  kind: NatureFait;
  confidence: ConfianceFait;
}

export type RoleReference = 'product' | 'identity' | 'style' | 'composition' | 'logo' | 'integrate';
export type PorteeReference = 'product' | 'subject' | 'background' | 'global';

export interface ReferenceBrief {
  assetId: string;
  assetVersion: string;
  sha256: string;
  role: RoleReference;
  scope: PorteeReference;
  allowedChanges: string[];
  requiredComponents: string[];
}

/**
 * Objectif publicitaire TYPÉ (V5) · l'étape de notoriété visée. Facultatif : le
 * champ libre `objective` reste la source première, ceci le qualifie.
 */
export type ObjectifType = 'notoriete' | 'consideration' | 'conversion' | 'fidelisation';
export const OBJECTIFS_V5: readonly ObjectifType[] = ['notoriete', 'consideration', 'conversion', 'fidelisation'];

/** Plateformes de diffusion (V5) · sous-ensemble, jamais la grille de prix. */
export type PlateformeV5 = 'meta_feed' | 'meta_stories_reels' | 'tiktok';
export const PLATEFORMES_V5: readonly PlateformeV5[] = ['meta_feed', 'meta_stories_reels', 'tiktok'];

/** Libellés d'écran des champs V5 · marque blanche, « Adsmap », pas de tiret cadratin. */
export const LIBELLES_OBJECTIF_V5: Readonly<Record<ObjectifType, string>> = {
  notoriete: 'Notoriété',
  consideration: 'Considération',
  conversion: 'Conversion',
  fidelisation: 'Fidélisation',
};
export const LIBELLES_PLATEFORME_V5: Readonly<Record<PlateformeV5, string>> = {
  meta_feed: 'Meta · Feed',
  meta_stories_reels: 'Meta · Stories & Reels',
  tiktok: 'TikTok',
};

/**
 * Le `result` de `brief_build_output`.
 *
 * Treize champs canoniques, REQUIS, inchangés (`CLES_BRIEF`). Les champs V5
 * ci-dessous sont tous OPTIONNELS : un brief hérité qui ne les porte pas reste
 * valide (compatibilité ascendante). Ils vivent dans le `jsonb` du contenu de
 * version · aucune migration. Décision Kevin (14/10) : le persona est un vrai
 * champ relié aux personas Adsmap, mais il n'est NI obligatoire NI bloquant.
 */
export interface BriefCanonique {
  objective: string;
  audience: string;
  hypothesisId: string | null;
  testedVariable: string;
  facts: FaitBrief[];
  invariants: string[];
  variables: string[];
  references: ReferenceBrief[];
  composition: string;
  styleIntent: string;
  texts: string[];
  formats: string[];
  exclusions: string[];
  /* ── Champs V5 (optionnels, non bloquants) ───────────────────────────────── */
  /** Persona Adsmap choisi · référence de portée, libellé figé. Jamais requis. */
  personaRef?: ReferenceAdsmap;
  objectifType?: ObjectifType;
  plateformes?: PlateformeV5[];
  /** Angle en texte libre, écrit pour la marque cible. */
  angle?: string;
  angleRef?: ReferenceAdsmap;
  /** Concept en texte libre. */
  concept?: string;
  conceptRef?: ReferenceAdsmap;
  desirRef?: ReferenceAdsmap;
  /**
   * Lot L2 · le style du catalogue de l'agence CHOISI EXPLICITEMENT pour le
   * projet (carte de l'étape Direction) · identifiant et version seulement,
   * jamais le texte du style (secret, serveur seulement). Absent : le serveur
   * résout le style lui-même (`resoudreStyle` · reconnu dans l'intention de
   * style, sinon choix automatique s'il est activé). À ne pas confondre avec
   * `ContenuVersion.styleRef` (la recette de rendu du contenu de version).
   */
  styleRef?: RefStyleBrief;
}

/** Lot L2 · la référence d'un style du catalogue dans le brief · mêmes bornes que `StyleFige` (`styles/forme.ts`). */
export interface RefStyleBrief { id: string; version: string }

/** Les treize champs canoniques · REQUIS. L'identité du contrat historique. */
export const CLES_BRIEF = ['objective', 'audience', 'hypothesisId', 'testedVariable', 'facts', 'invariants', 'variables', 'references', 'composition', 'styleIntent', 'texts', 'formats', 'exclusions'] as const;

/** Les champs V5 · tous OPTIONNELS. */
export const CLES_BRIEF_V5 = ['personaRef', 'objectifType', 'plateformes', 'angle', 'angleRef', 'concept', 'conceptRef', 'desirRef', 'styleRef'] as const;

/** Toutes les clés PERMISES dans un brief (requises + optionnelles V5). */
export const CLES_BRIEF_TOUTES = [...CLES_BRIEF, ...CLES_BRIEF_V5] as const;

/** Les champs `*Ref` et le `kind` Adsmap qu'ils citent. */
const REFS_ADSMAP_BRIEF: ReadonlyArray<{ cle: 'personaRef' | 'desirRef' | 'angleRef' | 'conceptRef'; kind: KindReferenceAdsmap }> = [
  { cle: 'personaRef', kind: 'persona' },
  { cle: 'desirRef', kind: 'desir' },
  { cle: 'angleRef', kind: 'angle' },
  { cle: 'conceptRef', kind: 'concept' },
];

/** Une `*Ref` Adsmap réellement citée par le brief (présente), avec son `kind`. */
export interface RefAdsmapCitee {
  cle: 'personaRef' | 'desirRef' | 'angleRef' | 'conceptRef';
  kind: KindReferenceAdsmap;
  ref: ReferenceAdsmap;
}

/**
 * Les `*Ref` Adsmap RÉELLEMENT citées par le brief (celles qui sont présentes).
 * Pur · sert au caller serveur à savoir quelles lignes Adsmap précharger avant
 * de construire le résolveur de portée.
 */
export function refsAdsmapCitees(b: BriefCanonique): RefAdsmapCitee[] {
  const out: RefAdsmapCitee[] = [];
  for (const { cle, kind } of REFS_ADSMAP_BRIEF) {
    const ref = b[cle];
    // Une citation n'est prise que si c'est un OBJET (la forme `{id,label}` est
    // contrôlée par `validerFormeBrief` là où elle tourne) · on exclut `null` et
    // les primitives pour ne jamais déréférencer `ref.id` sur une valeur nulle
    // quand le contrôle de portée tourne SANS validation de forme préalable.
    if (ref !== undefined && ref !== null && typeof ref === 'object') out.push({ cle, kind, ref });
  }
  return out;
}

/**
 * PORTÉE des références Adsmap citées · chaque `*Ref` doit se résoudre ET tomber
 * dans la portée workspace+marque du projet, sinon refus INDISTINCT (absente ou
 * hors portée · même raison). Pur : le résolveur (lecture seule, cantonné à la
 * session) est INJECTÉ par le caller serveur. Tant qu'aucun caller ne fournit de
 * résolveur, les `*Ref` ne sont pas contrôlées (défaut historique · creerProjet
 * et éditeur validaient la seule FORME). Réutilisé par `validerRelationsBrief`.
 */
export function violationsReferencesAdsmapBrief(
  b: BriefCanonique, scope: PorteeAdsmap, resolveur: ResolveurReferencesAdsmap, chemin = '/brief',
): ViolationBrief[] {
  const v: ViolationBrief[] = [];
  for (const { cle, kind, ref } of refsAdsmapCitees(b)) {
    const vi = violationPorteeReferenceAdsmap(kind, ref, `${chemin}/${cle}`, scope, resolveur);
    if (vi) v.push(vi);
  }
  return v;
}

export interface ViolationBrief { chemin: string; raison: string }

/* ─────────────────────────────── Forme ───────────────────────────────────── */

const TEXTE_MAX = 12_000;
const LISTE_MAX = 100;
const ID_MAX = 160;
const NATURES: readonly NatureFait[] = ['observed', 'measured', 'declared', 'hypothesis'];
const CONFIANCES: readonly ConfianceFait[] = ['low', 'medium', 'high'];
const ROLES: readonly RoleReference[] = ['product', 'identity', 'style', 'composition', 'logo', 'integrate'];
const PORTEES: readonly PorteeReference[] = ['product', 'subject', 'background', 'global'];

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const estId = (x: unknown): x is string => typeof x === 'string' && x.length >= 1 && x.length <= ID_MAX;

function cles(v: ViolationBrief[], o: Record<string, unknown>, chemin: string, attendues: readonly string[]) {
  for (const k of Object.keys(o)) if (!attendues.includes(k)) v.push({ chemin: `${chemin}/${k}`, raison: 'champ inconnu' });
  for (const k of attendues) if (!(k in o)) v.push({ chemin: `${chemin}/${k}`, raison: 'champ requis' });
}
function texte(v: ViolationBrief[], x: unknown, chemin: string) {
  if (typeof x !== 'string' || x.length > TEXTE_MAX) v.push({ chemin, raison: `texte attendu (${TEXTE_MAX} caractères au plus)` });
}
function textes(v: ViolationBrief[], x: unknown, chemin: string) {
  if (!Array.isArray(x) || x.length > LISTE_MAX) { v.push({ chemin, raison: `liste de textes attendue (${LISTE_MAX} au plus)` }); return; }
  x.forEach((t, i) => texte(v, t, `${chemin}/${i}`));
}

/** Forme du contrat `brief_build_output.result` · une liste vide = conforme. */
export function validerFormeBrief(x: unknown, chemin = '/brief'): ViolationBrief[] {
  const v: ViolationBrief[] = [];
  if (!estObjet(x)) return [{ chemin, raison: 'brief attendu' }];
  // Clés : tout ce qui n'est ni canonique ni V5 est inconnu ; seuls les treize
  // champs canoniques sont REQUIS (les champs V5 restent optionnels).
  for (const k of Object.keys(x)) if (!CLES_BRIEF_TOUTES.includes(k as (typeof CLES_BRIEF_TOUTES)[number])) v.push({ chemin: `${chemin}/${k}`, raison: 'champ inconnu' });
  for (const k of CLES_BRIEF) if (!(k in x)) v.push({ chemin: `${chemin}/${k}`, raison: 'champ requis' });
  for (const k of ['objective', 'audience', 'testedVariable', 'composition', 'styleIntent'] as const) texte(v, x[k], `${chemin}/${k}`);
  if (x.hypothesisId !== null && typeof x.hypothesisId !== 'string') v.push({ chemin: `${chemin}/hypothesisId`, raison: 'identifiant ou null attendu' });
  for (const k of ['invariants', 'variables', 'texts', 'formats', 'exclusions'] as const) textes(v, x[k], `${chemin}/${k}`);
  if (!Array.isArray(x.facts) || x.facts.length > LISTE_MAX) v.push({ chemin: `${chemin}/facts`, raison: `liste de faits attendue (${LISTE_MAX} au plus)` });
  else x.facts.forEach((f, i) => {
    const c = `${chemin}/facts/${i}`;
    if (!estObjet(f)) { v.push({ chemin: c, raison: 'fait attendu' }); return; }
    cles(v, f, c, ['id', 'claim', 'sourceIds', 'kind', 'confidence']);
    if (!estId(f.id)) v.push({ chemin: `${c}/id`, raison: 'identifiant attendu' });
    texte(v, f.claim, `${c}/claim`);
    if (!Array.isArray(f.sourceIds) || f.sourceIds.length > LISTE_MAX || !f.sourceIds.every(estId)) v.push({ chemin: `${c}/sourceIds`, raison: 'liste d’identifiants attendue' });
    if (!NATURES.includes(f.kind as NatureFait)) v.push({ chemin: `${c}/kind`, raison: 'nature observed, measured, declared ou hypothesis' });
    if (!CONFIANCES.includes(f.confidence as ConfianceFait)) v.push({ chemin: `${c}/confidence`, raison: 'confiance low, medium ou high' });
  });
  if (!Array.isArray(x.references) || x.references.length > LISTE_MAX) v.push({ chemin: `${chemin}/references`, raison: `liste de références attendue (${LISTE_MAX} au plus)` });
  else x.references.forEach((r, i) => {
    const c = `${chemin}/references/${i}`;
    if (!estObjet(r)) { v.push({ chemin: c, raison: 'référence attendue' }); return; }
    cles(v, r, c, ['assetId', 'assetVersion', 'sha256', 'role', 'scope', 'allowedChanges', 'requiredComponents']);
    if (!estId(r.assetId)) v.push({ chemin: `${c}/assetId`, raison: 'identifiant de média attendu' });
    if (!estId(r.assetVersion)) v.push({ chemin: `${c}/assetVersion`, raison: 'version de média attendue' });
    if (typeof r.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(r.sha256)) v.push({ chemin: `${c}/sha256`, raison: 'empreinte SHA-256 attendue' });
    if (!ROLES.includes(r.role as RoleReference)) v.push({ chemin: `${c}/role`, raison: 'rôle de référence inconnu' });
    if (!PORTEES.includes(r.scope as PorteeReference)) v.push({ chemin: `${c}/scope`, raison: 'portée de référence inconnue' });
    textes(v, r.allowedChanges, `${c}/allowedChanges`);
    textes(v, r.requiredComponents, `${c}/requiredComponents`);
  });
  // ── Forme des champs V5 (seulement quand présents · ils restent optionnels) ──
  if (x.objectifType !== undefined && !OBJECTIFS_V5.includes(x.objectifType as ObjectifType)) {
    v.push({ chemin: `${chemin}/objectifType`, raison: 'objectif notoriete, consideration, conversion ou fidelisation' });
  }
  if (x.plateformes !== undefined) {
    if (!Array.isArray(x.plateformes) || x.plateformes.length > PLATEFORMES_V5.length) {
      v.push({ chemin: `${chemin}/plateformes`, raison: `liste de plateformes attendue (${PLATEFORMES_V5.length} au plus)` });
    } else {
      const vues = new Set<string>();
      x.plateformes.forEach((p, i) => {
        if (!PLATEFORMES_V5.includes(p as PlateformeV5)) v.push({ chemin: `${chemin}/plateformes/${i}`, raison: 'plateforme meta_feed, meta_stories_reels ou tiktok' });
        else if (vues.has(p as string)) v.push({ chemin: `${chemin}/plateformes/${i}`, raison: 'plateforme en double' });
        vues.add(p as string);
      });
    }
  }
  for (const k of ['angle', 'concept'] as const) if (x[k] !== undefined) texte(v, x[k], `${chemin}/${k}`);
  for (const { cle } of REFS_ADSMAP_BRIEF) if (x[cle] !== undefined) v.push(...violationsFormeReferenceAdsmap(x[cle], `${chemin}/${cle}`));
  if (x.styleRef !== undefined) v.push(...violationsRefStyleBrief(x.styleRef, `${chemin}/styleRef`));
  return v;
}

/**
 * Forme de `brief.styleRef` (lot L2) · `{ id, version }` exactement, bornés
 * comme un style figé (`STYLE_ID_MAX`, `STYLE_VERSION_MAX`). Que le style
 * existe, à cette version, et soit admis dans le mode, c'est le serveur qui le
 * dit à la compilation (`resoudreStyle`) · ce module ne lit pas le catalogue.
 */
export function violationsRefStyleBrief(x: unknown, chemin = '/brief/styleRef'): ViolationBrief[] {
  if (!estObjet(x)) return [{ chemin, raison: 'référence de style attendue ({ id, version })' }];
  const v: ViolationBrief[] = [];
  cles(v, x, chemin, ['id', 'version']);
  if (typeof x.id !== 'string' || !/^[a-z0-9_]+$/.test(x.id) || x.id.length > STYLE_ID_MAX) v.push({ chemin: `${chemin}/id`, raison: 'clé de style attendue' });
  if (typeof x.version !== 'string' || x.version.length < 1 || x.version.length > STYLE_VERSION_MAX) v.push({ chemin: `${chemin}/version`, raison: `version de 1 à ${STYLE_VERSION_MAX} caractères attendue` });
  return v;
}

export function estBriefCanonique(x: unknown): x is BriefCanonique {
  return validerFormeBrief(x).length === 0;
}

/* ─────────────────────────── Hypothèse ↔ faits ───────────────────────────── */

const SUFFIXES_PROTOCOLE = { temoin: 'Témoin', traitement: 'Traitement', mesure: 'Mesure', decision: 'Règle de décision' } as const;
type SuffixeProtocole = keyof typeof SUFFIXES_PROTOCOLE;
const LIMITE = 'limite';

/** Les faits qui portent l'hypothèse et son protocole. */
export function faitsHypothese(h: HypotheseTest): FaitBrief[] {
  const out: FaitBrief[] = [{ id: h.id, claim: h.statement, sourceIds: [...h.sourceIds], kind: 'hypothesis', confidence: 'low' }];
  const valeurs: Record<SuffixeProtocole, string> = { temoin: h.control, traitement: h.treatment, mesure: h.metric, decision: h.decisionRule };
  for (const s of Object.keys(SUFFIXES_PROTOCOLE) as SuffixeProtocole[]) {
    if (valeurs[s].trim()) out.push({ id: `${h.id}.${s}`, claim: `${SUFFIXES_PROTOCOLE[s]} : ${valeurs[s].trim()}`, sourceIds: [...h.sourceIds], kind: 'hypothesis', confidence: 'low' });
  }
  h.limitations.filter((l) => l.trim()).slice(0, 20).forEach((l, i) => {
    out.push({ id: `${h.id}.${LIMITE}.${i + 1}`, claim: `Limite : ${l.trim()}`, sourceIds: [...h.sourceIds], kind: 'hypothesis', confidence: 'low' });
  });
  return out;
}

/** Reconstruit l'hypothèse depuis le brief · `null` sans hypothèse citée. */
export function hypotheseDuBrief(b: BriefCanonique): HypotheseTest | null {
  if (!b.hypothesisId) return null;
  const id = b.hypothesisId;
  const fait = b.facts.find((f) => f.id === id && f.kind === 'hypothesis');
  if (!fait) return null;
  const valeur = (s: SuffixeProtocole) => {
    const f = b.facts.find((x) => x.id === `${id}.${s}`);
    const prefixe = `${SUFFIXES_PROTOCOLE[s]} : `;
    return f ? (f.claim.startsWith(prefixe) ? f.claim.slice(prefixe.length) : f.claim) : '';
  };
  const limites = b.facts.filter((f) => f.id.startsWith(`${id}.${LIMITE}.`)).map((f) => f.claim.replace(/^Limite : /, ''));
  return {
    id,
    statement: fait.claim,
    sourceIds: [...fait.sourceIds],
    variable: b.testedVariable,
    control: valeur('temoin'),
    treatment: valeur('traitement'),
    invariants: [],
    metric: valeur('mesure'),
    decisionRule: valeur('decision'),
    limitations: limites,
  };
}

/* ───────────────────────────── Composition ───────────────────────────────── */

export interface EntreeCompositionBrief {
  sources: readonly SourceReferenceStudio[];
  hypothese: HypotheseTest | null;
  produit: ReferenceProduitStudio | null;
  audience: string;
  objectif?: string;
}

const borne = (x: string, max = TEXTE_MAX) => x.slice(0, max);

/**
 * Le brief, composé SANS modèle · observations des sources, faits produit,
 * hypothèse et protocole, structure importée, exclusions. Ce qui n'est pas
 * connu reste vide (la complétude le dit), rien n'est inventé.
 */
export function composerBrief(e: EntreeCompositionBrief): BriefCanonique {
  const structure = structureImportable(e.sources);
  const facts: FaitBrief[] = [];
  for (const s of e.sources) {
    for (const o of s.observations) facts.push({ id: o.id, claim: borne(o.claim), sourceIds: [...o.sourceIds], kind: o.kind, confidence: o.confidence });
  }
  if (e.produit) {
    const src = idSourceProduit(e.produit.productId);
    for (const f of e.produit.faits) facts.push({ id: `produit.${f.cle}`, claim: borne(`${f.libelle} : ${f.valeur}`), sourceIds: [src], kind: 'declared', confidence: 'high' });
  }
  if (e.hypothese) facts.push(...faitsHypothese(e.hypothese));
  const h = e.hypothese;
  // Un invariant qui nomme l'annonceur source est en réalité une EXCLUSION ·
  // il y est rangé, jamais laissé dans les champs écrits pour la marque cible.
  const invariants = [...new Set([...(h?.invariants ?? []), ...structure.contraintes])];
  const fuyants = new Set(fuitesConcurrent(invariants.map((t, i) => ({ chemin: String(i), texte: t })), e.sources).map((f) => Number(f.chemin)));
  const objectif = (e.objectif ?? '').trim() || (h?.statement ? `Vérifier : ${h.statement}` : '');
  return {
    objective: borne(objectif),
    audience: borne(e.audience.trim()),
    hypothesisId: h ? h.id : null,
    testedVariable: h ? borne(h.variable) : '',
    facts: facts.slice(0, LISTE_MAX),
    invariants: invariants.filter((_, i) => !fuyants.has(i)).slice(0, LISTE_MAX),
    variables: h && h.variable ? [borne(h.variable)] : [],
    references: [],
    composition: borne(structure.composition),
    styleIntent: '',
    texts: [],
    formats: structure.formats.slice(0, LISTE_MAX),
    exclusions: [...structure.exclusions, ...invariants.filter((_, i) => fuyants.has(i))].slice(0, LISTE_MAX),
  };
}

/* ─────────────────────────── Relations ───────────────────────────────────── */

export interface ContexteRelationsBrief {
  sources: readonly SourceReferenceStudio[];
  /** Le produit de la version (`productRef.productId`), ou `null`. */
  productId: string | null;
  /**
   * Portée du projet (V5) · requise pour valider les références Adsmap citées.
   * Absente (avec le résolveur), les `*Ref` ne sont pas contrôlés en portée ·
   * un brief hérité sans `*Ref` reste donc valide sans ce contexte.
   */
  scopeAdsmap?: PorteeAdsmap;
  /** Résolveur Adsmap en lecture seule, injecté. */
  resolveurAdsmap?: ResolveurReferencesAdsmap;
}

/** Les champs que l'on écrit POUR la marque cible · ceux qu'une fuite contaminerait. */
export function champsImportables(b: BriefCanonique): ChampImportable[] {
  return [
    { chemin: '/brief/objective', texte: b.objective },
    { chemin: '/brief/audience', texte: b.audience },
    { chemin: '/brief/testedVariable', texte: b.testedVariable },
    { chemin: '/brief/composition', texte: b.composition },
    { chemin: '/brief/styleIntent', texte: b.styleIntent },
    ...b.variables.map((t, i) => ({ chemin: `/brief/variables/${i}`, texte: t })),
    ...b.invariants.map((t, i) => ({ chemin: `/brief/invariants/${i}`, texte: t })),
    ...b.texts.map((t, i) => ({ chemin: `/brief/texts/${i}`, texte: t })),
    ...b.formats.map((t, i) => ({ chemin: `/brief/formats/${i}`, texte: t })),
    // Champs V5 en texte libre écrits pour la marque cible · soumis au contrôle
    // de fuite concurrent au même titre que les autres.
    ...(typeof b.angle === 'string' ? [{ chemin: '/brief/angle', texte: b.angle }] : []),
    ...(typeof b.concept === 'string' ? [{ chemin: '/brief/concept', texte: b.concept }] : []),
  ];
}

/**
 * Validation RELATIONNELLE · suppose la forme valide (`validerFormeBrief`).
 */
export function validerRelationsBrief(b: BriefCanonique, c: ContexteRelationsBrief): ViolationBrief[] {
  const v: ViolationBrief[] = [];
  const sources = new Set(c.sources.map((s) => s.sourceId));
  const permises = new Set([...sources, ...(c.productId ? [idSourceProduit(c.productId)] : [])]);
  const ids = new Set<string>();
  b.facts.forEach((f, i) => {
    if (ids.has(f.id)) v.push({ chemin: `/brief/facts/${i}/id`, raison: 'identifiant de fait en double' });
    ids.add(f.id);
    f.sourceIds.forEach((s, j) => {
      if (!permises.has(s)) v.push({ chemin: `/brief/facts/${i}/sourceIds/${j}`, raison: s.startsWith('produit:') ? 'fait d’un produit qui n’est pas celui du projet' : 'source absente du projet' });
    });
    if (f.kind !== 'hypothesis' && f.kind !== 'declared' && f.sourceIds.length === 0) v.push({ chemin: `/brief/facts/${i}/sourceIds`, raison: 'une observation ou une mesure cite sa source' });
  });
  if (b.hypothesisId !== null) {
    if (!b.facts.some((f) => f.id === b.hypothesisId && f.kind === 'hypothesis')) v.push({ chemin: '/brief/hypothesisId', raison: 'hypothèse citée absente des faits' });
    if (!b.testedVariable.trim()) v.push({ chemin: '/brief/testedVariable', raison: 'une hypothèse exige sa variable testée' });
  }
  if (b.testedVariable.trim() && !b.variables.includes(b.testedVariable)) v.push({ chemin: '/brief/variables', raison: 'la variable testée doit figurer parmi les variables' });
  if (b.testedVariable.trim() && b.hypothesisId === null) v.push({ chemin: '/brief/hypothesisId', raison: 'une variable testée sans hypothèse' });
  const refs = new Set<string>();
  b.references.forEach((r, i) => {
    if (refs.has(r.assetId)) v.push({ chemin: `/brief/references/${i}/assetId`, raison: 'référence en double' });
    refs.add(r.assetId);
  });
  v.push(...controlerNarrationObservee(b.facts.map((f, i) => ({ chemin: `/brief/facts/${i}/claim`, claim: f.claim, kind: f.kind, sourceIds: f.sourceIds })), c.sources));
  v.push(...fuitesConcurrent(champsImportables(b), c.sources));
  // Références Adsmap V5 · chaque `*Ref` citée doit exister ET tomber dans la
  // portée de marque du projet (lecture seule). Sans portée+résolveur, on ne
  // contrôle pas (un brief hérité sans `*Ref` reste valide).
  if (c.scopeAdsmap && c.resolveurAdsmap) {
    v.push(...violationsReferencesAdsmapBrief(b, c.scopeAdsmap, c.resolveurAdsmap));
  }
  return v;
}

/* ───────────────────────────── Complétude ────────────────────────────────── */

export type CleManque =
  | 'sources' | 'source_inaccessible' | 'hypothese' | 'variable' | 'objectif' | 'audience'
  | 'produit' | 'photo_produit' | 'faits_produit' | 'reference_visuelle' | 'formats';

export interface ManqueProjet { cle: CleManque; libelle: string; bloquant: boolean }

export type EtapeProjet = 'brief_a_completer' | 'brief_pret' | 'production';

export const LIBELLES_ETAPE: Readonly<Record<EtapeProjet, string>> = {
  brief_a_completer: 'Brief à compléter',
  brief_pret: 'Brief prêt',
  production: 'En production',
};

export interface EntreeCompletude {
  brief: BriefCanonique | null;
  produit: ReferenceProduitStudio | null;
  sources: ReadonlyArray<Pick<SourceReferenceStudio, 'statut'>>;
  /** Le projet porte-t-il déjà des plans, un document ou une timeline ? */
  aDuContenuDeProduction?: boolean;
}

/**
 * Ce qui manque, sans bloquer la consultation · `bloquant` = empêche de dire
 * « brief prêt », pas d'ouvrir le projet.
 */
export function completudeProjet(e: EntreeCompletude): { manques: ManqueProjet[]; etape: EtapeProjet; libelleEtape: string } {
  const m: ManqueProjet[] = [];
  const b = e.brief;
  if (e.sources.length === 0) m.push({ cle: 'sources', libelle: 'Aucune source liée', bloquant: false });
  const inaccessibles = e.sources.filter((s) => s.statut !== 'active').length;
  if (inaccessibles) m.push({ cle: 'source_inaccessible', libelle: `${inaccessibles} source${inaccessibles > 1 ? 's' : ''} n’${inaccessibles > 1 ? 'sont' : 'est'} plus accessible${inaccessibles > 1 ? 's' : ''} · observations conservées`, bloquant: false });
  if (!b || !b.hypothesisId) m.push({ cle: 'hypothese', libelle: 'Hypothèse à choisir ou rédiger', bloquant: true });
  if (!b || !b.testedVariable.trim()) m.push({ cle: 'variable', libelle: 'Variable testée à préciser', bloquant: true });
  if (!b || !b.objective.trim()) m.push({ cle: 'objectif', libelle: 'Objectif à préciser', bloquant: true });
  if (!e.produit) m.push({ cle: 'produit', libelle: 'Produit de la marque à choisir', bloquant: true });
  else {
    if (!e.produit.photoDisponible) m.push({ cle: 'photo_produit', libelle: 'Photo produit manquante', bloquant: false });
    const autres = e.produit.manques.filter((x) => x.cle !== 'photo');
    if (autres.length) m.push({ cle: 'faits_produit', libelle: `Faits produit manquants : ${autres.map((x) => x.libelle.toLowerCase()).join(', ')}`, bloquant: false });
  }
  if (!b || !b.audience.trim()) m.push({ cle: 'audience', libelle: 'Audience à préciser', bloquant: false });
  if (!b || b.references.length === 0) m.push({ cle: 'reference_visuelle', libelle: 'Aucune référence visuelle épinglée', bloquant: false });
  if (!b || b.formats.length === 0) m.push({ cle: 'formats', libelle: 'Format de sortie à choisir', bloquant: false });
  const etape: EtapeProjet = e.aDuContenuDeProduction ? 'production' : m.some((x) => x.bloquant) ? 'brief_a_completer' : 'brief_pret';
  return { manques: m, etape, libelleEtape: LIBELLES_ETAPE[etape] };
}

/* ─────────────────────────────── Export ──────────────────────────────────── */

export const LIBELLES_TYPE_PROJET: Readonly<Record<string, string>> = {
  ads: 'Pub statique',
  image: 'Image',
  video: 'Vidéo',
  text: 'Textes',
  campaign: 'Campagne',
};

export const LIBELLES_NATURE_FAIT: Readonly<Record<NatureFait, string>> = {
  observed: 'Observé',
  measured: 'Mesuré',
  declared: 'Déclaré',
  hypothesis: 'Hypothèse',
};

/** JJ/MM/AAAA en UTC · déterministe, sans fuseau du serveur. */
export function dateCourteUtc(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

export interface MetaExportBrief {
  titre: string;
  marque: string;
  type: string;
  versionN: number;
  versionId: string;
  exporteLe: string;
  sources: readonly SourceReferenceStudio[];
  produit: ReferenceProduitStudio | null;
}

export type FormatExportBrief = 'markdown' | 'json';

export interface ExportBrief { nomFichier: string; typeMime: string; contenu: string }

function nomFichier(titre: string, n: number, ext: string): string {
  const base = titre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'projet';
  return `brief-${base}-v${n}.${ext}`;
}

const puce = (t: string) => `- ${t}`;
const section = (titre: string, lignes: string[]) => (lignes.length ? [`## ${titre}`, '', ...lignes, ''] : [`## ${titre}`, '', '_Non renseigné._', '']);

export function exporterBrief(b: BriefCanonique, meta: MetaExportBrief, format: FormatExportBrief): ExportBrief {
  if (format === 'json') {
    const contenu = JSON.stringify({
      schema: 'tiktrends.studio.brief/1',
      projet: { titre: meta.titre, marque: meta.marque, type: meta.type, version: meta.versionN, versionId: meta.versionId, exporteLe: meta.exporteLe },
      brief: b,
      produit: meta.produit,
      sources: meta.sources.map((s) => ({
        sourceId: s.sourceId, type: s.type, cle: s.cle, annonceur: s.annonceur, plateforme: s.plateforme, droit: s.droit,
        observeLe: s.observeLe, statut: s.statut, revoqueeLe: s.revoqueeLe, empreinte: s.empreinte,
        extraitAutorise: s.extraitAutorise, modalites: s.modalites, absents: s.absents,
      })),
    }, null, 2);
    return { nomFichier: nomFichier(meta.titre, meta.versionN, 'json'), typeMime: 'application/json', contenu };
  }

  const h = hypotheseDuBrief(b);
  const faitsPar = (k: NatureFait) => b.facts.filter((f) => f.kind === k && !(h && (f.id === h.id || f.id.startsWith(`${h.id}.`))))
    .map((f) => puce(`${f.claim}${f.sourceIds.length ? ` (source : ${f.sourceIds.join(', ')})` : ''}`));
  const lignes: string[] = [
    `# ${meta.titre}`,
    '',
    `Marque : ${meta.marque} · Type : ${LIBELLES_TYPE_PROJET[meta.type] ?? meta.type} · Version ${meta.versionN} · Exporté le ${dateCourteUtc(meta.exporteLe)}`,
    '',
    'Ce brief ne déclenche aucune génération et ne coûte rien · il se produit avec l’outil de ton choix.',
    '',
    ...section('Objectif', b.objective ? [b.objective] : []),
    ...section('Audience', b.audience ? [b.audience] : []),
    ...section('Hypothèse', h ? [
      h.statement,
      '',
      puce(`Variable testée : ${b.testedVariable ? libelleVariable(b.testedVariable) : 'à préciser'}`),
      ...(h.control ? [puce(`Témoin : ${h.control}`)] : []),
      ...(h.treatment ? [puce(`Traitement : ${h.treatment}`)] : []),
      ...(h.metric ? [puce(`Mesure : ${h.metric}`)] : []),
      ...(h.decisionRule ? [puce(`Règle de décision : ${h.decisionRule}`)] : []),
      ...h.limitations.map((l) => puce(`Limite : ${l}`)),
    ] : []),
    ...section('Invariants', b.invariants.map(puce)),
    ...section('Produit', meta.produit ? [
      `**${meta.produit.nom}**`,
      ...meta.produit.faits.map((f) => puce(`${f.libelle} : ${f.valeur}`)),
      ...meta.produit.manques.map((f) => puce(`${f.libelle} : manquant`)),
    ] : []),
    ...section('Faits observés', faitsPar('observed')),
    ...section('Mesures publiques', faitsPar('measured')),
    ...section('Faits déclarés', faitsPar('declared')),
    ...section('Composition', b.composition ? [b.composition] : []),
    ...section('Intention de style', b.styleIntent ? [b.styleIntent] : []),
    ...section('Textes', b.texts.map(puce)),
    ...section('Formats', b.formats.map(puce)),
    ...section('Exclusions', b.exclusions.map(puce)),
    ...section('Sources', meta.sources.flatMap((s) => [
      puce(`${LIBELLES_TYPE_SOURCE[s.type]} · ${s.type === 'creation' ? 'ta marque' : s.annonceur || 'annonceur inconnu'} · ${s.plateforme} · observée le ${dateCourteUtc(s.observeLe)} · droit : ${LIBELLES_DROIT_SOURCE[s.droit] ?? LIBELLES_DROIT_SOURCE.observation_publique} · ${LIBELLES_STATUT_SOURCE[s.statut]}${s.revoqueeLe ? ` le ${dateCourteUtc(s.revoqueeLe)}` : ''} · empreinte ${s.empreinte.slice(0, 12)}`),
      `  - Ressources disponibles : ${s.modalites.length ? s.modalites.map((x) => LIBELLES_MODALITE[x]).join(', ') : 'aucune'}`,
      ...s.absents.map((a) => `  - ${LIBELLES_ELEMENT[a.element]} non observable : ${a.raison}`),
    ])),
  ];
  return { nomFichier: nomFichier(meta.titre, meta.versionN, 'md'), typeMime: 'text/markdown', contenu: lignes.join('\n') };
}
