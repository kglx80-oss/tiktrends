// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · la TVA visible, jamais mêlée au revenu (décision du
 * 03/12 · « le MRR hors taxes pour être au plus réel possible, et avoir toutes
 * les informations nécessaires concernant la TVA »). VRAIE page Revenus et
 * VRAI export, sur pglite (migrations du dépôt).
 *
 * Avant · le MRR était HT (#1163) et la TVA n'apparaissait nulle part · ni le
 * TTC au tarif, ni la TVA due, ni la base de vente de chaque offre.
 *
 * Ce que dit le code de la TVA, lu avant d'écrire :
 *  · offre V2 · vendue TTC (prix « taxe incluse ») · la TVA due est
 *    ESTIMÉE en la retirant du TTC au taux de référence, jamais lue sur une
 *    facture (un abonné basculé par l'échéancier est facturé sans Stripe Tax) ;
 *    le TTC est au tarif (prix catalogue, retards compris, codes promo ignorés).
 *    Le Checkout V2 active `automatic_tax` (`parametresCheckoutAbonnementV2`).
 *  · offre actuelle · vendue HT (CGV), mais `createCheckoutAction` n'active ni
 *    `automatic_tax` ni taux de TVA, et le montant du prix Stripe
 *    (`STRIPE_PRICE_CORE`…) n'est pas lu · « TVA non connue ».
 *
 * Chaque chiffre est recalculé ICI, à la main · aucune fonction du noyau n'est
 * appelée pour l'attendu. Semis · Core mensuel 99 € HT, Agence mensuel
 * 129 € TTC, Pro ANNUEL (49 € TTC − 30 %), Essentiel en retard de paiement
 * (29 € TTC), un Starter gratuit.
 *
 *  | Formule      | TTC / mois       | HT (÷ 1,2, au centime) | TVA     |
 *  | Core         | non connu        | 99                     | non connue |
 *  | Agence       | 129              | 107,50                 | 21,50   |
 *  | Pro annuel   | 49 × 0,7 = 34,30 | 28,58                  | 5,72    |
 *  | Essentiel    | 29               | 24,17                  | 4,83    |
 *  | Offre V2     | 192,30           | 160,25                 | 32,05   |
 *  | Total        | 192,30 connus    | 259,25                 | 32,05 connus |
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
vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  return { ...actual, db: await pgMemoire(actual.schema as unknown as Record<string, unknown>) };
});

import { parseCsv } from '@tiktrends/core';
import { avecSpatial } from './spatial/fournisseur';
import { exporterTourAction } from '../app/actions/tour-controle';

const env = { cap: process.env.AI_SPEND_CAP_USD };
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const relire = (csv: string) => parseCsv(csv.replace(/^﻿/, ''), ';');
const NON = 'TVA non connue';

/* ── L'attendu, à la main ─────────────────────────────────────────────── */
const c = (n: number) => Math.round(n * 100) / 100;
const eur = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const V2 = [
  { cle: 'agence', ttc: 129 },
  { cle: 'pro', ttc: c(49 * 0.7) },
  { cle: 'essentiel', ttc: 29 },
].map((l) => ({ ...l, ht: c(l.ttc / 1.2), tva: c(l.ttc - c(l.ttc / 1.2)) }));
const V2_TTC = c(V2.reduce((s, l) => s + l.ttc, 0));
const V2_HT = c(V2.reduce((s, l) => s + l.ht, 0));
const V2_TVA = c(V2_TTC - V2_HT);
const MRR_HT = c(99 + V2_HT);

beforeAll(async () => {
  process.env.AI_SPEND_CAP_USD = '10';
  etat.session = { user: { id: ids.core, email: 'kguilbaux@agence-glx.fr', name: 'K' }, workspaceId: ids.core, workspaceName: 'Core abonné', plan: 'core', role: 'owner', equipe: null };
  const { db, schema } = await import('@tiktrends/db');
  await db!.insert(schema.workspaces).values([
    { id: ids.core, name: 'Core abonné', plan: 'core', stripeSubscriptionId: 'sub_core', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.agence, name: 'Agence mensuelle', plan: 'agence', stripeSubscriptionId: 'sub_agence', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.pro, name: 'Pro annuel', plan: 'pro', stripeSubscriptionId: 'sub_pro', subscriptionStatus: 'active', billingInterval: 'annuel' },
    { id: ids.essentiel, name: 'Essentiel en retard', plan: 'essentiel', stripeSubscriptionId: 'sub_ess', subscriptionStatus: 'past_due', billingInterval: 'mensuel' },
    { id: ids.starter, name: 'Starter gratuit', plan: 'starter' },
  ]);
});
afterAll(() => { if (env.cap === undefined) delete process.env.AI_SPEND_CAP_USD; else process.env.AI_SPEND_CAP_USD = env.cap; });

