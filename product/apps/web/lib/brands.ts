import 'server-only';
import { cookies } from 'next/headers';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { marqueActiveResolue, marquesAccessibles } from '@tiktrends/core';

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
 * Marque active, validée dans l'espace de la session et dans les droits de
 * l'utilisateur. null = aucune marque active (« Toutes les marques »).
 *
 * La règle est au noyau (`marqueActiveResolue`) · le cookie s'il désigne une
 * marque ACCESSIBLE (`marquesAccessibles` · marques de l'espace, restrictions
 * de marque comprises), sinon la seule marque accessible quand il n'y en a
 * qu'une, sinon aucune. Résolue à la LECTURE, sans rien écrire · aucun cookie
 * posé ici (un composant serveur ne le peut pas, et la résolution suit l'état
 * réel · une deuxième marque créée, la marque n'est plus devinée).
 */
export async function getActiveBrand(workspaceId: string, userId: string): Promise<BrandLite | null> {
  if (!db) return null;
  const c = await cookies();
  const R = schema.studioMemberBrandScopes;
  const [espace, restrictions] = await Promise.all([
    db.select({ id: schema.brands.id }).from(schema.brands).where(eq(schema.brands.workspaceId, workspaceId)),
    db.select({ id: R.brandId }).from(R).where(and(eq(R.workspaceId, workspaceId), eq(R.userId, userId))),
  ]);
  const id = marqueActiveResolue({
    accessibles: marquesAccessibles({ marquesDuWorkspace: espace.map((b) => b.id), restrictionsMarque: restrictions.map((r) => r.id) }),
    cookie: c.get(BRAND_COOKIE)?.value,
  });
  if (!id) return null;
  const [b] = await db.select({ id: schema.brands.id, name: schema.brands.name, logoUrl: schema.brands.logoUrl, url: schema.brands.url, category: schema.brands.category, logoEmpreintes: schema.brands.logoEmpreintes })
    .from(schema.brands).where(and(eq(schema.brands.id, id), eq(schema.brands.workspaceId, workspaceId))).limit(1);
  return b ?? null;
}
