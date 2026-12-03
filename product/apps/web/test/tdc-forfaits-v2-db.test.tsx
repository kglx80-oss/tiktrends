// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · les abonnés de l'offre V2 (Essentiel, Pro, Agence)
 * COMPTENT, sur la même base HT que l'offre actuelle. VRAIES pages rendues
 * sur pglite (migrations du dépôt).
 *
 * Avant · `donnees.ts` ne connaissait que Starter, Core, Plus, Business · un
 * espace V2 était lu comme Starter (gratuit) · absent du MRR, des abonnés
 * payants, du rapprochement Stripe ; un défaut de paiement Pro s'affichait
 * « Starter · 0 € ». La console répartissait le MRR sur l'offre actuelle seule
 * (ses lignes ne sommaient plus à sa tuile).
 *
 * Semis · Core mensuel 99 € HT, Agence mensuel 129 € TTC, Pro ANNUEL
 * (49 € TTC − 30 %), Essentiel en retard de paiement (29 € TTC), un Starter.
 * MRR HT attendu · 99 + 107,50 + 28,58 + 24,17 = 259,25 €, 4 payants.
 *
 * Relecture · la marge d'un Pro annuel se lit sur son revenu remisé (≈ 54,8 %,
 * pas 67,8 %) ; « Forfaits & offres » dit une formule V2 vendable dès qu'UN de
 * ses prix Stripe est posé, avec son échéance annuelle TTC ; la console dit la
 * base de chaque prix.
 */

const etat = vi.hoisted(() => ({ session: null as unknown }));
const ids = vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  return { core: randomUUID(), agence: randomUUID(), pro: randomUUID(), essentiel: randomUUID(), starter: randomUUID() };
});

vi.mock('next/navigation', () => ({
  redirect: (u: string) => { throw new Error(`redirect:${u}`); },
  notFound: () => { throw new Error('notFound'); },
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  usePathname: () => '/admin',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {}, revalidateTag: () => {}, unstable_noStore: () => {}, unstable_cache: (f: unknown) => f }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock('../lib/auth', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/auth')>()), getSession: async () => etat.session }));
vi.mock('../lib/spend-guard', () => ({ spendStatus: async () => ({ spentUsd: 0, capUsd: 10, summary: '', blocked: false }), depensesAReconcilier: async () => ({ lignes: [] }) }));
vi.mock('../lib/deployment', () => ({ currentDeployment: async () => ({ ok: true, applied: 1, inBuild: 1, behind: 0, ahead: false, codeIdentifie: true, build: 'test', renderVersion: 1, summary: '' }) }));
vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  return { ...actual, db: await pgMemoire(actual.schema as unknown as Record<string, unknown>) };
});

import { avecSpatial } from './spatial/fournisseur';

const FONDATEUR = 'kguilbaux@agence-glx.fr';
// Un seul prix Stripe V2 posé · Pro ANNUEL (le mensuel absent) · Pro doit être vendable, Essentiel non.
const VARS_PRIX_V2 = ['ESSENTIEL', 'PRO', 'AGENCE'].flatMap((f) => [`STRIPE_PRICE_${f}_MENSUEL`, `STRIPE_PRICE_${f}_ANNUEL`]);
const env: Record<string, string | undefined> = Object.fromEntries(['AI_SPEND_CAP_USD', ...VARS_PRIX_V2].map((k) => [k, process.env[k]]));

const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** Les montants en euros d'un fragment (« 1 234,50 € » → 1234.5). */
const euros = (fragment: string) => [...texte(fragment).matchAll(/(\d{1,3}(?:[  ]\d{3})*(?:,\d+)?) €/g)].map((m) => Number(m[1]!.replace(/[  ]/g, '').replace(',', '.')));
const somme = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) * 100) / 100;
const section = (html: string, titre: string) => {
  const i = html.indexOf(`<h2>${titre}`);
  if (i < 0) return '';
  return html.slice(html.lastIndexOf('<section', i), html.indexOf('</section>', i));
};
const rendre = async (chemin: string, props: Record<string, unknown> = {}) => {
  const Page = (await import(`../app/(spatial)/sp/${chemin}/page`)).default as (p: Record<string, unknown>) => Promise<React.ReactElement>;
  return renderToStaticMarkup(avecSpatial(await Page(props)));
};

