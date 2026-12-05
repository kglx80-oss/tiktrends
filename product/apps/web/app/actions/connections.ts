'use server';

import { eq } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { shopifyAdminTest, shopifyCommerceSync, metaAdsTest, metaAdsSync, type ShopifyCommerceInsights, type MetaAdsInsights } from '@tiktrends/integrations';
import { domaineMyshopify, raisonDomaineShopify } from '@tiktrends/core';
import { getSession } from '../../lib/auth';
import { peutBrancherConnecteur } from '../../lib/connexions-acces';
import { getActiveBrand } from '../../lib/brands';
import { encryptSecret, decryptSecret } from '../../lib/secrets';
import { logAndTranslate } from '../../lib/error-log';

async function guard() {
  const s = await getSession();
  if (!s || !db) return { error: 'Session expirée.' as const };
  if (!peutBrancherConnecteur(s.role)) return { error: 'Action réservée aux administrateurs.' as const };
  const brand = await getActiveBrand(s.workspaceId, s.user.id);
  if (!brand) return { error: 'Sélectionne une marque active.' as const };
  return { s, brand };
}

export interface MetaAdAccountChoice { id: string; name: string; currency?: string }
export interface ConnectionState {
  shopify: { connected: boolean; domain: string | null; insights: ShopifyCommerceInsights | null; syncedAt: string | null };
  meta: { connected: boolean; adAccountId: string | null; insights: MetaAdsInsights | null; accounts: MetaAdAccountChoice[]; syncedAt: string | null };
  /** Dépréciée · la synchro la plus récente, tous connecteurs confondus. Voir les dates par connecteur. */
  syncedAt: string | null;
}

/** État des connexions data de la marque active (pour l'UI). */
export async function getConnectionState(): Promise<ConnectionState | null> {
  const s = await getSession();
  if (!s || !db) return null;
  const brand = await getActiveBrand(s.workspaceId, s.user.id);
  if (!brand) return null;
  const [b] = await db.select({
    shopifyDomain: schema.brands.shopifyDomain, shopifyToken: schema.brands.shopifyToken,
    metaToken: schema.brands.metaToken, metaAdAccountId: schema.brands.metaAdAccountId, metaAccounts: schema.brands.metaAdAccounts,
    commerce: schema.brands.commerceInsights, ads: schema.brands.adsInsights, syncedAt: schema.brands.insightsSyncedAt,
    shopifySyncedAt: schema.brands.shopifySyncedAt, metaSyncedAt: schema.brands.metaSyncedAt,
  }).from(schema.brands).where(eq(schema.brands.id, brand.id)).limit(1);
  if (!b) return null;
  const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
  return {
    shopify: { connected: !!b.shopifyToken, domain: b.shopifyDomain ?? null, insights: (b.commerce as ShopifyCommerceInsights) ?? null, syncedAt: iso(b.shopifySyncedAt) },
    meta: { connected: !!b.metaToken, adAccountId: b.metaAdAccountId ?? null, insights: (b.ads as MetaAdsInsights) ?? null, accounts: (b.metaAccounts as MetaAdAccountChoice[]) ?? [], syncedAt: iso(b.metaSyncedAt) },
    syncedAt: iso(b.syncedAt),
  };
}

