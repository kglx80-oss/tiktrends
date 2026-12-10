'use server';

import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import {
  validerNomDossier, estDroitAsset, validerTagCouleur, validerSelectionTag, validerSelectionFichiers, validerDroitSelection, type CleTagCouleur, type DossierPlat, type DroitAsset,
  estIdDossier, validerRenommageDossier, validerDeplacementDossier, validerDeplacementDossiers, REFUS_DOSSIER, objetAtteignable, type MarquesALire,
} from '@tiktrends/core';
import { getSession } from '../../lib/auth';
import { GUARD } from '../../lib/guard-error';
import { refusEcritureBibliotheque, TEXTE_REFUS_BIBLIOTHEQUE } from '../../lib/bibliotheque-acces';
import { filtreAtteignables, getMarquesAtteignables } from '../../lib/portee-identifiant';

/**
 * Bibliothèque V5 · actions des DOSSIERS et des DROITS (fondation PR-1, sans UI).
 *
 * MÊME garde que le reste de la Bibliothèque · `refusEcritureBibliotheque`
 * (rôle ET offre, `lib/bibliotheque-acces.ts`), appliquée AVANT toute lecture ou
 * écriture : une action serveur reste appelable directement, l'écran caché ne
 * protège rien. Refus neutre, qui ne dépend jamais de l'objet visé.
 *
 * Portée · `workspaceId` est la frontière DURE : tout filtre et tout write la
 * porte. Un dossier `locked` (système, ex. « Photos produit ») est refusé à
 * la suppression, au renommage et au déplacement. Aucune dépense IA ici. Le
 * renommage et le déplacement (menu « … » d'un dossier de la Bibliothèque
 * Spatiale) ont leur garde et leurs règles au noyau.
 *
 * Les RÈGLES (nom valide, renommage, déplacement sans cycle, droit valide, tag de couleur du
 * catalogue) vivent au noyau (`bibliotheque-dossiers.ts`,
 * `spatial/bibliotheque/tags-couleur.ts`), testées à part · jamais réécrites ici.
 *
 * Le test `securite-bibliotheque-dossiers` énumère les exports de ce fichier et
 * refuse tout export qui n'est pas une action gardée · un oubli le fait tomber.
 *
 * Restrictions de marque · chaque dossier ou fichier désigné par IDENTIFIANT
 * doit être ATTEIGNABLE par la session (`getMarquesAtteignables`, règle au
 * noyau `marquesAtteignables` / `objetAtteignable`) · hors portée, il n'est
 * pas trouvé et la réponse est celle d'un id inconnu. Une marque reçue du
 * client à la création aussi. Un membre sans restriction · aucun filtre, la
 * requête d'avant ; les éléments communs restent atteignables.
 */

type SessionBiblio = NonNullable<Awaited<ReturnType<typeof getSession>>>;

async function gardeEcriture(): Promise<{ s: SessionBiblio } | { error: string }> {
  const s = await getSession();
  if (!s || !db) return { error: GUARD.session() };
  const refus = refusEcritureBibliotheque(s);
  if (refus) return { error: TEXTE_REFUS_BIBLIOTHEQUE[refus] };
  return { s };
}

/** Les dossiers VIVANTS de l'espace (corbeille exclue), en forme plate pour le noyau. */
async function dossiersVivants(workspaceId: string): Promise<DossierPlat[]> {
  if (!db) return [];
  const rows = await db.select({
    id: schema.libraryFolders.id, parentId: schema.libraryFolders.parentId,
    name: schema.libraryFolders.name, brandId: schema.libraryFolders.brandId,
    locked: schema.libraryFolders.locked,
  }).from(schema.libraryFolders)
    .where(and(eq(schema.libraryFolders.workspaceId, workspaceId), isNull(schema.libraryFolders.deletedAt)));
  return rows;
}

/** Les marques que la session atteint par identifiant · `'toutes'` pour un membre sans restriction. */
const atteignablesDe = (s: SessionBiblio): Promise<MarquesALire> => getMarquesAtteignables(s.workspaceId, s.user.id);

