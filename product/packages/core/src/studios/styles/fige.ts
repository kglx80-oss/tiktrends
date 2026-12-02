/**
 * Studios · le style FIGÉ (lot L3) · ce qu'un instantané de job porte d'un
 * style du catalogue (`catalogue.ts`), comment on le fige, comment le worker
 * le recalcule avant d'envoyer, et la section EXACTE qu'il ajoute au prompt.
 *
 * Pur · ni base, ni réseau, ni modèle.
 *
 * Décisions du propriétaire appliquées ici :
 *  · le catalogue est celui de l'agence, global · un style figé n'est jamais
 *    réécrit par un modèle de langue, son texte part tel quel ;
 *  · en conflit, la charte de la marque gagne · elle est posée APRÈS le style,
 *    précédée d'une phrase qui la déclare prioritaire ;
 *  · le texte du style reste côté serveur · seuls son identifiant et sa
 *    version peuvent être montrés ;
 *  · un choix automatique (lots L2/L5) se branche par `choix` · ni le bloc ni
 *    la forme de l'instantané ne changent.
 */

import { styleParId, empreinteStyle, blocStyle, type ModeStyle } from './catalogue';
import { versionCharteMarque, DA_TOTAL_MAX, type CharteMarqueFigee } from '../sources/da-marque';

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

/** Le style du catalogue, figé pour un mode · `null` s'il est inconnu ou non admis dans ce mode. */
export function figerStyle(id: string, mode: ModeStyle, choix: ChoixStyle, charte?: CharteMarqueFigee | null): StyleFige | null {
  const s = styleParId(id);
  const bloc = s ? blocStyle(s, mode) : null;
  return s && bloc ? { id: s.id, version: s.version, empreinte: empreinteStyle(s), bloc, choix, ...(charte ? { charte: { version: charte.version, texte: charte.texte } } : {}) } : null;
}

/**
 * Le style figé se RECALCULE-t-il depuis le catalogue ? `null` si oui, sinon
 * le motif · style inconnu, version ou empreinte qui ne correspond plus (le
 * catalogue a changé depuis le devis), bloc qui n'est pas celui du catalogue
 * pour ce mode (texte falsifié). Aucune substitution : le worker refuse.
 */
export function motifStyleNonRecalcule(s: StyleFige, mode: ModeStyle): string | null {
  const c = styleParId(s.id);
  if (!c) return `style « ${s.id} » absent du catalogue`;
  if (c.version !== s.version || empreinteStyle(c) !== s.empreinte) return `style « ${s.id} » modifié depuis le devis (empreinte ${s.empreinte.slice(0, 12)} ≠ ${empreinteStyle(c).slice(0, 12)})`;
  const attendu = blocStyle(c, mode);
  if (attendu === null) return `style « ${s.id} » non admis en ${mode}`;
  if (attendu !== s.bloc) return `style « ${s.id} » · le bloc envoyé ne se recalcule pas depuis son empreinte`;
  if (s.charte && versionCharteMarque(s.charte.texte) !== s.charte.version) return `style « ${s.id} » · la charte de la marque ne correspond pas à sa version`;
  return null;
}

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
 * Le style figé que les paramètres du job portent pour une référence · le bloc
 * du catalogue si le style s'y recalcule à l'identique (même version, même
 * empreinte), sinon un bloc VIDE, que la relecture des paramètres refuse :
 * jamais de substitution silencieuse par le texte courant du catalogue.
 */
export function styleDepuisRef(r: RefStyleConsigne, mode: ModeStyle): StyleFige {
  const f = figerStyle(r.id, mode, r.choix, r.charte ?? null);
  if (f && f.version === r.version && f.empreinte === r.empreinte) return f;
  return { id: r.id, version: r.version, empreinte: r.empreinte, bloc: '', choix: r.choix, ...(r.charte ? { charte: { version: r.charte.version, texte: r.charte.texte } } : {}) };
}

/**
 * Le style à figer pour une compilation · le style passé EXPLICITEMENT dans
 * les paramètres d'abord, sinon celui que la règle existante a RECONNU dans
 * l'intention de style (`choisirDirection`). `null` si aucun, ou si le style
 * n'est pas admis dans ce mode (une recette, sans typographie, ne part pas en
 * entière) · en cas de doute, le silence. Le choix automatique (L2/L5) se
 * branchera ici comme troisième source, `choix: 'automatique'`.
 */
export function styleAFiger(e: { explicite?: string | null; reconnu?: string | null; mode: ModeStyle }): { id: string; choix: ChoixStyle } | null {
  for (const [id, choix] of [[e.explicite, 'explicite'], [e.reconnu, 'reconnu']] as const) {
    const s = styleParId(id ?? null);
    if (s && blocStyle(s, e.mode) !== null) return { id: s.id, choix };
  }
  return null;
}
