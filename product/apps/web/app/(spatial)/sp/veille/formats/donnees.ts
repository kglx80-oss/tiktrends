import 'server-only';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import type { InspoAd } from '@tiktrends/integrations';
import { vignetteMarqueAffichee, lireFormatCreatif, styleDuFormat, type AnnonceFormat, type SauvegardePourTendance, type SignalLogoAReimporter } from '@tiktrends/core';
import type { Session } from '../../../../../lib/auth';
import type { BrandLite, PorteeMarques } from '../../../../../lib/brands';
import { ouSauvegardes, ouSuivis } from '../../../../../lib/veille-portee';
import { roleAtLeast } from '../../../../../lib/rbac';
import { brandMediaPreview } from '../../../../../lib/brand-media-url';
import { etatLogoParDefaut } from '../../../../../lib/logos-charte-etat';

/**
 * Les lectures RÉELLES des écrans Formats et Tendances (Spatial) · même
 * périmètre que l'écran Formats de l'ancienne interface · les annonces que
 * l'espace a sauvegardées (marque active s'il y en a une, sinon les marques
 * LISIBLES de la session et les communs · `getPorteeMarques`), classées à la main.
 * Aucune annonce de la Veille ne porte de format (le connecteur n'en fournit
 * pas) · rien n'est classé ici, rien n'est deviné, aucune dépense.
 */

export interface SauvegardeSpatiale extends AnnonceFormat {
  id: string;
  externalId: string;
  ad: InspoAd;
}

export async function lireSauvegardes(s: Session, portee: Pick<PorteeMarques, 'active' | 'lisibles'>): Promise<SauvegardeSpatiale[]> {
  if (!db) return [];
  const ou = ouSauvegardes(s.workspaceId, portee);
  const lignes = await db.select({ id: schema.savedAds.id, platform: schema.savedAds.platform, externalId: schema.savedAds.externalId, snapshot: schema.savedAds.snapshot, createdAt: schema.savedAds.createdAt })
    .from(schema.savedAds).where(ou).orderBy(desc(schema.savedAds.createdAt));
  return lignes.map((r) => {
    const ad = (r.snapshot ?? {}) as InspoAd;
    return {
      id: r.id, platform: r.platform, externalId: r.externalId, ad,
      mediaType: ad.mediaType ?? null, daysRunning: ad.daysRunning ?? null,
      sauvegardeLe: (r.createdAt as Date).toISOString(), format: lireFormatCreatif(r.snapshot),
    };
  });
}

/** Les marques suivies (`plateforme:nom`) · même portée que les sauvegardes. */
export async function lireSuivis(s: Session, portee: Pick<PorteeMarques, 'active' | 'lisibles'>): Promise<Set<string>> {
  if (!db) return new Set();
  const ou = ouSuivis(s.workspaceId, portee);
  const fl = await db.select({ platform: schema.followedBrands.platform, name: schema.followedBrands.name }).from(schema.followedBrands).where(ou);
  return new Set(fl.map((b) => `${b.platform}:${b.name}`));
}

/**
 * L'image des miniatures · la première image produit de la marque active,
 * sinon son logo par défaut s'il est servi (noyau `vignetteMarqueAffichee`,
 * même décision que les autres écrans) · `image: null` ⇒ le repli de la
 * miniature. Un logo NON servi (remplacé depuis son import, disparu) ·
 * l'initiale de la marque à sa place, et le signal « Logo à réimporter »
 * (lien vers l'Identité pour un administrateur) · plus de miniature vide.
 *
 * Toujours par la route média (`brandMediaPreview`) · le stockage est privé,
 * l'adresse enregistrée ne s'affiche pas telle quelle. Coût · une photo
 * produit ⇒ aucune vérification ; sinon un `HEAD` (If-Match) si le logo a une
 * empreinte, aucun sinon.
 */
export interface ImageMarque { image: string | null; initiale: string | null; signal: SignalLogoAReimporter | null }

export async function lireImageMarque(s: Pick<Session, 'workspaceId' | 'role'>, marque: BrandLite | null): Promise<ImageMarque> {
  if (!marque) return { image: null, initiale: null, signal: null };
  let photoProduit: string | null = null;
  if (db) {
    const [p] = await db.select({ imageUrl: schema.products.imageUrl }).from(schema.products)
      .where(and(eq(schema.products.brandId, marque.id), isNotNull(schema.products.imageUrl))).limit(1);
    photoProduit = p?.imageUrl || null;
  }
  const logo = marque.logoUrl || null;
  const bilanLogo = !photoProduit && logo ? await etatLogoParDefaut({ workspaceId: s.workspaceId, logoUrl: logo, logoEmpreintes: marque.logoEmpreintes ?? null }) : null;
  const v = vignetteMarqueAffichee({ brandId: marque.id, nom: marque.name, photoProduit, logo, bilanLogo, peutGerer: roleAtLeast(s.role, 'admin') });
  return { image: v.image ? brandMediaPreview(marque.id, v.image.url) : null, initiale: v.initiale, signal: v.signal };
}

/** Les sauvegardes, prêtes pour la règle des tendances (noyau). */
export function sauvegardesPourTendances(annonces: readonly SauvegardeSpatiale[]): SauvegardePourTendance[] {
  return annonces.map((a) => ({
    sauvegardeLe: a.sauvegardeLe,
    style: a.format.etat === 'classe' ? styleDuFormat(a.format.id) : null,
    classee: a.format.etat === 'classe',
    annonceur: a.ad.advertiserName ?? null,
    plateforme: a.platform,
    jours: typeof a.daysRunning === 'number' ? a.daysRunning : null,
    vignette: a.ad.thumbnailUrl ?? null,
  }));
}