/** Un dossier vivant de l'espace, ATTEIGNABLE par la session, par id · null si absent, d'un autre espace, en corbeille ou hors portée. */
async function lireDossier(s: SessionBiblio, id: unknown) {
  if (!db || typeof id !== 'string' || !id) return null;
  const F = schema.libraryFolders;
  const [row] = await db.select().from(F)
    .where(and(eq(F.id, id), eq(F.workspaceId, s.workspaceId), isNull(F.deletedAt), filtreAtteignables(F.brandId, await atteignablesDe(s))))
    .limit(1);
  return row ?? null;
}

/** Les ids du sous-arbre VIVANT à partir de `racine` (racine comprise). */
function sousArbre(dossiers: ReadonlyArray<{ id: string; parentId: string | null }>, racine: string): string[] {
  const enfantsPar = new Map<string | null, string[]>();
  for (const d of dossiers) {
    const l = enfantsPar.get(d.parentId) ?? [];
    l.push(d.id);
    enfantsPar.set(d.parentId, l);
  }
  const out: string[] = [];
  const pile = [racine];
  const vus = new Set<string>();
  while (pile.length) {
    const id = pile.pop()!;
    if (vus.has(id)) continue; // garde-fou (données incohérentes) · pas de boucle
    vus.add(id);
    out.push(id);
    for (const e of enfantsPar.get(id) ?? []) pile.push(e);
  }
  return out;
}

/** Crée un dossier (racine, ou sous un parent vivant). Sous un parent, hérite de sa marque. */
export async function creerDossierAction(input: { nom: string; parentId?: string | null; brandId?: string | null }): Promise<{ ok?: true; id?: string; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const nomV = validerNomDossier(input?.nom);
  if (!nomV.ok) return { error: nomV.raison };

  // Marque : sous un parent, on hérite de SA marque (un sous-arbre reste dans
  // une seule marque). À la racine, marque explicite (validée dans l'espace) ou
  // null (commun à l'espace, comme `assets.brandId`).
  let brandId: string | null = null;
  if (input?.parentId != null) {
    const parent = await lireDossier(s, input.parentId);
    if (!parent) return { error: 'Dossier parent introuvable.' };
    brandId = parent.brandId;
  } else if (input?.brandId != null) {
    const [b] = await db.select({ id: schema.brands.id }).from(schema.brands)
      .where(and(eq(schema.brands.id, input.brandId), eq(schema.brands.workspaceId, s.workspaceId))).limit(1);
    // Une marque que la session n'atteint pas (restriction de marque) · la phrase d'une marque inconnue.
    if (!b || !objetAtteignable(b.id, await atteignablesDe(s))) return { error: 'Marque introuvable dans cet espace.' };
    brandId = input.brandId;
  }

  const [row] = await db.insert(schema.libraryFolders).values({
    workspaceId: s.workspaceId, brandId, parentId: input?.parentId ?? null, name: nomV.nom,
  }).returning({ id: schema.libraryFolders.id });
  return { ok: true, id: row!.id };
}

/**
 * RENOMME un dossier vivant de l'espace (menu « … » · « Renommer »). Même garde
 * d'écriture, AVANT toute lecture. L'identifiant doit être celui d'un dossier
 * réel (un dossier virtuel · racine, projet Studios · reçoit la phrase d'un
 * inconnu, comme un dossier d'un autre espace ou en corbeille). La règle
 * (`validerRenommageDossier` · dossier système refusé, nom de la création)
 * vit au noyau. Seuls `name` et `updated_at` changent.
 */
export async function renommerDossierAction(input: { id: string; nom: string }): Promise<{ ok?: true; nom?: string; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const dossier = estIdDossier(input?.id) ? await lireDossier(s, input.id) : null;
  const v = validerRenommageDossier(dossier, input?.nom);
  if (!v.ok) return { error: v.raison };

  const F = schema.libraryFolders;
  const maj = await db.update(F).set({ name: v.nom, updatedAt: new Date() })
    .where(and(eq(F.id, dossier!.id), eq(F.workspaceId, s.workspaceId), isNull(F.deletedAt), eq(F.locked, false)))
    .returning({ id: F.id });
  if (!maj.length) return { error: REFUS_DOSSIER.introuvable };
  return { ok: true, nom: v.nom };
}

