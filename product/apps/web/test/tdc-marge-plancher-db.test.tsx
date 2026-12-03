// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · la tuile « Marge brute » affiche le PLANCHER, frais
 * compris (décision du 03/12 · « au plus réel, et au plus prudent pour
 * décider des prix »). VRAIES pages rendues sur pglite (migrations du dépôt).
 *
 * Avant · la tuile (vue d'ensemble, Coûts IA) affichait la marge au markup
 * cible (`crédits × 0,005 € ÷ 3`), 63,1 % pour un Core seul · le pire cas
 * (toute l'allocation sur l'action la moins margée, puis les frais de
 * paiement) est plus bas, 61,4 %.
 *
 * Chaque chiffre est recalculé ICI, à la main, depuis le barème du code ·
 * aucune fonction du noyau n'est appelée pour l'attendu.
 *
 *  · L'action la moins margée par crédit · la vidéo IA, 0,35 € pour 200
 *    crédits = 0,00175 € par crédit (le rapport le suit, 0,09 € / 60 =
 *    0,0015 €). Coût au markup cible · 0,005 € ÷ 3 = 0,001667 € par crédit.
 *  · Frais de paiement · 2,9 % du revenu HT + 0,30 €.
 *  · Semis · Core mensuel 99 € HT (20 000 crédits), Agence mensuel
 *    129 € TTC = 107,50 € HT (18 500 crédits), Pro ANNUEL 28,58 € HT par mois
 *    (49 € TTC − 30 %, TVA retirée · 7 000 crédits), un Starter gratuit.
 *
 *  | Formule | HT      | Pire coût | Frais   | Plancher | Markup  |
 *  | Core    | 99      | 35        | 3,171   | 61,443 % | 63,127 % |
 *  | Agence  | 107,50  | 32,375    | 3,4175  | 66,705 % | 68,139 % |
 *  | Pro an. | 28,58   | 12,25     | 1,12882 | 53,188 % | 55,229 % |
 *
 *  Pondéré par le MRR (235,08 €) · plancher 62,8 %, markup cible 64,5 %.
 */

const etat = vi.hoisted(() => ({ session: null as unknown }));
const ids = vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  return { core: randomUUID(), agence: randomUUID(), pro: randomUUID(), starter: randomUUID() };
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
vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  return { ...actual, db: await pgMemoire(actual.schema as unknown as Record<string, unknown>) };
});

import { avecSpatial } from './spatial/fournisseur';

const env = { cap: process.env.AI_SPEND_CAP_USD, markup: process.env.CREDIT_MARKUP };
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const rendre = async (chemin: string, props: Record<string, unknown> = {}) => {
  const Page = (await import(`../app/(spatial)/sp/${chemin}/page`)).default as (p: Record<string, unknown>) => Promise<React.ReactElement>;
  return texte(renderToStaticMarkup(avecSpatial(await Page(props))));
};

/* ── L'attendu, à la main ─────────────────────────────────────────────── */
const PIRE_EUR_PAR_CREDIT = 0.35 / 200;          // vidéo IA
const MARKUP_EUR_PAR_CREDIT = 0.005 / 3;          // valeur d'un crédit ÷ markup cible
const frais = (ht: number) => ht * 0.029 + 0.30;
const SEMIS = [
  { ht: 99, credits: 20000 },     // Core mensuel
  { ht: 107.5, credits: 18500 },  // Agence mensuel · 129 € TTC ÷ 1,2
  { ht: 28.58, credits: 7000 },   // Pro annuel · 49 × 0,7 ÷ 1,2, au centime
];
const marge = (ht: number, cout: number) => ((ht - cout - frais(ht)) / ht) * 100;
const mrr = SEMIS.reduce((s, l) => s + l.ht, 0);
const PLANCHER = SEMIS.reduce((s, l) => s + marge(l.ht, l.credits * PIRE_EUR_PAR_CREDIT) * l.ht, 0) / mrr;
const MARKUP = SEMIS.reduce((s, l) => s + marge(l.ht, l.credits * MARKUP_EUR_PAR_CREDIT) * l.ht, 0) / mrr;
const pct = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

const BASE = 'Pire cas · toute l’allocation sur l’action la moins margée, frais compris';
const TUILE = /Marge brute (\d+,\d) % (.+?) au markup cible : (\d+,\d) %/;

beforeAll(async () => {
  process.env.AI_SPEND_CAP_USD = '10';
  delete process.env.CREDIT_MARKUP;
  etat.session = { user: { id: ids.core, email: 'kguilbaux@agence-glx.fr', name: 'K' }, workspaceId: ids.core, workspaceName: 'Core abonné', plan: 'core', role: 'owner', equipe: null };
  const { db, schema } = await import('@tiktrends/db');
  await db!.insert(schema.workspaces).values([
    { id: ids.core, name: 'Core abonné', plan: 'core', stripeSubscriptionId: 'sub_core', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.agence, name: 'Agence mensuelle', plan: 'agence', stripeSubscriptionId: 'sub_agence', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.pro, name: 'Pro annuel', plan: 'pro', stripeSubscriptionId: 'sub_pro', subscriptionStatus: 'active', billingInterval: 'annuel' },
    { id: ids.starter, name: 'Starter gratuit', plan: 'starter' },
  ]);
});
afterAll(() => {
  for (const [k, v] of [['AI_SPEND_CAP_USD', env.cap], ['CREDIT_MARKUP', env.markup]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

describe('Tour de contrôle · la tuile « Marge brute » est le plancher, frais compris', () => {
  it('l’attendu, recalculé à la main · Core seul 61,4 % au pire cas contre 63,1 % au markup ; le semis 62,8 % contre 64,5 %', () => {
    expect(pct(marge(99, 20000 * PIRE_EUR_PAR_CREDIT))).toBe('61,4 %');
    expect(pct(marge(99, 20000 * MARKUP_EUR_PAR_CREDIT))).toBe('63,1 %');
    expect(pct(PLANCHER)).toBe('62,8 %');
    expect(pct(MARKUP)).toBe('64,5 %');
  });

  for (const [ecran, chemin, props] of [
    ['vue d’ensemble', 'admin', {}],
    ['Coûts IA & marges', 'admin/depenses', { searchParams: Promise.resolve({}) }],
  ] as const) {
    it(`${ecran} · la tuile affiche le pire cas frais compris, et la marge au markup cible en second`, async () => {
      const t = await rendre(chemin, props);
      const m = TUILE.exec(t);
      expect(m, `tuile « Marge brute » absente, ou sans la marge au markup cible en second · ${t.slice(t.indexOf('Marge brute'), t.indexOf('Marge brute') + 160)}`).not.toBeNull();
      expect(`${m![1]} %`, 'la tuile n’affiche pas le pire cas frais compris (toute l’allocation sur l’action la moins margée)').toBe(pct(PLANCHER));
      expect(m![2]!.trim(), 'la tuile ne dit pas la base du pire cas').toBe(BASE);
      expect(`${m![3]} %`, 'la marge au markup cible, dite en second, est fausse').toBe(pct(MARKUP));
      expect(t, 'l’ancienne base (markup cible) est encore la valeur principale').not.toContain('Allocation pleine · coût au markup cible');
    });
  }
});
