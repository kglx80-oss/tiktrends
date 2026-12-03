// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · les frais de paiement se prennent sur le montant
 * RÉELLEMENT PRÉLEVÉ (décision du 03/12 · comme Stripe). VRAIES pages
 * rendues sur pglite (migrations du dépôt).
 *
 * Avant · `analyzePlanNet` calculait les frais sur le revenu HT · un Pro
 * mensuel (49 € TTC prélevés, 40,83 € HT) payait 1,48 € de frais au lieu de
 * 1,72 €. Un Pro annuel les payait chaque mois sur 28,58 € HT, alors que
 * Stripe prélève 411,60 € TTC une fois par an.
 *
 * L'offre actuelle ne change pas · le montant qu'elle prélève n'est pas connu
 * du code (le prix Stripe n'est jamais lu) · ses frais restent sur son prix HT.
 *
 * Chaque chiffre est recalculé ICI, à la main · aucune fonction du noyau n'est
 * appelée pour l'attendu. Frais Stripe · 2,9 % + 0,30 € par prélèvement.
 * Coût IA · allocation pleine au markup cible (0,005 € ÷ 3 par crédit).
 *
 *  | Formule          | Prélevé            | Frais / mois            | Avant (sur le HT) |
 *  | Core mensuel     | 99 € HT            | 3,171                   | 3,171             |
 *  | Agence mensuel   | 129 € TTC          | 4,041                   | 3,4175            |
 *  | Pro mensuel      | 49 € TTC           | 1,721                   | 1,48407           |
 *  | Pro annuel       | 411,60 € TTC / an  | (11,9364 + 0,30) ÷ 12 = 1,0197 | 1,12882   |
 *  | Essentiel        | 29 € TTC           | 1,141                   | 1,00093           |
 *
 *  Pro, deux abonnés · frais moyens (1,721 + 1,0197) ÷ 2 = 1,37 €, revenu HT
 *  moyen (40,83 + 28,58) ÷ 2 = 34,705 € · marge 62,4 % (62,6 % avant).
 */

const etat = vi.hoisted(() => ({ session: null as unknown }));
const ids = vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  return { core: randomUUID(), agence: randomUUID(), proM: randomUUID(), proA: randomUUID(), essentiel: randomUUID() };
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
vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  return { ...actual, db: await pgMemoire(actual.schema as unknown as Record<string, unknown>) };
});

import { avecSpatial } from './spatial/fournisseur';

const env = { cap: process.env.AI_SPEND_CAP_USD, markup: process.env.CREDIT_MARKUP, v2: process.env.TARIFS_V2 };
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const rendre = async (chemin: string) => {
  const Page = (await import(`../app/(spatial)/sp/${chemin}/page`)).default as () => Promise<React.ReactElement>;
  return renderToStaticMarkup(avecSpatial(await Page()));
};

/* ── L'attendu, à la main ─────────────────────────────────────────────── */
const frais = (preleve: number, mois = 1) => (preleve * 0.029 + 0.30) / mois;
const COUT_CREDIT = 0.005 / 3;
const LIGNES = {
  Core: { ht: 99, frais: frais(99), credits: 20000 },
  Agence: { ht: 107.5, frais: frais(129), credits: 18500 },
  // Deux abonnés · un mensuel (49 € TTC par mois), un annuel (49 × 12 × 0,7 = 411,60 € TTC une fois par an).
  Pro: { ht: (40.83 + 28.58) / 2, frais: (frais(49) + frais(411.6, 12)) / 2, credits: 7000, mrr: 40.83 + 28.58 },
  Essentiel: { ht: 24.17, frais: frais(29), credits: 4000 },
} as Record<string, { ht: number; frais: number; credits: number; mrr?: number }>;
const marge = (l: { ht: number; frais: number; credits: number }) => ((l.ht - l.credits * COUT_CREDIT - l.frais) / l.ht) * 100;
const eur2 = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const pct = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const MRR_TOTAL = Object.values(LIGNES).reduce((s, l) => s + (l.mrr ?? l.ht), 0);
const PONDEREE = Object.values(LIGNES).reduce((s, l) => s + marge(l) * (l.mrr ?? l.ht), 0) / MRR_TOTAL;
// Le pire cas de la tuile (#1175) · toute l'allocation sur la vidéo IA, 0,35 $ × 0,92 pour 200 crédits (barème actuel, TARIFS_V2 absent).
const PLANCHER = Object.values(LIGNES).reduce((s, l) => s + ((l.ht - l.credits * (0.35 * 0.92 / 200) - l.frais) / l.ht) * 100 * (l.mrr ?? l.ht), 0) / MRR_TOTAL;

