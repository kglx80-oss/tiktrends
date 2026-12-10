import 'server-only';
import { cache } from 'react';
import { and, eq, inArray, isNull, or, type AnyColumn, type SQL } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { marquesAtteignables, type MarquesALire } from '@tiktrends/core';

/**
 * LA porte des accès PAR IDENTIFIANT hors Studios (routes qui servent des
 * octets ou du texte, archive, actions qui écrivent une ligne désignée par
 * son id). La règle est au noyau (`marquesAtteignables`, `objetAtteignable`) ·
 * aucune restriction = `'toutes'` (aucun filtre, la requête d'avant), sinon
 * les marques accessibles · les objets communs restent atteignables. La
 * marque active n'y entre pas (elle choisit ce que l'écran liste).
 *
 * Une lecture pour un membre sans restriction (ses restrictions, vides · la
 * règle ne lit alors pas les marques de l'espace), deux pour un membre
 * restreint. Mémorisée par rendu (`cache`), un passe-plat hors rendu.
 */
export const getMarquesAtteignables = cache(async (workspaceId: string, userId: string): Promise<MarquesALire> => {
  if (!db) return [];
  const R = schema.studioMemberBrandScopes;
  const restrictions = (await db.select({ id: R.brandId }).from(R).where(and(eq(R.workspaceId, workspaceId), eq(R.userId, userId)))).map((r) => r.id);
  const marquesDuWorkspace = restrictions.length
    ? (await db.select({ id: schema.brands.id }).from(schema.brands).where(eq(schema.brands.workspaceId, workspaceId))).map((b) => b.id)
    : [];
  return marquesAtteignables({ marquesDuWorkspace, restrictionsMarque: restrictions });
});

/**
 * Le filtre SQL des objets atteignables, sur une colonne `brand_id` qui
 * admet les objets COMMUNS (nulle) · `'toutes'` → `undefined` (`and()`
 * l'ignore, la requête est celle d'avant) ; une liste → la marque dans la
 * liste, ou commune ; une liste vide → les communs seuls. Une ligne écartée
 * ici n'est pas trouvée · la réponse est celle d'un id inconnu.
 */
export function filtreAtteignables(colonne: AnyColumn, atteignables: MarquesALire): SQL | undefined {
  if (atteignables === 'toutes') return undefined;
  if (atteignables.length === 0) return isNull(colonne);
  return or(inArray(colonne, atteignables), isNull(colonne));
}
