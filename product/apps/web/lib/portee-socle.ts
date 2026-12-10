import 'server-only';
import { cache } from 'react';
import { and, eq, inArray, isNull, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import type { MarquesALire } from '@tiktrends/core';

/**
 * Le socle de la portée de marque côté web · LES deux lectures de session
 * (marques de l'espace, restrictions de marque) et LE seul filtre SQL / LE
 * seul test de ligne. Deux portes s'en servent · `lib/brands.ts` (marque
 * active, `getPorteeMarques`) et `lib/portee-identifiant.ts` (accès par
 * identifiant, `getMarquesAtteignables`). Les règles sont au noyau
 * (`marquesALire`, `marquesAtteignables`, `objetAtteignable`).
 *
 * Module à part, et non dans `brands.ts` · beaucoup de tests remplacent
 * `lib/brands` par un mock partiel (`getActiveBrand` seul) · les routes et
 * actions d'accès par identifiant qu'ils traversent lisent ici, jamais à
 * travers ce mock.
 *
 * Lectures mémorisées par rendu serveur (`cache` de React) · la coquille, la
 * page et les pastilles les relisent sans requête de plus. Hors rendu (action,
 * route) et sous vitest, `cache` n'est qu'un passe-plat. Sans base, elles
 * rendent des listes vides · la décision OUVERT / FERMÉ revient à la porte
 * (`getMarquesAtteignables` · fermé).
 */

export interface BrandLite {
  id: string; name: string; logoUrl?: string | null; url?: string | null; category?: string | null;
  /** Empreintes des logos importés (`brands.logo_empreintes_json`) · lue avec la marque active seulement. */
  logoEmpreintes?: unknown;
}

/** Les marques de l'ESPACE, colonnes de `BrandLite` comprises. */
export const lireMarquesEspace = cache(async (workspaceId: string): Promise<BrandLite[]> => {
  if (!db) return [];
  return db.select({ id: schema.brands.id, name: schema.brands.name, logoUrl: schema.brands.logoUrl, url: schema.brands.url, category: schema.brands.category, logoEmpreintes: schema.brands.logoEmpreintes })
    .from(schema.brands).where(eq(schema.brands.workspaceId, workspaceId));
});

/** Les restrictions de marque de l'utilisateur (`studio_member_brand_scopes`) · vide = aucune restriction. */
export const lireRestrictionsMarque = cache(async (workspaceId: string, userId: string): Promise<string[]> => {
  if (!db) return [];
  const R = schema.studioMemberBrandScopes;
  return (await db.select({ id: R.brandId }).from(R).where(and(eq(R.workspaceId, workspaceId), eq(R.userId, userId)))).map((r) => r.id);
});

/** Les deux lectures ensemble · marque active et portée des listes. */
export async function lireMarquesSession(workspaceId: string, userId: string): Promise<{ espace: BrandLite[]; restrictions: string[] }> {
  const [espace, restrictions] = await Promise.all([lireMarquesEspace(workspaceId), lireRestrictionsMarque(workspaceId, userId)]);
  return { espace, restrictions };
}

/**
 * Le filtre SQL des marques lisibles (ou atteignables), sur une colonne
 * `brand_id` · posé sur le chemin SANS marque active (le chemin avec marque
 * active garde son filtre).
 *
 *  · `'toutes'` → `undefined` · `and()` l'ignore, la requête est celle d'avant ;
 *  · une liste → la marque dans la liste ; `communs` · les lignes sans marque
 *    (éléments communs à l'espace) restent visibles, comme aujourd'hui ;
 *  · une liste VIDE → rien d'une marque (les communs seuls si `communs`).
 */
export function filtreMarquesLisibles(colonne: AnyColumn, lisibles: MarquesALire, o: { communs: boolean }): SQL | undefined {
  if (lisibles === 'toutes') return undefined;
  if (lisibles.length === 0) return o.communs ? isNull(colonne) : sql`false`;
  return o.communs ? or(inArray(colonne, lisibles), isNull(colonne)) : inArray(colonne, lisibles);
}

/**
 * La même règle, sur une ligne déjà lue · `brandId` nul = élément commun. Le
 * même verdict que `objetAtteignable` (noyau) pour toute ligne lue en base
 * (`null` ou un id), mais FERMÉ sur une valeur absente · `undefined` n'est pas
 * une ligne commune, il n'est lisible que sans aucun filtre (`'toutes'`),
 * communs ou non. Table complète fixée par `atteignables-une-regle`.
 */
export function ligneLisible(brandId: string | null, lisibles: MarquesALire, o: { communs: boolean }): boolean {
  if (lisibles === 'toutes') return true;
  if (brandId === null) return o.communs;
  return lisibles.includes(brandId);
}
