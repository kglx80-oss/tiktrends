import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { and, eq, inArray, isNull, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { marqueActiveResolue, marquesAccessibles, marquesALire, type MarquesALire } from '@tiktrends/core';

export const BRAND_COOKIE = 'tt_brand';

export interface BrandLite {
  id: string; name: string; logoUrl?: string | null; url?: string | null; category?: string | null;
  /** Empreintes des logos importés (`brands.logo_empreintes_json`) · lue avec la marque active seulement. */
  logoEmpreintes?: unknown;
}

export async function listBrands(workspaceId: string): Promise<BrandLite[]> {
  if (!db) return [];
  // `url` accompagne la liste · c'est d'elle que se tire la favicon de la marque
  // (avatar du sélecteur et du profil), sans réseau serveur ni stockage.
  return db.select({ id: schema.brands.id, name: schema.brands.name, logoUrl: schema.brands.logoUrl, url: schema.brands.url })
    .from(schema.brands).where(eq(schema.brands.workspaceId, workspaceId));
}

/**
 * Les deux lectures de la portée de marque · les marques de l'ESPACE (colonnes
 * de `BrandLite` comprises) et les restrictions de marque de l'utilisateur
 * (`studio_member_brand_scopes`). Mémorisées par rendu serveur (`cache` de
 * React, par espace et utilisateur) · `getActiveBrand` et `getPorteeMarques`
 * les partagent, la coquille, la page et les pastilles les relisent sans
 * requête de plus. Hors rendu (action, route) et sous vitest, `cache` n'est
 * qu'un passe-plat.
 */
const lireMarquesSession = cache(async (workspaceId: string, userId: string): Promise<{ espace: BrandLite[]; restrictions: string[] }> => {
  if (!db) return { espace: [], restrictions: [] };
  const R = schema.studioMemberBrandScopes;
  const [espace, restrictions] = await Promise.all([
    db.select({ id: schema.brands.id, name: schema.brands.name, logoUrl: schema.brands.logoUrl, url: schema.brands.url, category: schema.brands.category, logoEmpreintes: schema.brands.logoEmpreintes })
      .from(schema.brands).where(eq(schema.brands.workspaceId, workspaceId)),
    db.select({ id: R.brandId }).from(R).where(and(eq(R.workspaceId, workspaceId), eq(R.userId, userId))),
  ]);
  return { espace, restrictions: restrictions.map((r) => r.id) };
});

/**
 * Marque active, validée dans l'espace de la session et dans les droits de
 * l'utilisateur. null = aucune marque active (« Toutes les marques »).
 *
 * La règle est au noyau (`marqueActiveResolue`) · le cookie s'il désigne une
 * marque ACCESSIBLE (`marquesAccessibles` · marques de l'espace, restrictions
 * de marque comprises) ; SANS cookie, la seule marque accessible quand il n'y
 * en a qu'une ; sinon aucune (un cookie périmé ne se replie jamais sur une
 * autre marque). Résolue à la LECTURE, sans rien écrire · aucun cookie posé
 * ici (un composant serveur ne le peut pas, et la résolution suit l'état réel
 * · une deuxième marque créée, la marque n'est plus devinée).
 *
 * ATTENTION · null ne veut PAS dire « tout l'espace ». Un membre restreint sur
 * « Toutes les marques » ne lit que ses marques · une lecture qui filtre sur la
 * marque active, et sinon sur l'espace seul, passe par `getPorteeMarques`
 * (garde `restrictions-marque-porte`).
 */
export const getActiveBrand = cache(async (workspaceId: string, userId: string): Promise<BrandLite | null> => {
  if (!db) return null;
  const c = await cookies();
  const { espace, restrictions } = await lireMarquesSession(workspaceId, userId);
  const id = marqueActiveResolue({
    accessibles: marquesAccessibles({ marquesDuWorkspace: espace.map((b) => b.id), restrictionsMarque: restrictions }),
    cookie: c.get(BRAND_COOKIE)?.value,
  });
  return espace.find((b) => b.id === id) ?? null;
});

/** La portée de marque d'une lecture · la marque active, et les marques que la session a le droit de lire. */
export interface PorteeMarques {
  /** La marque active (`getActiveBrand`), ou null (« Toutes les marques »). */
  active: BrandLite | null;
  /** `marquesALire` (noyau) · `'toutes'` = aucun filtre de marque (membre sans restriction, sans marque active). */
  lisibles: MarquesALire;
  /** Les marques ACCESSIBLES de l'espace (`marquesAccessibles`), marque active ou non · le sélecteur, une marque reçue du client. */
  accessibles: string[];
  /**
   * Les marques qu'une ÉCRITURE de la session peut atteindre, marque active ou
   * non · `marquesALire` sans marque active · `'toutes'` pour un membre sans
   * restriction (aucun filtre, la requête d'avant), sinon ses marques
   * accessibles. Sert aux écritures qui, avec une marque active, visent déjà
   * toutes les marques de l'espace (suivre, ne plus suivre).
   */
  atteignables: MarquesALire;
}

/**
 * LA porte des lectures « marque active, sinon toutes les marques » hors
 * Studios. Les mêmes deux lectures que `getActiveBrand` (mémorisées, aucune
 * requête de plus dans un rendu qui lit déjà la marque active), la règle au
 * noyau (`marquesALire`). Un membre sans restriction obtient `'toutes'` · ses
 * requêtes restent celles d'avant (`filtreMarquesLisibles` ne pose rien).
 */
export const getPorteeMarques = cache(async (workspaceId: string, userId: string): Promise<PorteeMarques> => {
  const active = await getActiveBrand(workspaceId, userId);
  const { espace, restrictions } = await lireMarquesSession(workspaceId, userId);
  const marquesDuWorkspace = espace.map((b) => b.id);
  return {
    active,
    lisibles: marquesALire({ active: active?.id ?? null, marquesDuWorkspace, restrictionsMarque: restrictions }),
    accessibles: marquesAccessibles({ marquesDuWorkspace, restrictionsMarque: restrictions }),
    atteignables: marquesALire({ active: null, marquesDuWorkspace, restrictionsMarque: restrictions }),
  };
});

/**
 * Le filtre SQL des marques lisibles, sur une colonne `brand_id` · posé sur le
 * chemin SANS marque active (le chemin avec marque active garde son filtre).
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

/** La même règle, sur une ligne déjà lue · `brandId` nul = élément commun. */
export function ligneLisible(brandId: string | null, lisibles: MarquesALire, o: { communs: boolean }): boolean {
  if (lisibles === 'toutes') return true;
  if (brandId === null) return o.communs;
  return lisibles.includes(brandId);
}