beforeAll(async () => {
  process.env.AI_SPEND_CAP_USD = '10';
  for (const k of VARS_PRIX_V2) delete process.env[k];
  process.env.STRIPE_PRICE_PRO_ANNUEL = 'price_test_pro_annuel';
  etat.session = { user: { id: ids.core, email: FONDATEUR, name: 'K' }, workspaceId: ids.core, workspaceName: 'Core abonné', plan: 'core', role: 'owner', equipe: null };
  const { db, schema } = await import('@tiktrends/db');
  await db!.insert(schema.workspaces).values([
    { id: ids.core, name: 'Core abonné', plan: 'core', stripeSubscriptionId: 'sub_core', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.agence, name: 'Agence mensuelle', plan: 'agence', stripeSubscriptionId: 'sub_agence', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.pro, name: 'Pro annuel', plan: 'pro', stripeSubscriptionId: 'sub_pro', subscriptionStatus: 'active', billingInterval: 'annuel' },
    { id: ids.essentiel, name: 'Essentiel en retard', plan: 'essentiel', stripeSubscriptionId: 'sub_ess', subscriptionStatus: 'past_due', billingInterval: 'mensuel' },
    { id: ids.starter, name: 'Starter gratuit', plan: 'starter' },
  ]);
});
afterAll(() => { for (const [k, v] of Object.entries(env)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

describe('Tour de contrôle · l’offre V2 compte, en HT', () => {
  it('vue d’ensemble · MRR 259,25 € HT, 4 abonnés payants · chaque formule V2 a sa ligne', async () => {
    const html = await rendre('admin');
    const t = texte(html);
    expect(t, 'MRR HT faux · abonnés V2 absents (lus comme Starter), TVA ou remise annuelle mal comptées').toContain('MRR 259,25 € HT · ARR 3 111 €');
    expect(t).toContain('Abonnés payants 4');
    const r = section(html, 'Rentabilité par forfait');
    expect(texte(r)).toMatch(/Agence 129 € TTC 1 107,50 €/);
    expect(texte(r)).toMatch(/Pro 49 € TTC 1 28,58 €/);
    // Pro annuel · 28,58 € HT − 11,67 € de coût IA − 1,26 € de frais (411,60 € TTC prélevés une fois par an, traitement
    // + Stripe Billing, 03/12) · ≈ 54,8 %
    // (67,8 % sur le prix mensuel non remisé).
    expect(texte(r), 'la marge du Pro annuel lit le prix mensuel non remisé').toMatch(/Pro 49 € TTC 1 28,58 € 54,8 %/);
    expect(texte(r)).toMatch(/Core 99 € HT 1 99 €/);
  });

  it('Revenus & MRR · même MRR que la vue d’ensemble, et « D’où vient le MRR » somme au total', async () => {
    const html = await rendre('admin/finance');
    expect(texte(html)).toContain('259,25 €');
    const s = section(html, 'D’où vient le MRR');
    // La légende redit le total · les lignes suivent, une par formule payante.
    const [total, ...lignes] = euros(s);
    expect(total).toBe(259.25);
    expect(somme(lignes), 'la répartition ne somme pas au MRR').toBe(259.25);
    expect(texte(s)).toMatch(/Essentiel 24,17 €/);
    // Une teinte par formule payante · deux formules de même couleur ne se distinguent plus dans la barre.
    const teintes = [...s.matchAll(/class="rvrows"[\s\S]*$/g)].flatMap((m) => [...m[0].matchAll(/<i style="background:([^"]+)"/g)].map((x) => x[1]));
    expect(teintes.length).toBe(6);
    expect(new Set(teintes).size, 'deux formules partagent une teinte').toBe(6);
  });

  it('Stripe & Whop · le défaut de paiement Essentiel dit sa formule et son prix, et compte au MRR concerné', async () => {
    const html = await rendre('admin/paiement');
    const t = texte(html);
    expect(t).toContain('Abonnés 4 abonnés');
    expect(t).toContain('MRR HT 259,25 €');
    const d = section(html, 'Paiements en défaut');
    expect(texte(d), 'le défaut V2 s’affiche « Starter · 0 € »').toMatch(/Essentiel en retard Essentiel 29 € TTC/);
    expect(texte(d)).toContain('24,17 € de MRR concernés');
  });

  it('Forfaits & offres · les trois formules V2 sont listées, prix TTC dit', async () => {
    const html = await rendre('admin/plans', { searchParams: Promise.resolve({}) });
    const s = texte(section(html, 'Forfaits publiés'));
    expect(s).toMatch(/Essentiel 29 € TTC/);
    expect(s).toMatch(/Pro 49 € TTC/);
    expect(s).toMatch(/Agence 129 € TTC/);
    expect(s).toMatch(/Core 99 € HT/);
    // L'échéance annuelle V2 · 49 € × 12 × 0,7 = 411,60 € TTC.
    expect(s, 'l’échéance annuelle d’une formule V2 n’est pas affichée').toMatch(/Pro 49 € TTC [\d  ]+ \d+ 411,60 € TTC \/ an/);
    // Vendable · Pro a son prix Stripe ANNUEL posé · Essentiel n'en a aucun.
    const vendable = (libelle: string) => new RegExp(`aria-checked="(true|false)" aria-label="Vendable en ligne : ${libelle}"`).exec(html)?.[1];
    expect(vendable('Pro'), 'une formule V2 dont un prix Stripe est posé est dite non vendable').toBe('true');
    expect(vendable('Essentiel')).toBe('false');
  });

  it('Console · la répartition par formule somme au MRR de sa tuile', async () => {
    const html = await rendre('console', { searchParams: Promise.resolve({}) });
    const t = texte(html);
    const tuile = /MRR (\d{1,3}(?:[  ]\d{3})*(?:,\d+)?) €/.exec(t);
    expect(tuile, 'tuile MRR de la console absente').not.toBeNull();
    const mrr = Number(tuile![1]!.replace(/[  ]/g, '').replace(',', '.'));
    // Chaque ligne · « Formule  prix / mois  n · MRR ».
    const lignes = [...texte(section(html, 'Répartition par abonnement')).matchAll(/ \d+ · (\d{1,3}(?:[  ]\d{3})*(?:,\d+)?) €/g)].map((m) => Number(m[1]!.replace(/[  ]/g, '').replace(',', '.')));
    expect(lignes.length, 'répartition non balisée').toBeGreaterThan(0);
    expect(somme(lignes), 'la répartition de la console ne somme pas à sa tuile MRR').toBe(mrr);
    const rep = texte(section(html, 'Répartition par abonnement'));
    expect(rep, 'un prix de la console sans sa base (HT, TTC)').toMatch(/Core 99 € HT \/ mois/);
    expect(rep).toMatch(/Pro 49 € TTC \/ mois/);
    expect(rep).toMatch(/Starter Gratuit /);
  });
});
