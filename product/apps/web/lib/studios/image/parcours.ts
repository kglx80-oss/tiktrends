import 'server-only';
import { and, desc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import {
  aPermissionEspace, controlerAvantCompilation, disponibiliteImage, erreurStudio, lireSnapshotJob, lireReferenceEpinglee,
  prixImage, raisonEchec, libelleQualiteImage, LIBELLES_ETAT_IMAGE, LIBELLES_MODE_IMAGE, MODES_IMAGE, OPERATION_IMAGE,
  type ConsigneImagePersistee, type DisponibiliteImage, type ErreurStudio, type EtatJob, type ModeImage,
  type StatutQualite, type VerdictConsigne, type LigneDevis,
} from '@tiktrends/core';
import type { ContexteStudio } from '../garde';
import { estUuid, lireJob } from '../depot';
import { chargerCatalogueProjet } from '../produit/catalogue';
import { messagePreparationCompilation } from '../produit/compilation';
import { controlerComposantsSortie } from '../produit/qualite';
import { creerDevis, approuverEtMettreEnFile, etatJob, type DevisPresente, type JobPresente, type OptionsApprobation } from '../execution/commandes';
import { ROUTE_APERCU_MEDIA } from '../editeur/apercus';
import { derniereConsigneCompilee, formatImageDuContenu, verifierConsigne } from './verification';
// R3 · ligne du contrôle visuel, nature des montants, contrôle visuel routé quand il est au devis.
import {
  borneControleVisionParImageMicros, controleVisionApprouve, qualifierDevis, vueLignesDevis,
  type LigneDevisVue, type QualificationTotal,
} from '@tiktrends/core';
import { controlerSortieParVision, refusControleVision, type DependancesVision } from '../produit/qualite';
import { lireMarqueurControleVision } from '@tiktrends/core';
import type { ResolveurMediasTache } from '../prompts/resolveur';
import { adaptateurAnthropicGarde, modeleTexte } from '../prompts/adaptateur';
import { environnementPrompts } from '../prompts/environnement';
import { spendStatus } from '../../spend-guard';
import { annonceLogosAReimporter, type AnnonceLogosAReimporter, type LogoDuProjet } from '@tiktrends/core';
import { etatLogosCharte, verificateurUnique, type VerifierLogo } from '../../logos-charte-etat';
import { roleAtLeast } from '../../rbac';
// Pub entière · choix, copie dessinée, prix catalogue annoncé avant le clic, relecture sur le rendu.
import {
  LIBELLES_TYPOGRAPHIE, LIBELLES_RELECTURE, CLE_RELECTURE_JOB, lireParametresImage, lireVerdictRelecture, moteurRecommande, pubEntiereDuBrief, tarifPubEntiere,
  limitesVisiblesPubEntiere, phraseFormatServi,
  type CopieDessinee, type StatutRelecture, type TypographieImage,
} from '@tiktrends/core';
import { borneControlePubMicros, CONTROLE_MODEL } from '@tiktrends/ai';
import { etatStyleDuBrief, type EtatStyleBrief } from '@tiktrends/core';
import { stylesPublics } from '../styles';

/**
 * Studios · F-B · le parcours image vu de l'écran, et ses gestes.
 *
 *  · `lireParcoursImagePour` · LECTURE PURE (aucune écriture, même pas le
 *    contrôle qualité) : disponibilités, coût de compilation, consigne
 *    compilée en attente, consigne retenue et son verdict, devis en cours,
 *    jobs de l'image, média livré et son statut qualité ;
 *  · `devisImagePour` · devis L3 de `keyframe:s_image` (variante volontaire :
 *    chaque devis vaut UNE nouvelle image) ;
 *  · `approuverImagePour` · approbation L3, refusée si le fournisseur d'images
 *    n'est pas branché (rien ne serait exécuté, la réserve resterait bloquée) ;
 *  · `controlerMediaPour` · contrôle des composants obligatoires d'un média
 *    livré (L5-C, acteur `controle`) : sans contrôle visuel routé ⇒
 *    `requires_review`, jamais `passed` en silence. Geste explicite (POST),
 *    jamais déclenché par l'affichage de la page.
 */

export type Resultat<T> = ({ ok: true } & T) | ErreurStudio;

// Le lot multi-format permet 3 formats × 4 images. La lecture récente doit
// contenir au moins un lot complet ; ce n’est pas un historique exhaustif.
const JOBS_MAX = 12;

export interface DependancesLecture {
  /** Suivi ciblé d’un lot : au plus 12 UUID, toujours relus dans la portée du projet. */
  jobIds?: unknown;
  veilleOuverte: boolean;
  maintenant: Date;
  releasePubliee: boolean;
  fournisseurTexte: boolean;
  plafondAtteint: boolean;
  fournisseurImage: boolean;
  coutCompilationUsd: number;
}

export interface ConsigneVue {
  runId: string;
  mode: ModeImage;
  libelleMode: string;
  generationInstruction: string;
  negativeConstraints: string[];
  protectedComponents: string[];
  /** Les fichiers transmis, avec leur nom dans le catalogue de la marque (l'identifiant sinon). */
  liaisons: Array<{ referenceId: string; libelle: string; role: string; scope: string }>;
  format: { largeur: number; hauteur: number };
  compileeLe: string;
  /** Pub entière · le générateur dessine `copie` ; `calques` sinon (copie `null`). */
  typographie?: TypographieImage;
  libelleTypographie?: string;
  copie?: CopieDessinee | null;
  /** Pub entière · ce qui ne partira pas tel quel (références écartées, format servi), dit avant le clic. */
  limitesPubEntiere?: string[];
}

export interface MediaVue { assetId: string; url: string; largeur: number | null; hauteur: number | null }

export interface JobImageVue {
  id: string;
  etat: EtatJob;
  libelleEtat: string;
  message: string;
  raisonEchec: string | null;
  annulable: boolean;
  terminal: boolean;
  qualite: StatutQualite;
  libelleQualite: string;
  creditsReserves: number;
  creditsRendus: number | null;
  media: MediaVue | null;
  creeLe: string;
  /** Pub entière · le job a été produit en pub entière. */
  pubEntiere?: boolean;
  /** La ligne « contrôle visuel » (et la relecture) était au devis approuvé de ce job. */
  relectureAuDevis?: boolean;
  /** Pub entière · le verdict de la relecture, `null` tant qu'elle n'a pas eu lieu. */
  relecture?: { statut: StatutRelecture; libelle: string; raisons: string[]; nonVerifie: string[] } | null;
}

export interface DevisImageVue {
  id: string; inputHash: string; credits: number; usdMicros: number; expiresAt: string;
  /** R3 · « maximum » seulement si toutes les lignes sont des bornes. */
  qualification: QualificationTotal;
  lignes: LigneDevisVue[];
}

export interface VueParcoursImage {
  projet: { id: string };
  version: { id: string; n: number };
  modes: Array<{ mode: ModeImage; libelle: string; pret: boolean }>;
  format: { largeur: number; hauteur: number; libelle: string; depuisBrief: boolean };
  disponibilite: DisponibiliteImage;
  coutCompilationUsd: number;
  prix: { credits: number; usdMicros: number };
  /** Compilée par le serveur sur la version courante, pas encore retenue. */
  enAttente: ConsigneVue | null;
  retenue: (ConsigneVue & { verdict: VerdictConsigne }) | null;
  devis: DevisImageVue | null;
  jobs: JobImageVue[];
  /** R3 · ligne optionnelle du devis, cochée par défaut. */
  controleVision: { disponible: boolean; borneParImageUsdMicros: number };
  /**
   * Pub entière · ce que le choix coûte et dessinerait, dit AVANT le clic : prix
   * catalogue du moteur du mode, borne du contrôle (visuel + relecture), copie
   * tirée des textes du projet (ou pourquoi elle manque).
   */
  pubEntiere?: {
    prix: { credits: number; usdMicros: number } | null;
    motif: string;
    libelleMoteur: string | null;
    borneControleParImageUsdMicros: number;
    copie: CopieDessinee | null;
    raisonSansCopie: string | null;
    ecartes: Array<{ texte: string; raison: string }>;
    /** Le format que le générateur sert pour le format du projet, quand il diffère · `null` sinon. */
    formatServi: string | null;
  };
  composantsObligatoires: string[];
  peutRelire: boolean;
  /**
   * Un logo de la charte lié au brief ou à une consigne du projet, à
   * réimporter · annoncé AVANT la préparation payante (noyau
   * `annonceLogosAReimporter`). Absent ou `null` · rien à annoncer.
   */
  logosAReimporter?: AnnonceLogosAReimporter | null;
  /**
   * Lot L2 · le style CHOISI du brief (`brief.styleRef`), relu contre la liste
   * publique · `perime` (retiré, ou changé de version) bloque la préparation
   * et porte les sorties GRATUITES (« Reprendre la version actuelle »,
   * « Laisser choisir ») · jamais le texte du style. Absent · aucun choix.
   */
  style?: EtatStyleBrief;
}

function vueConsigne(c: ConsigneImagePersistee, noms: ReadonlyMap<string, { libelle: string }>): ConsigneVue {
  return {
    runId: c.runId, mode: c.mode, libelleMode: LIBELLES_MODE_IMAGE[c.mode],
    generationInstruction: c.consigne.generationInstruction, negativeConstraints: [...c.consigne.negativeConstraints],
    protectedComponents: [...c.consigne.protectedComponents], liaisons: c.consigne.referenceBindings.map((b) => ({ ...b, libelle: noms.get(b.referenceId)?.libelle ?? b.referenceId })),
    format: { ...c.format }, compileeLe: c.compileeLe,
    typographie: c.pubEntiere ? 'entiere' : 'calques', libelleTypographie: LIBELLES_TYPOGRAPHIE[c.pubEntiere ? 'entiere' : 'calques'],
    copie: c.pubEntiere ? { ...c.pubEntiere.copie, benefits: [...c.pubEntiere.copie.benefits] } : null,
    limitesPubEntiere: limitesVisiblesPubEntiere(c),
  };
}

const estDevisImage = (lignes: unknown) => Array.isArray(lignes) && (lignes as LigneDevis[]).some((l) => l?.operation === OPERATION_IMAGE);

export async function lireParcoursImagePour(ctx: ContexteStudio, projectId: unknown, o: DependancesLecture): Promise<Resultat<{ vue: VueParcoursImage }>> {
  const c = await chargerCatalogueProjet(ctx, projectId, o);
  if (!c.ok) return c;
  const cat = c.catalogue;
  const projet = cat.projet;
  if (o.jobIds !== undefined && (!Array.isArray(o.jobIds) || o.jobIds.length < 1 || o.jobIds.length > JOBS_MAX || o.jobIds.some(id => !estUuid(id)) || new Set(o.jobIds).size !== o.jobIds.length)) {
    return erreurStudio('INVALID_SCHEMA', { traceId: ctx.traceId });
  }
  const idsCibles = o.jobIds as string[] | undefined;
  const contenu = cat.contenu;
  const portee = { workspaceId: projet.workspaceId, brandId: projet.brandId, projectId: projet.id };

  const preparations = MODES_IMAGE.map((mode) => controlerAvantCompilation({ mode, brief: cat.brief, produit: cat.epingle, fichiers: cat.fichiers, referenceUnique: cat.referenceUnique }));
  const modes = MODES_IMAGE.map((mode, i) => ({ mode, libelle: LIBELLES_MODE_IMAGE[mode], pret: mode === 'generative_scene' && preparations[i]!.ok }));
  const disponibilite = disponibiliteImage({
    peutGenerer: aPermissionEspace(ctx.permissions, 'studio.generate'), peutProposer: aPermissionEspace(ctx.permissions, 'studio.propose'),
    briefPresent: !!cat.brief, preparationOk: modes.some((m) => m.pret), releasePubliee: o.releasePubliee, fournisseurTexte: o.fournisseurTexte,
    plafondAtteint: o.plafondAtteint, fournisseurImage: o.fournisseurImage,
  });

  if (aPermissionEspace(ctx.permissions, 'studio.generate') && cat.brief && !modes.some((m) => m.pret)) {
    disponibilite.compilation = { disponible: false, raison: messagePreparationCompilation(preparations[0]!) };
  }

  // Un logo à empreinte n'est vérifié qu'une fois pour toute la lecture · consigne retenue et annonce partagent le `HEAD`.
  const verifier = verificateurUnique(projet.workspaceId);
  const etat = await verifierConsigne(db, portee, contenu, verifier);
  const compilee = await derniereConsigneCompilee(db, portee, cat.version.id);
  const enAttente = compilee && compilee.empreinte !== etat.empreinte ? vueConsigne(compilee.consigne, cat.fichiers) : null;
  const logosAReimporter = await logosAReimporterDuProjet(ctx, projet, cat, [
    ...(cat.brief?.references ?? []).map((r) => r.assetId),
    ...(compilee?.consigne.references ?? []).map((r) => r.assetId),
    ...(etat.consigne?.references ?? []).map((r) => r.assetId),
  ], verifier);

  // Devis image encore valide de la version courante, pas encore approuvé.
  const Q = schema.studioQuotes;
  const AP = schema.studioApprovals;
  const devisLignes = await db.select({ q: Q }).from(Q).leftJoin(AP, eq(AP.quoteId, Q.id)).where(and(
    eq(Q.workspaceId, projet.workspaceId), eq(Q.brandId, projet.brandId), eq(Q.projectId, projet.id),
    eq(Q.projectVersionId, cat.version.id), gt(Q.expiresAt, o.maintenant), isNull(AP.id),
  )).orderBy(desc(Q.createdAt)).limit(10);
  const d = devisLignes.map((x) => x.q).find((q) => estDevisImage(q.lines));
  const devis: DevisImageVue | null = d ? {
    id: d.id, inputHash: d.inputHash, credits: d.maximumCredits, usdMicros: Number(d.maximumUsdMicros), expiresAt: d.expiresAt.toISOString(),
    qualification: qualifierDevis(d.lines), lignes: vueLignesDevis(d.lines),
  } : null;

  // Jobs de l'image du studio (toutes versions), les plus récents d'abord.
  const J = schema.studioJobs;
  const lignesJobs = (await db.select().from(J).where(and(eq(J.workspaceId, projet.workspaceId), eq(J.brandId, projet.brandId), eq(J.projectId, projet.id), idsCibles ? inArray(J.id, idsCibles) : undefined))
    .orderBy(desc(J.createdAt)).limit(idsCibles ? JOBS_MAX : 30)).filter((j) => estDevisImage(lireSnapshotJob(j.snapshot)?.lignes)).slice(0, JOBS_MAX);
  const idsMedias = lignesJobs.map((j) => (j.result as { assets?: Record<string, string> } | null)?.assets?.[OPERATION_IMAGE]).filter((x): x is string => estUuid(x));
  const S = schema.studioAssets;
  const medias = idsMedias.length
    ? await db.select().from(S).where(and(eq(S.workspaceId, projet.workspaceId), eq(S.brandId, projet.brandId), eq(S.projectId, projet.id), inArray(S.id, idsMedias), eq(S.storageState, 'stored')))
    : [];
  const jobs: JobImageVue[] = [];
  for (const j of lignesJobs) {
    const e = await etatJob(ctx, { jobId: j.id });
    if (!e.ok) continue;
    const idMedia = (j.result as { assets?: Record<string, string> } | null)?.assets?.[OPERATION_IMAGE];
    const m = medias.find((x) => x.id === idMedia);
    const rl = relectureDuJob(j);
    jobs.push({
      id: j.id, etat: e.vue.etat, libelleEtat: LIBELLES_ETAT_IMAGE[e.vue.etat], message: e.vue.message,
      raisonEchec: e.vue.etat === 'failed' ? raisonEchec(j.error) : null, annulable: e.vue.annulable, terminal: e.vue.terminal,
      qualite: e.vue.qualite,
      // Pub entière · un écart venu de la RELECTURE ne se dit pas « un composant manque ».
      libelleQualite: rl.relecture?.statut === 'a_reprendre' && e.vue.qualite === 'requires_review' ? 'À relire · la relecture demande de reprendre la pub' : libelleQualiteImage(e.vue.etat, e.vue.qualite),
      creditsReserves: e.vue.creditsReserves, creditsRendus: e.vue.creditsRendus,
      media: m ? { assetId: m.id, url: ROUTE_APERCU_MEDIA(m.id), largeur: m.width, hauteur: m.height } : null,
      creeLe: j.createdAt.toISOString(),
      ...rl,
    });
  }

  const ref = lireReferenceEpinglee(contenu.productRef);
  return {
    ok: true,
    vue: {
      projet: { id: projet.id }, version: { id: cat.version.id, n: cat.version.n }, modes,
      format: formatImageDuContenu(contenu), disponibilite, coutCompilationUsd: o.coutCompilationUsd, prix: prixImage(),
      enAttente, retenue: etat.consigne ? { ...vueConsigne(etat.consigne, cat.fichiers), verdict: etat.verdict } : null,
      devis, jobs, composantsObligatoires: ref ? [...ref.composantsObligatoires] : [],
      // R3 · la case « contrôle visuel » n'existe que si la vision peut s'exécuter ici.
      controleVision: { disponible: o.fournisseurTexte, borneParImageUsdMicros: borneControleVisionParImageMicros(modeleTexte()) },
      pubEntiere: vuePubEntiere(cat.brief, formatImageDuContenu(contenu)),
      peutRelire: aPermissionEspace(ctx.permissions, 'studio.propose'),
      logosAReimporter,
      style: etatStyleDuBrief(cat.brief, stylesPublics()),
    },
  };
}

/**
 * Les logos de la charte que ce visuel UTILISERAIT (liés au brief ou à une
 * consigne), à réimporter · aucun logo lié ⇒ aucune lecture ; un logo lié
 * sans empreinte ⇒ aucune requête ; sinon un `HEAD` par logo (le même que la
 * relecture de la consigne retenue, `verifier`), aux bornes de la fiche
 * (`VERIFICATION_LOGOS_RENDU`).
 */
async function logosAReimporterDuProjet(
  ctx: ContexteStudio, projet: { workspaceId: string; brandId: string },
  cat: { fichiers: ReadonlyMap<string, { provenance: string; libelle: string; url: string | null }> }, utilises: readonly string[], verifier: VerifierLogo,
): Promise<AnnonceLogosAReimporter | null> {
  const logos: LogoDuProjet[] = [];
  for (const id of new Set(utilises)) {
    const f = cat.fichiers.get(id);
    if (f?.provenance === 'logo' && f.url) logos.push({ assetId: id, url: f.url, libelle: f.libelle });
  }
  if (!logos.length) return null;
  const [m] = await db.select({ logoEmpreintes: schema.brands.logoEmpreintes }).from(schema.brands)
    .where(and(eq(schema.brands.id, projet.brandId), eq(schema.brands.workspaceId, projet.workspaceId))).limit(1);
  const bilan = await etatLogosCharte({ workspaceId: projet.workspaceId, logoUrl: null, logos: logos.map((l) => l.url), logoEmpreintes: m?.logoEmpreintes ?? null }, undefined, verifier);
  return annonceLogosAReimporter({ utilises: logos.map((l) => l.assetId), logos, bilan, brandId: projet.brandId, peutGerer: roleAtLeast(ctx.roleEspace, 'admin') });
}

/** Pub entière · le job a-t-il été produit en pub entière, et qu'a dit sa relecture ? */
function relectureDuJob(j: { snapshot: unknown; result: unknown }): Required<Pick<JobImageVue, 'pubEntiere' | 'relecture' | 'relectureAuDevis'>> {
  const snap = lireSnapshotJob(j.snapshot);
  const relectureAuDevis = controleVisionApprouve(snap?.lignes) !== null;
  const p = lireParametresImage(snap?.parametres);
  const pubEntiere = p.ok && !!p.parametres.pubEntiere;
  const v = pubEntiere ? lireVerdictRelecture((j.result as Record<string, unknown> | null)?.[CLE_RELECTURE_JOB]) : null;
  return { pubEntiere, relectureAuDevis, relecture: v ? { statut: v.statut, libelle: LIBELLES_RELECTURE[v.statut], raisons: [...v.raisons], nonVerifie: [...v.nonVerifie] } : null };
}

/** Pub entière · prix du moteur du mode, borne du contrôle et copie, avant tout clic. */
function vuePubEntiere(brief: Parameters<typeof pubEntiereDuBrief>[0], format: { largeur: number; hauteur: number }): NonNullable<VueParcoursImage['pubEntiere']> {
  const t = tarifPubEntiere(moteurRecommande('entiere'));
  const c = pubEntiereDuBrief(brief);
  return {
    prix: t.ok ? { credits: t.credits, usdMicros: t.usdMicros } : null, motif: t.motif, libelleMoteur: t.ok ? t.libelleMoteur : null,
    borneControleParImageUsdMicros: borneControleVisionParImageMicros(modeleTexte()) + borneControlePubMicros(CONTROLE_MODEL),
    copie: c.ok ? c.pub.copie : null, raisonSansCopie: c.ok ? null : c.raison, ecartes: c.ok ? c.ecartes : [],
    formatServi: phraseFormatServi(moteurRecommande('entiere'), format.largeur, format.hauteur),
  };
}

/** Devis de l'image du studio · lecture de la consigne d'abord (message clair), puis le devis L3. */
export async function devisImagePour(ctx: ContexteStudio, e: { projectId: unknown; controleVision?: unknown }, maintenant: Date = new Date()): Promise<Resultat<{ devis: DevisPresente }>> {
  // R3 · contrôle visuel coché par défaut ; `false` seulement s'il a été décoché.
  const d = await creerDevis(ctx, { projectId: e.projectId, operations: [OPERATION_IMAGE], variante: true, controleVision: e.controleVision === false ? false : undefined }, db, maintenant);
  if (!d.ok) {
    // Sans plan `s_image` (aucune consigne retenue), L3 répond « opération absente du plan » : on dit pourquoi.
    if (d.code === 'INVALID_SCHEMA' && d.violations?.some((v) => v.chemin === 'operations' && v.raison.startsWith('opérations absentes'))) {
      return erreurStudio('MISSING_REFERENCE', { traceId: ctx.traceId, message: 'Aucune consigne image retenue dans la version courante · compile la consigne puis retiens-la avant de demander un devis.' });
    }
    return d;
  }
  return { ok: true, devis: d.devis };
}

/** Approuver et lancer · refusé tant que le fournisseur d'images n'est pas branché (rien ne serait exécuté). */
export async function approuverImagePour(
  ctx: ContexteStudio,
  e: { quoteId: unknown; inputHash: unknown; creditsAnnonces: unknown; idempotencyKey: unknown },
  o: OptionsApprobation & { fournisseurImage: boolean },
): Promise<Resultat<{ job: JobPresente; deja: boolean }>> {
  if (!o.fournisseurImage) {
    return erreurStudio('UNSUPPORTED_CAPABILITY', { traceId: ctx.traceId, message: 'Le fournisseur d’images n’est pas branché sur ce serveur · rien n’a été approuvé ni débité.' });
  }
  return approuverEtMettreEnFile(ctx, e, o);
}

/**
 * Contrôle des composants obligatoires d'un média LIVRÉ par le parcours image
 * (job `completed`, statut `pending`). Le contrôle visuel n'est pas routé :
 * `null` ⇒ `requires_review`. Idempotent : déjà tranché ⇒ rendu tel quel.
 *
 * R6 · REPRISE depuis l'écran · un contrôle à l'issue INCERTAINE dont toutes
 * les lignes de dépense sont réconciliées avec la facture (R5) laisse le média
 * en `requires_review` ; le geste de l'écran passe alors par
 * `controlerSortieParVision`, qui reprend le SEUL contrôle approuvé (une
 * requête, exclusion mutuelle par le marqueur). La décision est celle du noyau
 * (`decisionControleVision`, relue par `refusControleVision`) : aucun refus
 * pour un média déjà tranché ne veut dire « reprise permise ».
 */
export async function controlerMediaPour(ctx: ContexteStudio, e: { jobId: unknown }, o: { medias?: ResolveurMediasTache; relecture?: DependancesVision['relecture'] } = {}): Promise<Resultat<{ qualite: StatutQualite }>> {
  const j = await lireJob(ctx, e.jobId);
  if (!j.ok) return j;
  if (!estDevisImage(lireSnapshotJob(j.job.snapshot)?.lignes)) return erreurStudio('NOT_FOUND', { traceId: ctx.traceId });
  if (j.job.state !== 'completed') return erreurStudio('INVARIANT_CONFLICT', { traceId: ctx.traceId, targetIds: [j.job.id], message: 'Le média n’est pas encore enregistré · attends la fin du job.' });
  // E2 · un contrôle précédent à l'issue INCERTAINE se dit (quoi réconcilier, comment), même tranché depuis.
  // R6 · aucun refus sur un média déjà tranché ⇒ c'est la reprise d'un incertain réconcilié.
  let reprise = false;
  if (lireMarqueurControleVision(j.job.result) !== null && j.job.qualityStatus !== 'pending') {
    const refus = await refusControleVision(ctx, j.job);
    if (refus && refus.code === 'PROVIDER_UNCERTAIN') return refus;
    reprise = refus === null && aPermissionEspace(ctx.permissions, 'studio.generate');
  }
  if (j.job.qualityStatus !== 'pending' && !reprise) return { ok: true, qualite: j.job.qualityStatus as StatutQualite };
  // R3 · contrôle visuel APPROUVÉ au devis ⇒ il s'exécute, dans sa borne ; sinon, aucun appel payant.
  // E2 · REPRISE : média livré, ligne approuvée, aucun contrôle fait ⇒ SEUL le contrôle manquant part (jamais
  // une génération ni un devis) ; engagé ailleurs, conclu ou incertain ⇒ refus nommé, aucun appel.
  if (controleVisionApprouve(lireSnapshotJob(j.job.snapshot)?.lignes) && aPermissionEspace(ctx.permissions, 'studio.generate')) {
    const v = await controlerSortieParVision(ctx, { jobId: j.job.id }, {
      adaptateur: adaptateurAnthropicGarde(), environnement: environnementPrompts(process.env),
      plafondAtteint: async () => (await spendStatus()).blocked, ...(o.medias ? { medias: o.medias } : {}), ...(o.relecture ? { relecture: o.relecture } : {}),
    });
    if (!v.ok) return v;
    return { ok: true, qualite: v.qualite };
  }
  const r = await controlerComposantsSortie(ctx, { jobId: j.job.id }, null);
  if (!r.ok) return r;
  return { ok: true, qualite: r.qualite };
}