/** Les lignes de la table « TVA » rendue · `data-tva` → cellules. */
const tableTva = (html: string) => {
  const d = new DOMParser().parseFromString(html, 'text/html');
  return Object.fromEntries([...d.querySelectorAll('[data-table="tva"] [data-tva]')].map((r) => [r.getAttribute('data-tva'), [...r.children].map((x) => (x.textContent ?? '').trim())]));
};

describe('Tour de contrôle · la TVA visible, jamais mêlée au MRR HT', () => {
  it('l’attendu, recalculé à la main', () => {
    expect(V2.map((l) => [l.cle, l.ttc, l.ht, l.tva])).toEqual([['agence', 129, 107.5, 21.5], ['pro', 34.3, 28.58, 5.72], ['essentiel', 29, 24.17, 4.83]]);
    expect([V2_TTC, V2_HT, V2_TVA, MRR_HT]).toEqual([192.3, 160.25, 32.05, 259.25]);
  });

  it('Revenus · la table « TVA » dit, par offre puis par formule, le MRR HT, la TVA due (estimée) et le TTC au tarif', async () => {
    const Page = (await import('../app/(spatial)/sp/admin/finance/page')).default as () => Promise<React.ReactElement>;
    const html = renderToStaticMarkup(avecSpatial(await Page()));
    const t = tableTva(html);
    expect(Object.keys(t), 'la table « TVA » est absente de Revenus').toContain('total');
    // Le MRR reste HT · la tête d'écran ne bouge pas.
    expect(texte(html)).toContain(eur(MRR_HT));
    // [libellé, vente, abonnés, MRR HT, TVA due (estimée), TTC au tarif]
    expect(html, 'l’en-tête affirme une TVA « collectée » ou un TTC « encaissé »').toContain('<span title="TVA due estimée');
    expect(texte(html), 'l’en-tête ne dit pas « TVA due (estimée) » et « TTC au tarif »').toMatch(/TVA due \(estimée\) TTC au tarif/);
    expect(texte(html), 'une TVA « collectée » ou un TTC « encaissé » que le code ne lit sur aucune facture').not.toMatch(/TVA collectée|TTC encaissé/);
    expect(t.actuelle, 'l’offre actuelle · vendue HT, TVA non connue (le paiement n’en ajoute aucune, le prix Stripe n’est pas lu)').toEqual(['Offre actuelle', 'Vendue HT', '1', eur(99), NON, NON]);
    expect(t.core).toEqual(['Core', '99 € HT', '1', eur(99), NON, NON]);
    expect(t.v2, 'l’offre V2 · vendue TTC, TVA due estimée = TTC − HT').toEqual(['Offre V2', 'Vendue TTC', '3', eur(V2_HT), eur(V2_TVA), eur(V2_TTC)]);
    for (const l of V2) expect(t[l.cle]!.slice(3), `formule ${l.cle}`).toEqual([eur(l.ht), eur(l.tva), eur(l.ttc)]);
    expect(t.total, 'le total ne dit pas que la TVA de l’offre actuelle manque').toEqual(['Total', '', '4', eur(MRR_HT), `${eur(V2_TVA)} · offre actuelle : ${NON}`, `${eur(V2_TTC)} · offre actuelle : ${NON}`]);
    // La TVA de référence est une approximation · l'écran le dit.
    expect(texte(html), 'la TVA de référence n’est pas dite approximative, ou la note sur les autres pays est inexacte').toContain('TVA due estimée · retirée du TTC au taux de référence 20 % (France), une approximation : un client d’un autre pays paie le même TTC avec la TVA que Stripe Tax y applique (parfois aucune) ; un professionnel de l’UE en autoliquidation n’en paie aucune.');
    expect(texte(html)).toContain('le paiement n’active ni Stripe Tax ni taux de TVA');
  });

  it('export CSV · « TVA due (estimée) / mois » et « TTC au tarif / mois » à côté de « MRR HT », mêmes cellules que la table « TVA »', async () => {
    const r = await exporterTourAction({ ecran: 'rentabilite' });
    if (!r.ok) throw new Error(r.message);
    const [entete, ...lignes] = relire(r.csv);
    expect(entete!.slice(3, 6), 'les colonnes TVA et TTC ne suivent pas le MRR HT').toEqual(['MRR HT', 'TVA due (estimée) / mois', 'TTC au tarif / mois']);
    const par = Object.fromEntries(lignes.map((l) => [l[0], l.slice(3, 6)]));
    expect(par.Core).toEqual([eur(99), NON, NON]);
    expect(par.Agence).toEqual([eur(107.5), eur(21.5), eur(129)]);
    expect(par.Pro).toEqual([eur(28.58), eur(5.72), eur(34.3)]);
    expect(par.Essentiel).toEqual([eur(24.17), eur(4.83), eur(29)]);
  });
});