/** Levée DANS la transaction du déplacement pour l'annuler · porte la phrase du refus. */
class DeplacementRefuse extends Error {}

/**
 * DÉPLACE un dossier vivant de l'espace sous un autre (ou à la racine avec
 * `parentId: null`) · menu « … » · « Déplacer vers… ». Même garde d'écriture,
 * AVANT toute lecture. Dans UNE transaction · l'arborescence VIVANTE de
 * l'espace est relue en base (lignes verrouillées), la règle du noyau
 * (`validerDeplacementDossier` · système, soi-même, destination introuvable,
 * en corbeille ou d'un autre espace, descendant · cycle, autre marque) la juge,
 * puis seul `parent_id` change. Un refus n'écrit rien.
 */
export async function deplacerDossierAction(input: { id: string; parentId: string | null }): Promise<{ ok?: true; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  if (!estIdDossier(input?.id)) return { error: REFUS_DOSSIER.introuvable };
  const parentId = input?.parentId ?? null;
  if (parentId !== null && !estIdDossier(parentId)) return { error: REFUS_DOSSIER.destinationIntrouvable };

  const F = schema.libraryFolders;
  const atteignables = await atteignablesDe(s);
  try {
    await db.transaction(async (tx) => {
      // L'arbre ENTIER (un cycle se voit à travers tous les dossiers) · ceux hors portée marqués, refusés comme inconnus (noyau).
      const vivants: DossierPlat[] = (await tx.select({ id: F.id, parentId: F.parentId, name: F.name, brandId: F.brandId, locked: F.locked })
        .from(F).where(and(eq(F.workspaceId, s.workspaceId), isNull(F.deletedAt))).for('update'))
        .map((d) => ({ ...d, horsPortee: !objetAtteignable(d.brandId, atteignables) }));
      // Les identifiants arrivent du navigateur · la casse ne change pas l'UUID.
      const id = input.id.toLowerCase();
      const dest = parentId?.toLowerCase() ?? null;
      const v = validerDeplacementDossier(vivants, id, dest);
      if (!v.ok) throw new DeplacementRefuse(v.raison);
      const maj = await tx.update(F).set({ parentId: dest, updatedAt: new Date() })
        .where(and(eq(F.id, id), eq(F.workspaceId, s.workspaceId), isNull(F.deletedAt)))
        .returning({ id: F.id });
      if (maj.length !== 1) throw new DeplacementRefuse(REFUS_DOSSIER.introuvable);
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof DeplacementRefuse) return { error: e.message };
    throw e;
  }
}

/**
 * DÉPLACE PLUSIEURS dossiers vivants de l'espace sous un même dossier (ou à la
 * racine avec `parentId: null`) · « Déplacer vers… » de la barre de sélection.
 * Même garde d'écriture, AVANT toute lecture. Dans UNE transaction ·
 * l'arborescence VIVANTE de l'espace est relue en base (lignes verrouillées),
 * la règle du noyau (`validerDeplacementDossiers` · des UUID, dédoublonnés, au
 * plus `TAG_SELECTION_MAX` ; la destination hors de la sélection ; la règle
 * unitaire pour CHACUN · système, introuvable, descendant · cycle, autre
 * marque ; ENTRE EUX · aucun dossier sélectionné dans un autre) la juge sur
 * l'arbre AVANT le déplacement, puis UNE mise à jour pose `parent_id`.
 *
 * TOUT OU RIEN · un refus de la règle, ou une mise à jour qui ne touche pas
 * EXACTEMENT chaque dossier demandé, annule la transaction · rien n'est écrit.
 */
export async function deplacerDossiersAction(input: { ids: string[]; parentId: string | null }): Promise<{ ok?: true; n?: number; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const parentId = input?.parentId ?? null;
  if (parentId !== null && !estIdDossier(parentId)) return { error: REFUS_DOSSIER.destinationIntrouvable };

  const F = schema.libraryFolders;
  const atteignables = await atteignablesDe(s);
  try {
    const n = await db.transaction(async (tx) => {
      // L'arbre ENTIER (un cycle se voit à travers tous les dossiers) · ceux hors portée marqués, refusés comme inconnus (noyau).
      const vivants: DossierPlat[] = (await tx.select({ id: F.id, parentId: F.parentId, name: F.name, brandId: F.brandId, locked: F.locked })
        .from(F).where(and(eq(F.workspaceId, s.workspaceId), isNull(F.deletedAt))).for('update'))
        .map((d) => ({ ...d, horsPortee: !objetAtteignable(d.brandId, atteignables) }));
      const dest = parentId?.toLowerCase() ?? null;
      const v = validerDeplacementDossiers(vivants, input?.ids, dest);
      if (!v.ok) throw new DeplacementRefuse(v.raison);
      const maj = await tx.update(F).set({ parentId: dest, updatedAt: new Date() })
        .where(and(eq(F.workspaceId, s.workspaceId), inArray(F.id, v.ids), isNull(F.deletedAt), eq(F.locked, false)))
        .returning({ id: F.id });
      if (maj.length !== v.ids.length) throw new DeplacementRefuse(REFUS_DOSSIER.selectionIntrouvable);
      return maj.length;
    });
    return { ok: true, n };
  } catch (e) {
    if (e instanceof DeplacementRefuse) return { error: e.message };
    throw e;
  }
}

/** Met un dossier et son sous-arbre à la CORBEILLE (réversible). Refuse un dossier système. */
export async function supprimerDossierAction(input: { id: string }): Promise<{ ok?: true; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const dossier = await lireDossier(s, input?.id);
  if (!dossier) return { error: 'Dossier introuvable.' };
  if (dossier.locked) return { error: 'Ce dossier système ne peut pas être supprimé.' };

  const liste = await dossiersVivants(s.workspaceId);
  const ids = sousArbre(liste, dossier.id);
  await db.update(schema.libraryFolders).set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.libraryFolders.workspaceId, s.workspaceId), inArray(schema.libraryFolders.id, ids)));
  return { ok: true };
}

