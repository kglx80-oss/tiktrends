/**
 * Studios · la FORME d'un style figé (lot L3) · ce qu'un instantané de job et
 * une consigne persistée en portent, la section exacte qu'il ajoute au prompt,
 * et la relecture défensive de cette forme.
 *
 * Pur, et SANS LE CATALOGUE : ce module est exporté par le baril
 * `@tiktrends/core` (que Next transpile pour le navigateur), il ne doit donc
 * importer aucun texte de style. Tout ce qui lit le catalogue (figer,
 * recalculer, choisir) vit dans `fige.ts`, serveur seulement, et est INJECTÉ
 * dans les règles du noyau par `CatalogueStyles` (voir `requeteFalImage`,
 * `parametresDepuisConsigne`, `verdictConsigne`).
 */

import type { ModeStyle } from './catalogue';
import { DA_TOTAL_MAX, type CharteMarqueFigee } from '../sources/da-marque';

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const SHA = /^[a-f0-9]{64}$/;
/** Même règle que `contientEmplacement` (`fal-image.ts`) · recopiée pour ne pas créer de cycle d'import. */
const contientEmplacement = (t: string): boolean => /\{\{|\}\}|\$\{/.test(t);

/**
 * Le style FIGÉ dans l'instantané (lot L3) · son identifiant et sa version au
 * catalogue (`studios/styles/catalogue.ts`), son empreinte (`empreinteStyle`)
 * et le texte EXACT (`blocStyle`) que le prompt final reçoit. Le texte ne vit
 * que dans l'instantané du job (serveur) · la consigne persistée dans le
 * projet n'en porte que la référence.
 */
export interface StyleFige {
  id: string;
  version: string;
  empreinte: string;
  bloc: string;
  /**
   * Comment le style a été choisi · `reconnu` (nommé par l'intention de style,
   * `choisirDirection`), `explicite` (passé dans les paramètres), `automatique`
   * (choix du système, lots L2/L5 · le bloc et l'instantané ne changent pas de
   * forme, seul ce champ le dit).
   */
  choix: ChoixStyle;
  /**
   * La charte visuelle de la marque figée avec le style · PRIORITAIRE en cas
   * de conflit (décision du propriétaire). Posée APRÈS le style dans le prompt,
   * précédée de `PRIORITE_CHARTE_MARQUE`. Absente quand la marque n'en a pas.
   */
  charte?: CharteMarqueFigee;
}
export const CHOIX_STYLE = ['reconnu', 'explicite', 'automatique'] as const;
export type ChoixStyle = (typeof CHOIX_STYLE)[number];
/** La phrase qui déclare la charte de la marque prioritaire sur le style · placée juste avant elle. */
export const PRIORITE_CHARTE_MARQUE = 'Charte de la marque · PRIORITAIRE sur la direction artistique ci-dessus : en cas de conflit (couleurs, polices, règles créatives), la charte de la marque l’emporte.';
/** Bornes d'un style figé · le plus long bloc du catalogue fait moins de 900 caractères. */
export const STYLE_ID_MAX = 64;
export const STYLE_VERSION_MAX = 32;
export const STYLE_BLOC_MAX = 4_000;

/**
 * Ce que le style ajoute au prompt final, déterministe · l'en-tête et le bloc,
 * puis, s'il y en a une, la charte de la marque APRÈS le style, précédée de la
 * phrase qui la déclare prioritaire.
 */
export function sectionStyle(s: Pick<StyleFige, 'id' | 'version' | 'bloc' | 'charte'>): string {
  const style = `Direction artistique · style ${s.id}@${s.version}\n${s.bloc}`;
  return s.charte ? `${style}\n\n${PRIORITE_CHARTE_MARQUE}\n${s.charte.texte}` : style;
}

/** Relecture défensive d'un style figé · forme seulement (le recalcul est fait par `requeteFalImage`). */
export function violationsStyleFige(x: unknown, chemin = '/parametres/style'): string[] {
  if (!estObjet(x)) return [`${chemin} : objet attendu`];
  const v: string[] = [];
  if (typeof x.id !== 'string' || !/^[a-z0-9_]+$/.test(x.id) || x.id.length > STYLE_ID_MAX) v.push(`${chemin}/id : clé de style attendue`);
  if (typeof x.version !== 'string' || x.version.length < 1 || x.version.length > STYLE_VERSION_MAX) v.push(`${chemin}/version : texte de 1 à ${STYLE_VERSION_MAX} caractères`);
  if (typeof x.empreinte !== 'string' || !SHA.test(x.empreinte)) v.push(`${chemin}/empreinte : empreinte SHA-256 attendue`);
  if (typeof x.bloc !== 'string' || x.bloc.trim() === '' || x.bloc.length > STYLE_BLOC_MAX) v.push(`${chemin}/bloc : texte de 1 à ${STYLE_BLOC_MAX} caractères`);
  else if (contientEmplacement(x.bloc)) v.push(`${chemin}/bloc : emplacement de gabarit non résolu`);
  if (!(CHOIX_STYLE as readonly unknown[]).includes(x.choix)) v.push(`${chemin}/choix : reconnu, explicite ou automatique`);
  if ('charte' in x) {
    const c = x.charte;
    if (!estObjet(c) || typeof c.version !== 'string' || !/^da-[a-f0-9]{16}$/.test(c.version) || typeof c.texte !== 'string' || c.texte.trim() === '' || c.texte.length > DA_TOTAL_MAX
      || Object.keys(c).sort().join(',') !== 'texte,version') v.push(`${chemin}/charte : version et texte de la charte attendus`);
    else if (contientEmplacement(c.texte)) v.push(`${chemin}/charte : emplacement de gabarit non résolu`);
  }
  const cles = Object.keys(x).filter((k) => k !== 'charte').sort().join(',');
  if (cles !== 'bloc,choix,empreinte,id,version') v.push(`${chemin} : champs attendus id, version, empreinte, bloc, choix`);
  return v;
}

/**
 * Filet · un style figé dont la CHARTE ne passerait pas la relecture est figé
 * SANS sa charte, et la raison est rendue (à journaliser). La charte de la
 * marque ne doit jamais faire échouer une compilation déjà payée.
 * `charteVisuelleMarque` la rend valide par construction ; ce filet couvre ce
 * qu'elle ne prévoirait pas.
 */
export function sansCharteInvalide(s: StyleFige): { style: StyleFige; charteRetiree: string[] } {
  if (!s.charte) return { style: s, charteRetiree: [] };
  const v = violationsStyleFige(s).filter((x) => x.includes('/charte'));
  if (!v.length) return { style: s, charteRetiree: [] };
  const { charte: _retiree, ...sans } = s;
  void _retiree;
  return { style: sans, charteRetiree: v };
}

/**
 * Ce que la consigne PERSISTÉE dans le projet garde d'un style · sa référence,
 * jamais son texte (la consigne compilée revient au navigateur). Le bloc est
 * recalculé depuis le catalogue quand les paramètres du job sont construits.
 */
export type RefStyleConsigne = Omit<StyleFige, 'bloc'>;

export function refStyleDe(s: StyleFige): RefStyleConsigne {
  return { id: s.id, version: s.version, empreinte: s.empreinte, choix: s.choix, ...(s.charte ? { charte: { version: s.charte.version, texte: s.charte.texte } } : {}) };
}

/** Relecture défensive d'une référence de style (consigne persistée) · même forme que `StyleFige`, sans le bloc. */
export function violationsRefStyle(x: unknown, chemin = '/consigne/style'): string[] {
  if (!estObjet(x) || 'bloc' in x) return [`${chemin} : référence de style attendue (sans texte)`];
  return violationsStyleFige({ ...x, bloc: '-' }, chemin);
}


/**
 * Un style qui ne se recalcule pas depuis le catalogue (inconnu, non admis
 * dans ce mode, retouché depuis le devis) ou un catalogue non fourni · erreur
 * NOMMÉE, jamais un bloc vide silencieux.
 */
export class ErreurStyleNonRecalculable extends Error {
  override readonly name = 'ErreurStyleNonRecalculable';
  constructor(readonly styleId: string, readonly motif: string) {
    super(`style « ${styleId} » · ${motif}`);
  }
}

/**
 * Ce que le serveur INJECTE dans les règles du noyau pour toucher au
 * catalogue sans que le baril l'importe · `fige.ts` en fournit l'unique
 * implémentation (`CATALOGUE_STYLES_SERVEUR`).
 */
export interface CatalogueStyles {
  /** Le style figé d'une référence, recalculé pour ce mode · lève `ErreurStyleNonRecalculable` sinon. */
  figerRef(r: RefStyleConsigne, mode: ModeStyle): StyleFige;
  /** `null` si le style figé se recalcule à l'identique, sinon le motif du refus. */
  motif(s: StyleFige, mode: ModeStyle): string | null;
}