beforeAll(async () => {
  process.env.AI_SPEND_CAP_USD = '10';
  delete process.env.CREDIT_MARKUP;
  delete process.env.TARIFS_V2;
  etat.session = { user: { id: ids.core, email: 'kguilbaux@agence-glx.fr', name: 'K' }, workspaceId: ids.core, workspaceName: 'Core abonné', plan: 'core', role: 'owner', equipe: null };
  const { db, schema } = await import('@tiktrends/db');
  await db!.insert(schema.workspaces).values([
    { id: ids.core, name: 'Core abonné', plan: 'core', stripeSubscriptionId: 'sub_core', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.agence, name: 'Agence mensuelle', plan: 'agence', stripeSubscriptionId: 'sub_agence', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.proM, name: 'Pro mensuel', plan: 'pro', stripeSubscriptionId: 'sub_pro_m', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.proA, name: 'Pro annuel', plan: 'pro', stripeSubscriptionId: 'sub_pro_a', subscriptionStatus: 'active', billingInterval: 'annuel' },
    { id: ids.essentiel, name: 'Essentiel mensuel', plan: 'essentiel', stripeSubscriptionId: 'sub_ess', subscriptionStatus: 'active', billingInterval: 'mensuel' },
  ]);
});
afterAll(() => {
  for (const [k, v] of [['AI_SPEND_CAP_USD', env.cap], ['CREDIT_MARKUP', env.markup], ['TARIFS_V2', env.v2]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

describe('Tour de contrôle · les frais de paiement sur le montant prélevé', () => {
  it('l’attendu, recalculé à la main · Pro mensuel 1,72 € (1,48 € sur le HT), Pro annuel 1,02 € par mois', () => {
    expect(eur2(frais(49))).toBe('1,72 €');
    expect(eur2(40.83 * 0.029 + 0.30)).toBe('1,48 €');
    expect(eur2(frais(411.6, 12))).toBe('1,02 €');
    expect(eur2(LIGNES.Pro!.frais)).toBe('1,37 €');
    expect(pct(marge(LIGNES.Pro!))).toBe('62,4 %');
  });

  it('Revenus · « Rentabilité par abonnement » · les frais et la marge de chaque formule suivent le montant prélevé', async () => {
    const d = new DOMParser().parseFromString(await rendre('admin/finance'), 'text/html');
    const lignes = Object.fromEntries([...d.querySelectorAll('[data-table="rentabilite"] > .atr:not(.ath)')].map((r) => {
      const c = [...r.children].map((x) => (x.textContent ?? '').trim());
      return [c[0]!.split(' ')[0], { frais: c[4], marge: c[5] }];
    }));
    for (const [nom, l] of Object.entries(LIGNES)) {
      expect(lignes[nom]?.frais, `${nom} · frais de paiement pas pris sur le montant prélevé`).toBe(eur2(l.frais));
      expect(lignes[nom]?.marge, `${nom} · la marge n’hérite pas des frais sur le montant prélevé`).toBe(pct(marge(l)));
    }
  });

  it('vue d’ensemble · la tuile « Marge brute » en hérite · pire cas et markup cible', async () => {
    const t = texte(await rendre('admin'));
    const m = /Marge brute (\d+,\d %) .+? au markup cible : (\d+,\d %)/.exec(t);
    expect(m?.[1], 'le pire cas de la tuile ne prend pas les frais sur le montant prélevé').toBe(pct(PLANCHER));
    expect(m?.[2], 'la marge au markup cible de la tuile ne prend pas les frais sur le montant prélevé').toBe(pct(PONDEREE));
  });
});