/** Restaure un dossier de la corbeille (et le sous-arbre mis en corbeille avec lui). */
export async function restaurerDossierAction(input: { id: string }): Promise<{ ok?: true; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  if (typeof input?.id !== 'string' || !input.id) return { error: 'Dossier introuvable.' };
  // Dossier en corbeille de CET espace.
  const [dossier] = await db.select().from(schema.libraryFolders)
    .where(and(eq(schema.libraryFolders.id, input.id), eq(schema.libraryFolders.workspaceId, s.workspaceId), filtreAtteignables(schema.libraryFolders.brandId, await atteignablesDe(s)))).limit(1);
  if (!dossier || dossier.deletedAt == null) return { error: 'Dossier introuvable dans la corbeille.' };

  // Restaure ce dossier et ses descendants en corbeille (chaîne par parentId).
  const tous = await db.select({ id: schema.libraryFolders.id, parentId: schema.libraryFolders.parentId })
    .from(schema.libraryFolders).where(eq(schema.libraryFolders.workspaceId, s.workspaceId));
  const ids = sousArbre(tous, dossier.id);
  await db.update(schema.libraryFolders).set({ deletedAt: null, updatedAt: new Date() })
    .where(and(eq(schema.libraryFolders.workspaceId, s.workspaceId), inArray(schema.libraryFolders.id, ids)));
  return { ok: true };
}

/** Range un asset dans un dossier (ou l'en sort avec `folderId: null`). */
export async function affecterAssetDossierAction(input: { assetId: string; folderId: string | null }): Promise<{ ok?: true; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  if (typeof input?.assetId !== 'string' || !input.assetId) return { error: 'Asset introuvable.' };
  const folderId = input?.folderId ?? null;
  if (folderId != null) {
    const dossier = await lireDossier(s, folderId);
    if (!dossier) return { error: 'Dossier de destination introuvable.' };
  }

  const maj = await db.update(schema.assets).set({ folderId })
    .where(and(eq(schema.assets.id, input.assetId), eq(schema.assets.workspaceId, s.workspaceId), filtreAtteignables(schema.assets.brandId, await atteignablesDe(s))))
    .returning({ id: schema.assets.id });
  if (!maj.length) return { error: 'Asset introuvable.' };
  return { ok: true };
}

