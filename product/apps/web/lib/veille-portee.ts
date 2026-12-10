import 'server-only';
import { and, eq, type AnyColumn, type SQL } from 'drizzle-orm';
import { schema } from '@tiktrends/db';
import { filtreMarquesLisibles, type PorteeMarques } from './brands';

/**
 * Veille · la portée des SAUVEGARDES et des MARQUES SUIVIES d'une session ·
 * l'espace, puis la marque active (elle seule, comme avant) ; sans marque
 * active, les marques LISIBLES (`getPorteeMarques`) et les éléments communs
 * (`brand_id` nul · une sauvegarde faite sur « Toutes les marques »).
 *
 * Un membre sans restriction et sans marque active obtient EXACTEMENT la
 * clause d'avant (`eq(espace)`), le même objet, sans filtre de marque ·
 * un membre restreint ne lit plus les sauvegardes ni les suivis des marques
 * qui lui sont interdites.
 */
function ouMarque(colEspace: AnyColumn, colMarque: AnyColumn, workspaceId: string, p: Pick<PorteeMarques, 'active' | 'lisibles'>): SQL {
  const espace = eq(colEspace, workspaceId);
  if (p.active) return and(espace, eq(colMarque, p.active.id))!;
  const f = filtreMarquesLisibles(colMarque, p.lisibles, { communs: true });
  return f ? and(espace, f)! : espace;
}

/** Les sauvegardes (`saved_ads`) de la portée. */
export const ouSauvegardes = (workspaceId: string, p: Pick<PorteeMarques, 'active' | 'lisibles'>): SQL =>
  ouMarque(schema.savedAds.workspaceId, schema.savedAds.brandId, workspaceId, p);

/** Les marques suivies (`followed_brands`) de la portée. */
export const ouSuivis = (workspaceId: string, p: Pick<PorteeMarques, 'active' | 'lisibles'>): SQL =>
  ouMarque(schema.followedBrands.workspaceId, schema.followedBrands.brandId, workspaceId, p);
