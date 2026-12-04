import 'server-only';
import {
  controlerAvantCompilation, controlerSortieCompilation, consigneFinale, entreeCompilation, sourcesCitees, erreurStudio,
  type ConsigneImage, type ModeImage, type PreparationCompilation, type ErreurStudio,
} from '@tiktrends/core';
// Pub entière · copie de la carte, moteur du mode, cohérence avec le produit AVANT tout appel.
import {
  pubEntiereDuBrief, contradictionsProduit, chainesDeLaCopie, faitsDuProduit, phraseContradiction, estTypographie, TYPOGRAPHIE_PAR_DEFAUT,
  type PubEntiere, type TypographieImage,
} from '@tiktrends/core';
import type { ContexteStudio } from '../garde';
import { executerTache } from '../prompts/resolveur';
import type { AdaptateurModele } from '../prompts/adaptateur';
import type { EnvironnementPrompts } from '../prompts/environnement';
import { estUuid } from '../depot';
import { chargerCatalogueProjet, type Resultat } from './catalogue';
import { ideeDuBriefPour, directionDuStyle } from '../image/idee-angle';
import { styleAFiger } from '../styles';
import { etatInterrupteurs } from '../interrupteurs';
import type { ChoixStyle } from '@tiktrends/core';

/**
 * Compiler la consigne image (`image.compile`) d'un projet · contrôle AVANT
 * l'appel (produit épinglé, rôles explicites, références concurrentes bornées
 * au style et à la composition), appel par `executerTache` (registre,
 * release, barrière de dépense), contrôle APRÈS (aucun rôle déduit, aucune
 * fuite du concurrent, composants protégés), puis consigne FINALE où les
 * interdits du serveur s'ajoutent à ceux du modèle.
 *
 * Ne produit AUCUN média : la consigne est rendue à l'appelant (le rendu et
 * les jobs appartiennent à L5-A). Un refus avant appel n'écrit rien, pas même
 * une trace, et n'appelle aucun fournisseur.
 */

export interface DependancesCompilation {
  adaptateur: AdaptateurModele | null;
  environnement: EnvironnementPrompts;
  veilleOuverte: boolean;
  maintenant: Date;
}

export const MESSAGE_COMPILATION_SANS_RELEASE = 'La compilation de la consigne image n’est pas encore activée : aucune version des consignes n’est publiée. Rien n’a été facturé.';
export const MESSAGE_COMPILATION_SANS_FOURNISSEUR = 'Le fournisseur de texte n’est pas configuré sur ce serveur · la consigne image ne peut pas être compilée ici. Rien n’a été facturé.';

export const MESSAGE_MODE_FIDELE_INDISPONIBLE = 'La conservation exacte de la photo produit n’est pas encore disponible dans ce parcours. Choisissez « Créer une mise en scène à partir de la photo », puis vérifiez le produit dans le résultat.';

const MODES: readonly ModeImage[] = ['faithful_composite', 'generative_scene'];

/** Première action utile, plutôt qu’un refus générique sur les références. */
export function messagePreparationCompilation(preparation: PreparationCompilation): string {
  if (preparation.violations.some((v) => v.chemin === '/productRef')) return 'Choisis et confirme une photo de ton produit pour préparer le visuel.';
  const raisons = [...new Set(preparation.violations.map((v) => v.raison))];
  return raisons.length ? `À corriger avant de préparer le visuel : ${raisons.join(' · ')}.` : '';
}

/** Contrôle seul · lecture pure, pour l'écran (aucun appel, aucune écriture). */
export async function preparerCompilationPour(ctx: ContexteStudio, e: { projectId: unknown; mode: unknown }, o: { veilleOuverte: boolean; maintenant: Date }): Promise<Resultat<{ preparation: PreparationCompilation }>> {
  if (!estUuid(e.projectId)) return erreurStudio('NOT_FOUND', { traceId: ctx.traceId });
  const mode = MODES.includes(e.mode as ModeImage) ? (e.mode as ModeImage) : 'generative_scene';
  const c = await chargerCatalogueProjet(ctx, e.projectId, o);
  if (!c.ok) return c;
  const preparation = controlerAvantCompilation({ mode, brief: c.catalogue.brief, produit: c.catalogue.epingle, fichiers: c.catalogue.fichiers, referenceUnique: c.catalogue.referenceUnique });
  if (mode === 'faithful_composite') return { ok: true, preparation: { ...preparation, ok: false, violations: [...preparation.violations, { chemin: '/mode', raison: MESSAGE_MODE_FIDELE_INDISPONIBLE }] } };
  return { ok: true, preparation };
}