/** Définit (ou efface avec `droit: null`) le droit d'usage d'un asset. */
export async function definirDroitsAssetAction(input: { assetId: string; droit: DroitAsset | null }): Promise<{ ok?: true; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  if (typeof input?.assetId !== 'string' || !input.assetId) return { error: 'Asset introuvable.' };
  const droit = input?.droit ?? null;
  if (droit != null && !estDroitAsset(droit)) return { error: 'Droit d’usage inconnu.' };

  const maj = await db.update(schema.assets).set({ rights: droit })
    .where(and(eq(schema.assets.id, input.assetId), eq(schema.assets.workspaceId, s.workspaceId), filtreAtteignables(schema.assets.brandId, await atteignablesDe(s))))
    .returning({ id: schema.assets.id });
  if (!maj.length) return { error: 'Asset introuvable.' };
  return { ok: true };
}

/**
 * Pose (ou retire avec `tag: null`) le TAG DE COULEUR d'un dossier vivant de
 * l'espace (maquette · bouton « Tag de couleur » d'une carte). La clé est
 * validée au noyau (`validerTagCouleur`) AVANT toute lecture · la base la borne
 * aussi (CHECK `library_folders_color_tag_ck`). Un dossier système (verrouillé)
 * se tague · le tag ne détruit rien. Un dossier d'un autre espace, en corbeille
 * ou inconnu reçoit la même réponse.
 */
export async function definirTagDossierAction(input: { id: string; tag: CleTagCouleur | null }): Promise<{ ok?: true; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const v = validerTagCouleur(input?.tag);
  if (!v.ok) return { error: v.raison };
  const dossier = await lireDossier(s, input?.id);
  if (!dossier) return { error: 'Dossier introuvable.' };

  await db.update(schema.libraryFolders).set({ colorTag: v.tag, updatedAt: new Date() })
    .where(and(eq(schema.libraryFolders.id, dossier.id), eq(schema.libraryFolders.workspaceId, s.workspaceId)));
  return { ok: true };
}

/** Levée DANS la transaction pour l'annuler · jamais sortie de ce fichier. */
class SelectionIncomplete extends Error {}

/**
 * Pose (ou retire avec `tag: null`) le TAG DE COULEUR de plusieurs dossiers
 * d'un coup · la barre de sélection de la Bibliothèque. Même garde d'écriture
 * que le geste unitaire, AVANT toute lecture. La liste est validée au noyau
 * (`validerSelectionTag` · des UUID, dédoublonnés, au plus `TAG_SELECTION_MAX`)
 * et le tag aussi.
 *
 * TOUT OU RIEN · une seule mise à jour, dans une transaction, bornée à
 * l'espace de la session et aux dossiers vivants · si elle ne touche pas
 * EXACTEMENT chaque identifiant demandé (un dossier d'un autre espace, en
 * corbeille ou inconnu), la transaction est annulée et rien n'est écrit. La
 * réponse ne dit pas lequel · un identifiant étranger reçoit la même phrase
 * qu'un inconnu.
 */
export async function definirTagDossiersAction(input: { ids: string[]; tag: CleTagCouleur | null }): Promise<{ ok?: true; n?: number; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const v = validerSelectionTag(input?.ids, input?.tag);
  if (!v.ok) return { error: v.raison };

  const F = schema.libraryFolders;
  const atteignables = filtreAtteignables(F.brandId, await atteignablesDe(s));
  try {
    const n = await db.transaction(async (tx) => {
      const maj = await tx.update(F).set({ colorTag: v.tag, updatedAt: new Date() })
        .where(and(eq(F.workspaceId, s.workspaceId), inArray(F.id, v.ids), isNull(F.deletedAt), atteignables))
        .returning({ id: F.id });
      if (maj.length !== v.ids.length) throw new SelectionIncomplete();
      return maj.length;
    });
    return { ok: true, n };
  } catch (e) {
    if (e instanceof SelectionIncomplete) return { error: 'Un dossier de la sélection est introuvable · rien n’a été tagué.' };
    throw e;
  }
}

