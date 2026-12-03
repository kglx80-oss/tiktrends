/**
 * Tour de contrôle (Spatial, rubrique Admin) · rentabilité, coûts et marges.
 * Pur.
 *
 * Deux sources, jamais mélangées :
 *  · la DÉPENSE RÉELLE chez les fournisseurs, relevée en dollars par la
 *    barrière de dépense (`ai_spend`) · elle reste en dollars ;
 *  · le MODÈLE ÉCONOMIQUE du code (`economics.ts`) · coût estimé par action,
 *    valeur d'un crédit, frais de paiement · en euros, et présenté comme tel.
 * Aucun taux de change n'est supposé · une part « dollars ÷ euros » ne
 * s'affiche pas.
 */
import { analyzePlanNet, analyzePlanRisk, COST_MODEL, CREDIT_EUR } from '../../economics';
import { CREDIT_COSTS } from '../../credits';
import type { LigneForfait } from './plateforme';
import { MARGE_CIBLE } from '../../offre/marges';
import { adminPourcent } from './format';

/**
 * Marge brute jugée saine · la cible unique de la plateforme (`MARGE_CIBLE`,
 * `offre/marges.ts`, décision du 29/10). Sous ce seuil, une opération est « à revoir ».
 */
export const MARGE_CIBLE_PCT = Math.round(MARGE_CIBLE * 100);

/**
 * La base de la tuile « Marge brute » (vue d'ensemble, Coûts IA) · le PIRE CAS,
 * frais compris (décision du 03/12 · « au plus réel, et au plus prudent pour
 * décider des prix »). Toute l'allocation du mois est consommée sur l'action
 * la moins margée du barème (`analyzePlanRisk` · coût fournisseur estimé
 * `COST_MODEL` ÷ crédits débités `CREDIT_COSTS`), puis les frais de paiement
 * sont déduits. Le revenu est le revenu HT RÉEL d'un abonné (MRR de la
 * formule ÷ ses abonnés · annuel remisé, TVA retirée), comme le reste de la
 * rentabilité. Pondérée par le MRR de chaque formule.
 *
 * C'est un plancher · aucun abonné ne peut faire tomber la marge plus bas avec
 * le barème actuel. Avant le 03/12, la tuile affichait la marge au markup cible
 * (`crédits × CREDIT_EUR ÷ creditMarkup()`, `analyzePlanNet`) · plus haute
 * (Core · 63,1 % contre 61,4 %), elle suppose que chaque crédit coûte sa valeur
 * divisée par le markup, ce que le barème ne garantit pas. Elle reste dite en
 * second (`margeBruteTuile`).
 */
export const BASE_MARGE_BRUTE = 'Pire cas · toute l’allocation sur l’action la moins margée, frais compris';

export interface RentabiliteForfait extends LigneForfait {
  /** Coût IA par abonné si toute l'allocation est consommée, au markup cible (€) · nom historique, ce n'est PAS un pire cas. */
  coutIaPireCas: number;
  fraisPaiement: number;
  /** Marge brute en pourcents · revenu HT par abonné − coût IA (allocation pleine, markup cible) − frais de paiement. */
  margePct: number;
  /** Coût IA par abonné au PIRE CAS · toute l'allocation sur l'action la moins margée (`analyzePlanRisk`), en euros. */
  coutIaPlancher: number;
  /** Marge brute au pire cas, frais compris, en pourcents · revenu HT par abonné − `coutIaPlancher` − frais de paiement (`BASE_MARGE_BRUTE`). */
  margePlancherPct: number;
}