export type ResultatCompilation =
  | { ok: true; statut: 'compilee'; consigne: ConsigneImage; runId: string; preparation: PreparationCompilation; projectVersionId: string; pubEntiere: PubEntiere | null; style: { id: string; choix: ChoixStyle } | null }
  | { ok: true; statut: 'questions'; questions: string[]; runId: string | null; preparation: PreparationCompilation; projectVersionId: string }
  | ErreurStudio;

export async function compilerConsigneImagePour(
  ctx: ContexteStudio,
  e: { projectId: unknown; mode: unknown; largeur?: unknown; hauteur?: unknown; typographie?: unknown },
  o: DependancesCompilation,
): Promise<ResultatCompilation> {
  if (!estUuid(e.projectId)) return erreurStudio('NOT_FOUND', { traceId: ctx.traceId });
  if (!MODES.includes(e.mode as ModeImage)) return erreurStudio('INVALID_SCHEMA', { traceId: ctx.traceId, violations: [{ chemin: 'mode', raison: 'mode faithful_composite ou generative_scene attendu' }] });
  if (e.typographie !== undefined && !estTypographie(e.typographie)) return erreurStudio('INVALID_SCHEMA', { traceId: ctx.traceId, violations: [{ chemin: 'typographie', raison: 'calques ou entiere attendu' }] });
  const typographie: TypographieImage = (e.typographie as TypographieImage | undefined) ?? TYPOGRAPHIE_PAR_DEFAUT;
  const mode = e.mode as ModeImage;
  const c = await chargerCatalogueProjet(ctx, e.projectId, o);
  if (!c.ok) return c;
  if (mode === 'faithful_composite') return erreurStudio('UNSUPPORTED_CAPABILITY', { traceId: ctx.traceId, message: MESSAGE_MODE_FIDELE_INDISPONIBLE });
  const cat = c.catalogue;
  const prep = controlerAvantCompilation({ mode, brief: cat.brief, produit: cat.epingle, fichiers: cat.fichiers, referenceUnique: cat.referenceUnique });
  if (!prep.ok || !cat.brief) {
    return erreurStudio('INVALID_SCHEMA', { traceId: ctx.traceId, targetIds: [cat.projet.id], violations: prep.violations, message: `${messagePreparationCompilation(prep)} Aucun appel IA n’a été lancé.` });
  }
  // Pub entière · la carte doit porter une accroche et ne pas contredire le produit (« Un goût fruits
  // rouges » sur une étiquette « Goût mangue ») · refus AVANT l'appel texte, rien n'est facturé.
  let pubEntiere: PubEntiere | null = null;
  if (typographie === 'entiere') {
    const pe = pubEntiereDuBrief(cat.brief);
    if (!pe.ok) return erreurStudio('INVALID_SCHEMA', { traceId: ctx.traceId, targetIds: [cat.projet.id], violations: [{ chemin: '/brief/texts', raison: pe.raison }], message: `${pe.raison} Aucun appel IA n’a été lancé.` });
    const contradictions = contradictionsProduit(chainesDeLaCopie(pe.pub.copie), faitsDuProduit({ produit: cat.epingle, brief: cat.brief }));
    if (contradictions.length) {
      return erreurStudio('INVALID_SCHEMA', {
        traceId: ctx.traceId, targetIds: [cat.projet.id], violations: contradictions.map((c) => ({ chemin: '/brief/texts', raison: phraseContradiction(c) })),
        message: `Le texte de la pub contredit le produit · ${contradictions.map(phraseContradiction).join(' · ')}. Corrige le texte ou la fiche produit. Aucun appel IA n’a été lancé.`,
      });
    }
    pubEntiere = pe.pub;
  }
  if (!o.adaptateur) return erreurStudio('UNSUPPORTED_CAPABILITY', { traceId: ctx.traceId, message: MESSAGE_COMPILATION_SANS_FOURNISSEUR });

  const ideeLue = await ideeDuBriefPour(ctx, cat.projet.brandId, cat.brief);
  // Lot L2 · le style du PROJET, résolu AVANT l'appel payant · explicite (`brief.styleRef`), sinon reconnu dans
  // l'intention de style (comportement de main), sinon automatique si l'interrupteur `style_automatique` est
  // allumé (coupé par défaut). Un style explicite inconnu, changé ou inadmis dans ce mode est REFUSÉ ici.
  const automatique = (await etatInterrupteurs(ctx.workspaceId)).actif('style_automatique');
  const resolution = styleAFiger({ brief: cat.brief, reconnu: ideeLue.direction?.cle ?? null, mode: typographie === 'entiere' ? 'entiere' : 'calques', automatique });
  if (resolution.statut === 'refuse') {
    return erreurStudio('INVALID_SCHEMA', { traceId: ctx.traceId, targetIds: [cat.projet.id], violations: [{ chemin: '/brief/styleRef', raison: resolution.motif }], message: `${resolution.motif} Aucun appel IA n’a été lancé.` });
  }
  if (resolution.statut === 'aucun' && resolution.note) console.info(`[studios:style] ${ctx.traceId} ${resolution.note}`);
  const style = resolution.statut === 'retenu' ? { id: resolution.style.id, choix: resolution.choix } : null;
  // Un style choisi (explicite ou automatique) est aussi celui que nomme le résumé du brief · reconnu ou aucun : inchangé.
  const idee = style && style.choix !== 'reconnu' ? { ...ideeLue, direction: directionDuStyle(style.id) } : ideeLue;
  const entree = entreeCompilation({
    prep, brief: cat.brief, versionId: cat.version.id, mode, idee,
    largeur: typeof e.largeur === 'number' ? e.largeur : 1080, hauteur: typeof e.hauteur === 'number' ? e.hauteur : 1350,
    ...(typographie === 'entiere' ? { typographie } : {}),
  });
  const r = await executerTache({
    templateKey: 'image.compile',
    portee: { workspaceId: ctx.workspaceId, brandId: cat.projet.brandId },
    acteur: { userId: ctx.userId, traceId: ctx.traceId },
    taskInputs: entree.taskInputs,
    contexte: {
      language: 'fr', projectVersionId: cat.version.id, facts: entree.facts, invariants: entree.invariants,
      references: entree.references, resolvedDocuments: entree.resolvedDocuments, selectionIds: prep.referenceIds,
      sources: sourcesCitees(cat.brief, cat.sourcesProjet, cat.epingle ?? cat.instantane),
    },
    liens: { projectId: cat.projet.id, documentVersionId: cat.version.id },
    adaptateur: o.adaptateur,
    environnement: o.environnement,
  });
  if (!r.ok) {
    const traceId = ctx.traceId;
    if (r.code === 'RELEASE_ACTIVE_ABSENTE') return erreurStudio('UNSUPPORTED_CAPABILITY', { traceId, message: MESSAGE_COMPILATION_SANS_RELEASE });
    if (r.code === 'UNSUPPORTED_CAPABILITY') return erreurStudio('UNSUPPORTED_CAPABILITY', { traceId, message: MESSAGE_COMPILATION_SANS_FOURNISSEUR });
    if (r.code === 'BUDGET_EXCEEDED') return erreurStudio('BUDGET_EXCEEDED', { traceId });
    if (r.code === 'PROVIDER_REFUSAL') return erreurStudio('INVALID_SCHEMA', { traceId, message: 'Le fournisseur a refusé la préparation de cette image. Aucune consigne retenue, aucun nouvel appel automatique.' });
    if (r.code === 'PROVIDER_ERROR') return erreurStudio('PROVIDER_UNCERTAIN', { traceId, message: 'Le fournisseur n’a pas répondu · rien n’est relancé automatiquement.' });
    return erreurStudio('INVALID_SCHEMA', { traceId, message: 'La consigne reçue n’est pas exploitable · rien n’a été retenu.' });
  }
  const sortie = r.sortie as { status: string; questions?: string[]; result: ConsigneImage | null };
  if (sortie.status !== 'ready' || !sortie.result) {
    return { ok: true, statut: 'questions', questions: (sortie.questions ?? []).slice(0, 5), runId: r.runId, preparation: prep, projectVersionId: cat.version.id };
  }
  const violations = controlerSortieCompilation(sortie.result, prep, cat.fichiers, cat.sources);
  if (violations.length) {
    return erreurStudio('INVALID_SCHEMA', { traceId: ctx.traceId, violations, message: 'La consigne reçue attribue un rôle non choisi, nomme ou recopie le concurrent, ou ne protège pas un composant · rien n’a été retenu.' });
  }
  // Le style RÉSOLU (L2) · figé ensuite tel quel depuis le catalogue (L3, `compilerEtAttesterPour`).
  return { ok: true, statut: 'compilee', consigne: consigneFinale(sortie.result, prep), runId: r.runId, preparation: prep, projectVersionId: cat.version.id, pubEntiere, style };
}