/** La phrase d'une sélection de FICHIERS dont un identifiant n'est pas de l'espace · la même qu'un inconnu. */
const FICHIER_INTROUVABLE = 'Un fichier de la sélection est introuvable · rien n’a été modifié.';

/**
 * Range PLUSIEURS fichiers d'un coup dans un dossier (ou les sort avec
 * `folderId: null`) · « Déplacer vers… » de la barre de sélection. Même garde
 * d'écriture que le geste unitaire (`affecterAssetDossierAction`), AVANT toute
 * lecture ; la liste est validée au noyau (`validerSelectionFichiers` · des
 * UUID, dédoublonnés, au plus `TAG_SELECTION_MAX`) ; la destination est un
 * dossier vivant de l'espace.
 *
 * TOUT OU RIEN · une seule mise à jour, dans une transaction, bornée à
 * l'espace de la session (même portée que les gestes unitaires) · si elle ne touche pas
 * EXACTEMENT chaque identifiant demandé (un fichier d'un autre espace, une
 * sortie Studios, un identifiant inconnu), la transaction est annulée et rien
 * n'est écrit. Aucune suppression · seul `folder_id` change.
 */
export async function affecterAssetsDossierAction(input: { ids: string[]; folderId: string | null }): Promise<{ ok?: true; n?: number; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const v = validerSelectionFichiers(input?.ids);
  if (!v.ok) return { error: v.raison };
  const folderId = input?.folderId ?? null;
  if (folderId != null && !(await lireDossier(s, folderId))) return { error: 'Dossier de destination introuvable.' };

  const A = schema.assets;
  const atteignables = filtreAtteignables(A.brandId, await atteignablesDe(s));
  try {
    const n = await db.transaction(async (tx) => {
      const maj = await tx.update(A).set({ folderId })
        .where(and(eq(A.workspaceId, s.workspaceId), inArray(A.id, v.ids), atteignables))
        .returning({ id: A.id });
      if (maj.length !== v.ids.length) throw new SelectionIncomplete();
      return maj.length;
    });
    return { ok: true, n };
  } catch (e) {
    if (e instanceof SelectionIncomplete) return { error: FICHIER_INTROUVABLE };
    throw e;
  }
}

/**
 * Définit (ou efface avec `droit: null`) le droit d'usage de PLUSIEURS fichiers
 * d'un coup · « Droits d'usage » de la barre de sélection. Même garde et même
 * catalogue que le geste unitaire (`definirDroitsAssetAction`) · le droit est
 * validé au noyau (`validerDroitSelection`), la base le borne aussi (CHECK).
 * TOUT OU RIEN, comme `affecterAssetsDossierAction`.
 */
export async function definirDroitsAssetsAction(input: { ids: string[]; droit: DroitAsset | null }): Promise<{ ok?: true; n?: number; error?: string }> {
  const g = await gardeEcriture();
  if ('error' in g) return { error: g.error };
  const { s } = g;
  if (!db) return { error: GUARD.session() };

  const v = validerDroitSelection(input?.ids, input?.droit);
  if (!v.ok) return { error: v.raison };

  const A = schema.assets;
  const atteignables = filtreAtteignables(A.brandId, await atteignablesDe(s));
  try {
    const n = await db.transaction(async (tx) => {
      const maj = await tx.update(A).set({ rights: v.droit })
        .where(and(eq(A.workspaceId, s.workspaceId), inArray(A.id, v.ids), atteignables))
        .returning({ id: A.id });
      if (maj.length !== v.ids.length) throw new SelectionIncomplete();
      return maj.length;
    });
    return { ok: true, n };
  } catch (e) {
    if (e instanceof SelectionIncomplete) return { error: FICHIER_INTROUVABLE };
    throw e;
  }
}