/* ----------------------------- Shopify ----------------------------- */
export async function connectShopifyAction(input: { domain: string; token: string }): Promise<{ ok?: true; shopName?: string; error?: string }> {
  const g = await guard();
  if ('error' in g) return { error: g.error };
  const saisi = (input.domain || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const token = (input.token || '').trim();
  if (!saisi || !token) return { error: 'Renseigne le domaine et le token Admin API.' };
  // Le jeton Admin ne part que vers <nom>.myshopify.com (règle du noyau) · un domaine personnalisé est dit, pas tenté.
  const domain = domaineMyshopify(saisi);
  if (!domain) return { error: 'Indique le domaine .myshopify.com de ta boutique (ex : ta-boutique.myshopify.com) · le domaine personnalisé sert la vitrine, pas l’API Admin.' };
  try {
    const { shopName } = await shopifyAdminTest(domain, token);
    await db!.update(schema.brands).set({ shopifyDomain: domain, shopifyToken: encryptSecret(token) }).where(eq(schema.brands.id, g.brand.id));
    return { ok: true, shopName };
  } catch (e) { return { error: logAndTranslate('connections', e, { subject: 'la connexion', workspaceId: g.s.workspaceId }) }; }
}

export async function syncShopifyAction(): Promise<{ ok?: true; insights?: ShopifyCommerceInsights; error?: string }> {
  const g = await guard();
  if ('error' in g) return { error: g.error };
  const [b] = await db!.select({ domain: schema.brands.shopifyDomain, token: schema.brands.shopifyToken }).from(schema.brands).where(eq(schema.brands.id, g.brand.id)).limit(1);
  const token = decryptSecret(b?.token);
  if (!b?.domain || !token) return { error: 'Connecte d’abord ta boutique Shopify.' };
  // Domaine personnalisé enregistré (avant la règle .myshopify.com) · dit à l'écran, aucune requête.
  if (!domaineMyshopify(b.domain)) return { error: raisonDomaineShopify(b.domain) };
  try {
    const insights = await shopifyCommerceSync(b.domain, token);
    await db!.update(schema.brands).set({ commerceInsights: insights, shopifySyncedAt: new Date(), insightsSyncedAt: new Date() }).where(eq(schema.brands.id, g.brand.id));
    return { ok: true, insights };
  } catch (e) { return { error: logAndTranslate('connections', e, { subject: 'la connexion', workspaceId: g.s.workspaceId }) }; }
}

export async function disconnectShopifyAction(): Promise<{ ok?: true; error?: string }> {
  const g = await guard();
  if ('error' in g) return { error: g.error };
  await db!.update(schema.brands).set({ shopifyToken: null, commerceInsights: null, shopifySyncedAt: null }).where(eq(schema.brands.id, g.brand.id));
  return { ok: true };
}

/* ------------------------------- Meta ------------------------------ */
export async function connectMetaAction(input: { adAccountId: string; token: string }): Promise<{ ok?: true; accountName?: string; error?: string }> {
  const g = await guard();
  if ('error' in g) return { error: g.error };
  const adAccountId = (input.adAccountId || '').trim();
  const token = (input.token || '').trim();
  if (!adAccountId || !token) return { error: 'Renseigne l’ID de compte publicitaire et le token.' };
  try {
    const { accountName } = await metaAdsTest(adAccountId, token);
    await db!.update(schema.brands).set({ metaAdAccountId: adAccountId, metaToken: encryptSecret(token) }).where(eq(schema.brands.id, g.brand.id));
    return { ok: true, accountName };
  } catch (e) { return { error: logAndTranslate('connections', e, { subject: 'la connexion', workspaceId: g.s.workspaceId }) }; }
}

/** Choisit le compte publicitaire Meta rattaché à la marque (parmi ceux accessibles). */
export async function selectMetaAccountAction(adAccountId: string): Promise<{ ok?: true; accountName?: string; error?: string }> {
  const g = await guard();
  if ('error' in g) return { error: g.error };
  const id = (adAccountId || '').trim();
  if (!id) return { error: 'Compte publicitaire manquant.' };
  const [b] = await db!.select({ token: schema.brands.metaToken }).from(schema.brands).where(eq(schema.brands.id, g.brand.id)).limit(1);
  const token = decryptSecret(b?.token);
  if (!token) return { error: 'Connecte d’abord ton compte Meta.' };
  try {
    const { accountName } = await metaAdsTest(id, token);
    // Changement de compte : les anciens KPI ne valent plus rien, on repart propre.
    await db!.update(schema.brands).set({ metaAdAccountId: id, adsInsights: null, metaSyncedAt: null, insightsSyncedAt: null }).where(eq(schema.brands.id, g.brand.id));
    return { ok: true, accountName };
  } catch (e) { return { error: logAndTranslate('connections', e, { subject: 'la connexion', workspaceId: g.s.workspaceId }) }; }
}

export async function syncMetaAction(): Promise<{ ok?: true; insights?: MetaAdsInsights; error?: string }> {
  const g = await guard();
  if ('error' in g) return { error: g.error };
  const [b] = await db!.select({ acct: schema.brands.metaAdAccountId, token: schema.brands.metaToken }).from(schema.brands).where(eq(schema.brands.id, g.brand.id)).limit(1);
  const token = decryptSecret(b?.token);
  if (!b?.acct || !token) return { error: 'Connecte d’abord ton compte Meta Ads.' };
  try {
    const insights = await metaAdsSync(b.acct, token);
    await db!.update(schema.brands).set({ adsInsights: insights, metaSyncedAt: new Date(), insightsSyncedAt: new Date() }).where(eq(schema.brands.id, g.brand.id));
    return { ok: true, insights };
  } catch (e) { return { error: logAndTranslate('connections', e, { subject: 'la connexion', workspaceId: g.s.workspaceId }) }; }
}

export async function disconnectMetaAction(): Promise<{ ok?: true; error?: string }> {
  const g = await guard();
  if ('error' in g) return { error: g.error };
  // On efface aussi le compte retenu et la liste : sinon une reconnexion avec un autre
  // utilisateur Meta garderait un compte qui ne lui appartient pas.
  await db!.update(schema.brands)
    .set({ metaToken: null, adsInsights: null, metaSyncedAt: null, insightsSyncedAt: null, metaAdAccountId: null, metaAdAccounts: null })
    .where(eq(schema.brands.id, g.brand.id));
  return { ok: true };
}