/** La rentabilité par formule payante · `analyzePlanNet` (markup cible) et `analyzePlanRisk` (pire cas), modèle économique du code. */
export function rentabiliteForfaits(lignes: readonly LigneForfait[], markup?: number): RentabiliteForfait[] {
  return lignes.map((l) => {
    // La marge se lit sur le revenu HT RÉEL d'un abonné · le MRR de la formule ÷ ses abonnés (un annuel V2 est
    // remisé, un prix V2 est TTC et sa TVA n'est pas un revenu). Sans abonné · le prix catalogue mensuel HT.
    // Lire `prixHt` seul donnait à un Pro annuel 67,8 % de marge sur 40,83 € qu'il ne paie pas (28,58 € HT par mois).
    const ht = l.abonnes > 0 ? l.mrr / l.abonnes : (l.prixHt ?? l.prix);
    const n = analyzePlanNet(l.libelle, ht, l.credits, markup);
    const pire = analyzePlanRisk(l.libelle, ht, l.credits).worstRealCostEur;
    return {
      ...l, coutIaPireCas: n.apiCostEur, fraisPaiement: n.paymentFeeEur, margePct: ht > 0 ? (n.grossEur / ht) * 100 : 0,
      coutIaPlancher: pire, margePlancherPct: ht > 0 ? ((ht - pire - n.paymentFeeEur) / ht) * 100 : 0,
    };
  });
}

/**
 * Marge brute de la plateforme, pondérée par le MRR de chaque formule · `null`
 * sans revenu. `base` · `markup` (au markup cible, `margePct`) ou `plancher`
 * (pire cas frais compris, `margePlancherPct`).
 */
export function margeBrutePonderee(r: readonly RentabiliteForfait[], base: 'markup' | 'plancher' = 'markup'): number | null {
  const mrr = r.reduce((s, x) => s + x.mrr, 0);
  if (mrr <= 0) return null;
  return r.reduce((s, x) => s + (base === 'plancher' ? x.margePlancherPct : x.margePct) * x.mrr, 0) / mrr;
}

/**
 * La tuile « Marge brute » · la valeur principale est le pire cas frais compris
 * (`BASE_MARGE_BRUTE`), la marge au markup cible est dite en second. La vue
 * d'ensemble et Coûts IA lisent CETTE fonction · une seule définition.
 */
export function margeBruteTuile(r: readonly RentabiliteForfait[]): { valeur: number | null; texte: string; base: string; second: string } {
  const valeur = margeBrutePonderee(r, 'plancher');
  return { valeur, texte: adminPourcent(valeur), base: BASE_MARGE_BRUTE, second: `au markup cible : ${adminPourcent(margeBrutePonderee(r, 'markup'))}` };
}

export interface CoutFournisseur { fournisseur: string; usd: number; appels: number; part: number; largeur: number }

/** La dépense réelle par fournisseur · part du total et largeur relative au plus gros. */
export function coutsParFournisseur(lignes: ReadonlyArray<{ fournisseur: string; usd: number; appels: number }>): CoutFournisseur[] {
  const total = lignes.reduce((s, l) => s + l.usd, 0);
  const max = Math.max(0, ...lignes.map((l) => l.usd));
  return [...lignes]
    .sort((a, b) => b.usd - a.usd)
    .map((l) => ({ ...l, part: total > 0 ? (l.usd / total) * 100 : 0, largeur: max > 0 ? (l.usd / max) * 100 : 0 }));
}

export interface PosteDepense { poste: string; usd: number; appels: number; part: number; reste: boolean }

/** Le libellé de la ligne qui réunit les postes non listés. */
export const LIBELLE_AUTRES_POSTES = 'Autres postes';

/**
 * « Où part l'argent » · les postes lus (les plus gros, liste bornée), puis UNE
 * ligne « Autres postes » pour ce que la borne laisse dehors · la colonne se
 * recoupe avec la tuile « Coûts IA · 30 j » (même montant retenu, même
 * fenêtre). Sans cette ligne, un treizième poste disparaissait sans le dire et
 * la liste ne sommait plus au total. Le reste n'apparaît que s'il porte un
 * montant ou des appels (au dixième de millième de dollar près, l'arrondi des
 * sommes SQL). Part en pourcents du total.
 */
