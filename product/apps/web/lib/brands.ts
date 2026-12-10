import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { marqueActiveResolue, marquesAccessibles, marquesALire, type MarquesALire } from '@tiktrends/core';
import { lireMarquesSession, type BrandLite } from './portee-socle';
import { atteignablesDepuis } from './portee-identifiant';

// Le filtre SQL et le test de ligne vivent au socle (`portee-socle`) · un seul
// de chaque, partagé avec l'accès par identifiant. Réexportés ici, leurs
// appelants historiques n'ont pas bougé.
export { filtreMarquesLisibles, ligneLisible } from './portee-socle';
export type { BrandLite } from './portee-socle';

export const BRAND_COOKIE = 'tt_brand';

export async function listBrands(workspaceId: string): Promise<BrandLite[]> {
  if (!db) return [];
  // `url` accompagne la liste · c'est d'elle que se tire la favicon de la marque
  // (avatar du sélecteur et du profil), sans réseau serveur ni stockage.
  return db.select({ id: schema.brands.id, name: schema.brands.name, logoUrl: schema.brands.logoUrl, url: schema.brands.url })
    .from(schema.brands).where(eq(schema.brands.workspaceId, workspaceId));
}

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
   * non · `atteignablesDepuis` (`lib/portee-identifiant.ts`, règle au noyau
   * `marquesAtteignables`) sur les lectures déjà faites, le MÊME calcul que
   * `getMarquesAtteignables` (accès par identifiant), sans requête de plus ·
   * `'toutes'` pour un membre sans restriction (aucun filtre, la requête
   * d'avant), sinon ses marques accessibles ; sans base, `[]` (fermé). Sert
   * aux écritures qui, avec une marque active, visent déjà toutes les marques
   * de l'espace (suivre, ne plus suivre · elles refusent sans base avant de la
   * lire).
   */
  atteignables: MarquesALire;
}

/**
 * LA porte des lectures « marque active, sinon toutes les marques » hors
 * Studios. Les mêmes deux lectures que `getActiveBrand` (mémorisées, aucune
 * requête de plus dans un rendu qui lit déjà la marque active), la règle au
 * noyau (`marquesALire`). Un membre sans restriction obtient `'toutes'` · ses
 * requêtes restent celles d'avant (`filtreMarquesLisibles` ne pose rien).
 *
 * Sans base, `lisibles` reste `'toutes'` (les lectures rendent des listes
 * vides, les listes de dev n'en sont pas changées) · seul `atteignables` est
 * fermé, comme tout accès par identifiant.
 */
export const getPorteeMarques = cache(async (workspaceId: string, userId: string): Promise<PorteeMarques> => {
  const active = await getActiveBrand(workspaceId, userId);
  const { espace, restrictions } = await lireMarquesSession(workspaceId, userId);
  const marquesDuWorkspace = espace.map((b) => b.id);
  return {
    active,
    lisibles: marquesALire({ active: active?.id ?? null, marquesDuWorkspace, restrictionsMarque: restrictions }),
    accessibles: marquesAccessibles({ marquesDuWorkspace, restrictionsMarque: restrictions }),
    atteignables: atteignablesDepuis({ espace, restrictions }),
  };
});
