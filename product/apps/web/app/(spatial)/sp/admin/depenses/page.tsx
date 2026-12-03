import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db, schema, montantRetenuSql } from '@tiktrends/db';
import {
  VALEUR_ABSENTE, ecranReconciliation, type EcranReconciliation, type EcranReconciliees,
  adminDateHeure, adminDollars, adminEuros, adminNombre, adminPluriel, adminPourcent, coutsParFournisseur, margeBruteTuile, margesOperations,
  mrrPlateforme, rentabiliteForfaits, tarifsV2Actifs, postesDepense, MARGE_CIBLE_PCT, VALEUR_CREDIT_EUR,
} from '@tiktrends/core';
import { spendStatus, spendByAction, depensesAReconcilier, depensesReconciliees } from '../../../../../lib/spend-guard';
import { Couts } from '../../../../../spatial/vues/admin/Couts';
import { bandeau, chargerDepenseParFournisseur, chargerEspaces, chargerTarifs, porteAdmin, navAdmin } from '../donnees';

export const dynamic = 'force-dynamic';

/**
 * « Coûts IA & marges » · porte de `/admin/depenses` (`porteDepenses` V5 ·
 * `porteAdmin`, la même règle) · fondateur ET admin de l'espace, avant toute
 * lecture. Vague 3 · la réconciliation (R4/R5 · `reconcilierDepenseAction`,
 * qui repose la porte) et le détail des appels sont servis ici. Le geste
 * redirige vers `/admin/depenses?reconciliee=…#reconciliees`.
 */