export function postesDepense(
  postes: ReadonlyArray<{ action: string; usd: number; calls: number }>,
  total: { usd: number; appels: number },
): PosteDepense[] {
  const part = (usd: number) => (total.usd > 0 ? (usd / total.usd) * 100 : 0);
  const lignes: PosteDepense[] = postes.map((p) => ({ poste: p.action, usd: p.usd, appels: p.calls, part: part(p.usd), reste: false }));
  const usd = total.usd - lignes.reduce((s, l) => s + l.usd, 0);
  const appels = total.appels - lignes.reduce((s, l) => s + l.appels, 0);
  if (usd > 1e-4 || appels > 0) lignes.push({ poste: LIBELLE_AUTRES_POSTES, usd: Math.max(0, usd), appels: Math.max(0, appels), part: part(Math.max(0, usd)), reste: true });
  return lignes;
}

export interface MargeOperation { action: string; libelle: string; credits: number; revenuEur: number; coutEur: number; margePct: number; aRevoir: boolean }

/**
 * La marge par opération · crédits débités × valeur d'un crédit, face au coût
 * fournisseur ESTIMÉ du modèle économique (`COST_MODEL`). Triée de la plus
 * fragile à la plus confortable.
 */
export function margesOperations(): MargeOperation[] {
  return COST_MODEL.map((c) => {
    const credits = CREDIT_COSTS[c.action];
    const revenuEur = credits * CREDIT_EUR;
    const margePct = revenuEur > 0 ? ((revenuEur - c.realEur) / revenuEur) * 100 : 0;
    return { action: c.action, libelle: c.label, credits, revenuEur, coutEur: c.realEur, margePct, aRevoir: margePct < MARGE_CIBLE_PCT };
  }).sort((a, b) => a.margePct - b.margePct);
}

/** La valeur de revente d'un crédit (€) · exposée pour la légende de l'écran. */
export const VALEUR_CREDIT_EUR = CREDIT_EUR;

/* ─────────────────────────────── Le MRR tracé ─────────────────────────────── */

/**
 * Le tracé du MRR (`svg.rvchart`, 600 × 190) · un point par mois CONNU, les
 * mois sans relevé restent vides. Moins de deux points · aucune ligne.
 */
export function traceMrr(valeurs: ReadonlyArray<number | null>, largeur = 600, haut = 18, bas = 168): { ligne: string; aire: string } | null {
  const pts = valeurs.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v != null);
  if (pts.length < 2) return null;
  const max = Math.max(...pts.map((p) => p.v)) || 1;
  const x = (i: number) => 8 + (i * (largeur - 16)) / Math.max(1, valeurs.length - 1);
  const y = (v: number) => bas - (v / max) * (bas - haut) * 0.92;
  const ligne = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const aire = `${ligne} L${x(pts[pts.length - 1]!.i).toFixed(0)} ${bas} L${x(pts[0]!.i).toFixed(0)} ${bas} Z`;
  return { ligne, aire };
}

/** La part de chaque formule dans le MRR, en pourcents. */
export function partsMrr(lignes: readonly LigneForfait[]): Array<LigneForfait & { part: number }> {
  const total = lignes.reduce((s, l) => s + l.mrr, 0);
  return lignes.map((l) => ({ ...l, part: total > 0 ? (l.mrr / total) * 100 : 0 }));
}

/**
 * La note sous la répartition du MRR · la formule qui porte le plus de revenu,
 * et les comptes qui ont consommé PLUS que leur dotation sur 30 jours (un fait,
 * pas un seuil choisi) · candidats à la formule supérieure. `null` sans revenu.
 */
export function noteRepartitionMrr(
  parts: ReadonlyArray<LigneForfait & { part: number }>,
  depassements: Readonly<Record<string, number>>,
): string | null {
  const tete = [...parts].sort((a, b) => b.mrr - a.mrr)[0];
  if (!tete || tete.mrr <= 0) return null;
  let note = `${tete.libelle} porte ${Math.round(tete.part)} % du MRR.`;
  const i = parts.findIndex((p) => p.forfait === tete.forfait);
  const n = depassements[tete.forfait] ?? 0;
  const suivant = parts[i + 1];
  if (n > 0 && suivant) note += ` ${n} compte${n > 1 ? 's' : ''} ${tete.libelle} ${n > 1 ? 'ont' : 'a'} consommé plus que ${n > 1 ? 'leur' : 'sa'} dotation sur 30 jours : candidat${n > 1 ? 's' : ''} à ${suivant.libelle}.`;
  return note;
}
