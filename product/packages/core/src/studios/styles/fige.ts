/**
 * Studios · figer, recalculer et choisir un style du catalogue (lot L3).
 *
 * SERVEUR SEULEMENT · ce module lit le catalogue (texte des styles) : il n'est
 * pas exporté par le baril `@tiktrends/core`, il s'importe par chemin profond
 * via `apps/web/lib/studios/styles.ts` (`server-only`) ou par le worker. Les
 * règles du noyau le reçoivent par injection (`CatalogueStyles`).
 *
 * Décisions du propriétaire appliquées ici :
 *  · le catalogue est celui de l'agence, global · un style figé n'est jamais
 *    réécrit par un modèle de langue, son texte part tel quel ;
 *  · en conflit, la charte de la marque gagne · elle est posée APRÈS le style,
 *    précédée d'une phrase qui la déclare prioritaire (`sectionStyle`) ;
 *  · le texte du style reste côté serveur · seuls son identifiant et sa
 *    version peuvent être montrés. AUJOURD'HUI, seules les 8 recettes en sont
 *    protégées : les fragments des 14 directions viennent d'`AD_DIRECTIONS`,
 *    exporté par le baril avant ce lot (fuite antérieure, PR dédiée) ;
 *  · un choix automatique (lots L2/L5) se branche par `choix` · ni le bloc ni
 *    la forme de l'instantané ne changent ;
 *  · le style se fige au niveau du PROJET · le bloc ne dépend que de
 *    (style, mode), identique sur tous les plans.
 */

import { styleParId, empreinteStyle, blocStyle, type ModeStyle } from './catalogue';
import { versionCharteMarque, type CharteMarqueFigee } from '../sources/da-marque';
import { ErreurStyleNonRecalculable, type CatalogueStyles, type ChoixStyle, type RefStyleConsigne, type StyleFige } from './forme';

/**
 * Le style du catalogue, figé pour un mode · lève `ErreurStyleNonRecalculable`
 * s'il est inconnu ou non admis dans ce mode (`blocStyle` nul), jamais un bloc
 * vide.
 */
export function figerStyle(id: string, mode: ModeStyle, choix: ChoixStyle, charte?: CharteMarqueFigee | null): StyleFige {
  const s = styleParId(id);
  if (!s) throw new ErreurStyleNonRecalculable(id, 'absent du catalogue');
  const bloc = blocStyle(s, mode);
  if (bloc === null) throw new ErreurStyleNonRecalculable(id, `non admis en ${mode}`);
  return { id: s.id, version: s.version, empreinte: empreinteStyle(s), bloc, choix, ...(charte ? { charte: { version: charte.version, texte: charte.texte } } : {}) };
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
 * Le style figé que les paramètres du job portent pour une référence · le bloc
 * du catalogue si le style s'y recalcule à l'identique (même version, même
 * empreinte, admis dans ce mode). Sinon `ErreurStyleNonRecalculable` · jamais
 * de substitution silencieuse par le texte courant du catalogue, jamais de
 * bloc vide.
 */
export function figerRef(r: RefStyleConsigne, mode: ModeStyle): StyleFige {
  const f = figerStyle(r.id, mode, r.choix, r.charte ?? null);
  if (f.version !== r.version || f.empreinte !== r.empreinte) throw new ErreurStyleNonRecalculable(r.id, 'modifié au catalogue depuis la compilation');
  return f;
}

/** L'unique implémentation de `CatalogueStyles` · celle que le serveur et le worker injectent. */
export const CATALOGUE_STYLES_SERVEUR: CatalogueStyles = { figerRef, motif: motifStyleNonRecalcule };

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