type Parametres = Record<string, string | string[] | undefined>;
export default async function CoutsSpatial({ searchParams }: { searchParams?: Promise<Parametres> }) {
  await porteAdmin();
  const q = (await searchParams) ?? {};
  const maintenant = new Date();
  const [tarifs, depense, parFournisseur, reconciliation, historique, parAction, recentes] = await Promise.all([
    chargerTarifs(), spendStatus(), chargerDepenseParFournisseur(maintenant),
    lire<EcranReconciliation>(async () => ecranReconciliation(await depensesAReconcilier()), 'lignes à réconcilier'),
    lire<EcranReconciliees>(() => depensesReconciliees(), 'réconciliations'),
    spendByAction(12),
    // Le coût d'un appel · son montant RETENU (le facturé d'une ligne réconciliée), comme le plafond et les totaux.
    db ? db.select({ ...colonnesAppel(), retenu: montantRetenuSql() }).from(schema.aiSpend)
      .leftJoin(schema.aiSpendReconciliations, eq(schema.aiSpendReconciliations.aiSpendId, schema.aiSpend.id))
      .orderBy(desc(schema.aiSpend.createdAt)).limit(25) : Promise.resolve([]),
  ]);
  const espaces = await chargerEspaces(maintenant, []);
  const m = mrrPlateforme(espaces, tarifs);
  // La même tuile que la vue d'ensemble · pire cas frais compris, markup cible en second.
  const marge = margeBruteTuile(rentabiliteForfaits(m.parForfait, undefined, { tarifsV2: tarifsV2Actifs(process.env) }));
  const part = depense.capUsd > 0 ? (depense.spentUsd / depense.capUsd) * 100 : 100;
  const appels = parFournisseur.fournisseurs.reduce((s, f) => s + f.appels, 0);
  // Le total des postes · la somme LUE (montant retenu, même fenêtre que le plafond), jamais `depense.spentUsd` :
  // si la lecture du compteur échoue, `spendStatus` se replie sur le plafond, et le reste devenait un poste fictif
  // « Autres postes » allant jusqu'à 10 $ pour 0 appel.
  const totalLu = parFournisseur.fournisseurs.reduce((s, f) => s + f.usd, 0);

  return (
    <Couts
      bandeau={bandeau(espaces, tarifs, await navAdmin())}
      kpis={[
        { lbl: 'Coûts IA · 30 j', v: adminDollars(depense.spentUsd), d: adminPluriel(appels, 'appel') },
        { lbl: 'Part du plafond', v: adminPourcent(part), d: `plafond ${adminDollars(depense.capUsd)}`, c: part >= 80 ? 'w' : 'up' },
        { lbl: 'Coût par abonné', v: m.payants ? adminDollars(depense.spentUsd / m.payants) : adminDollars(null), d: 'dépense ÷ comptes payants' },
        { lbl: 'Marge brute', v: marge.texte, d: marge.base, s: marge.second },
      ]}
      fournisseurs={coutsParFournisseur(parFournisseur.fournisseurs).map((f) => ({ cle: f.fournisseur, montant: adminDollars(f.usd), appels: adminPluriel(f.appels, 'appel'), largeur: f.largeur, part: adminPourcent(f.part) }))}
      budget={{
        part: Math.min(100, part), titre: `${adminDollars(depense.spentUsd)} sur ${adminDollars(depense.capUsd)}`,
        detail: `${depense.summary} · plafond réglé sur le serveur (AI_SPEND_CAP_USD)`, detailHref: '#appels',
      }}
      // Trois décimales · un crédit vaut 0,005 € ; au centime, la légende disait « 0,01 € », le double du revenu calculé dessous.
      legendeOperations={`Valeur d’un crédit : ${adminEuros(VALEUR_CREDIT_EUR, 3)} · coûts fournisseurs estimés`}
      operations={margesOperations().map((o) => ({ libelle: o.libelle, credits: adminNombre(o.credits), revenu: adminEuros(o.revenuEur, 3), cout: adminEuros(o.coutEur, 3), marge: o.margePct, margeTexte: adminPourcent(o.margePct), aRevoir: o.aRevoir }))}
      note={`Revenu = crédits débités × valeur d’un crédit. Coût = estimation du modèle économique (packages/core/economics.ts), à rapprocher des factures. « À revoir » sous ${MARGE_CIBLE_PCT} % de marge, la cible unique de la plateforme.`}
      aReconcilier={{
        erreur: reconciliation.erreur, resume: reconciliation.ecran?.resume ?? '', consigne: reconciliation.ecran?.consigne ?? '',
        parFournisseur: reconciliation.ecran?.parFournisseur ?? [],
        // R5 · une clé d'idempotence par ligne et par rendu · la même soumission rejouée rend la même réconciliation.
        lignes: (reconciliation.ecran?.lignes ?? []).map((l) => ({ ...l, cle: randomUUID() })),
      }}
      reconciliees={{
        erreur: historique.erreur, resume: historique.ecran?.resume ?? '', lignes: historique.ecran?.lignes ?? [],
        recente: typeof q.reconciliee === 'string' ? q.reconciliee : null, deja: q.deja === '1',
      }}
      parPoste={postesDepense(parAction, { usd: totalLu, appels }).map((a) => ({ poste: a.poste, montant: adminDollars(a.usd), appels: adminPluriel(a.appels, 'appel'), part: a.part }))}
      appels={recentes.map((r) => ({
        id: r.id, quand: adminDateHeure(r.createdAt as Date), fournisseur: r.provider, modele: r.model ?? VALEUR_ABSENTE, poste: r.action,
        jetons: r.inputTokens !== null ? `${r.inputTokens} → ${r.outputTokens ?? 0}` : VALEUR_ABSENTE, cout: adminDollars(Number(r.retenu)),
      }))}
    />
  );
}

/** Les colonnes d'un appel affiché dans « Derniers appels ». */
const colonnesAppel = () => {
  const S = schema.aiSpend;
  return { id: S.id, createdAt: S.createdAt, provider: S.provider, model: S.model, action: S.action, inputTokens: S.inputTokens, outputTokens: S.outputTokens };
};

/** Une lecture qui échoue se DIT (état « lecture impossible ») · elle ne casse pas l'écran. */
async function lire<T>(f: () => Promise<T>, quoi: string): Promise<{ ecran: T | null; erreur: string | null }> {
  try {
    return { ecran: await f(), erreur: null };
  } catch (e) {
    console.error(`[depenses] lecture des ${quoi}`, e instanceof Error ? e.message : e);
    return { ecran: null, erreur: 'erreur de lecture en base' };
  }
}
