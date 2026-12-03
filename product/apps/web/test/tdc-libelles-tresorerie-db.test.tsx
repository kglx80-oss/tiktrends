// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · les libellés de trésorerie disent ce que le chiffre
 * calcule. VRAIES pages rendues sur pglite.
 *
 *  · « Marge brute » (vue d'ensemble, Coûts IA) disait « Pire cas · allocation
 *    pleine » · elle est calculée au coût que suppose le markup cible
 *    (`crédits × CREDIT_EUR ÷ markup`, `analyzePlanNet`, qui ne lit pas le
 *    barème et ne fait aucune moyenne), pas au pire cas (`analyzePlanRisk`),
 *    qui est plus bas · le libellé promettait un plancher qu'il ne calculait
 *    pas. Même chose pour « Coût API pire cas » des recommandations, posé à
 *    côté du vrai pire cas ;
 *  · « Pire cas de marge » (recommandations) est calculé hors frais de
 *    paiement · le libellé le dit ;
 *  · « Clients payants » (bloc de l'ancienne page Finance) compte la formule de
 *    chaque espace, payée ou non ;
 *  · « 3 signalaux » · le pluriel de « signal » est « signaux » ;
 *  · « 47% » · l'espace avant % (le reste de l'écran l'écrit « 63,1 % ») ;
 *  · « 0,000 € » · le MRR d'une formule sans abonné, au millième · « 0 € ».
 */

const etat = vi.hoisted(() => ({ session: null as unknown }));
const ids = vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  return { core: randomUUID(), plus: randomUUID() };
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

import { FRAIS_STRIPE_BILLING_PCT, PAYMENT_FEE_FIXED_EUR, PAYMENT_FEE_PCT, analyzePlanRisk, creditMarkup, libelleRisque } from '@tiktrends/core';
import { avecSpatial } from './spatial/fournisseur';

const env = { cap: process.env.AI_SPEND_CAP_USD };
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const rendre = async (chemin: string, props: Record<string, unknown> = {}) => {
  const Page = (await import(`../app/(spatial)/sp/${chemin}/page`)).default as (p: Record<string, unknown>) => Promise<React.ReactElement>;
  return texte(renderToStaticMarkup(avecSpatial(await Page(props))));
};
// Depuis le 03/12, la tuile affiche le pire cas frais compris, puis la marge au markup cible en second (`tdc-marge-plancher-db`).
const MARGE = /Marge brute (\d+,\d) % (.+?) au markup cible : (\d+,\d) %/;
const BASE_PIRE_CAS = 'Pire cas · allocation du mois seule, sur l’action débitée la moins margée, frais de traitement et Stripe Billing · Stripe Tax non compté';

beforeAll(async () => {
  process.env.AI_SPEND_CAP_USD = '10';
  etat.session = { user: { id: ids.core, email: 'kguilbaux@agence-glx.fr', name: 'K' }, workspaceId: ids.core, workspaceName: 'Core abonné', plan: 'core', role: 'owner', equipe: null };
  const { db, schema } = await import('@tiktrends/db');
  // Un Core payant · crédits épuisés, jamais consommé, onboarding non terminé · trois signaux.
  await db!.insert(schema.workspaces).values([
    { id: ids.core, name: 'Core abonné', plan: 'core', stripeSubscriptionId: 'sub_core', subscriptionStatus: 'active', creditsBalance: 0 },
    { id: ids.plus, name: 'Plus sans Stripe', plan: 'plus' },
  ]);
});
afterAll(() => { if (env.cap === undefined) delete process.env.AI_SPEND_CAP_USD; else process.env.AI_SPEND_CAP_USD = env.cap; });

describe('Libellés de trésorerie · le mot dit le calcul', () => {
  it('le pire cas Core, frais compris, dollars convertis en euros', () => {
    // `COST_MODEL.realEur` porte des DOLLARS (audit du 29/10) · converti à 0,92 €, frais de traitement et Stripe Billing (2,9 % + 0,7 % + 0,30 €) · le pire cas Core vaut 63,6 % (60,7 % sans conversion).
    const r = analyzePlanRisk('Core', 99, 20000);
    const pireAvecFrais = ((99 - r.worstRealCostEur * 0.92 - (99 * (PAYMENT_FEE_PCT + FRAIS_STRIPE_BILLING_PCT) + PAYMENT_FEE_FIXED_EUR)) / 99) * 100;
    expect(Math.round(pireAvecFrais * 10) / 10).toBe(63.6);
  });

  it('vue d’ensemble · « Marge brute » dit sa base · le pire cas frais compris, le markup cible en second', async () => {
    const t = await rendre('admin');
    const m = MARGE.exec(t);
    expect(m, 'tuile « Marge brute » absente').not.toBeNull();
    expect(m![1]).toBe('63,6');
    expect(m![2]!.trim(), 'la tuile ne dit pas la base exacte du calcul (pire cas sous hypothèse)').toBe(BASE_PIRE_CAS);
    expect(m![3]).toBe('62,4');
    expect(t).not.toMatch(/Pire cas · allocation pleine/);
    expect(t, 'un « coût moyen du barème » que `analyzePlanNet` ne calcule pas').not.toMatch(/coût moyen/);
  });

  it('Coûts IA & marges · même tuile, même base dite', async () => {
    const t = await rendre('admin/depenses', { searchParams: Promise.resolve({}) });
    expect(MARGE.exec(t)?.[2]?.trim(), 'la tuile ne dit pas la base exacte du calcul (pire cas sous hypothèse)').toBe(BASE_PIRE_CAS);
    expect(t, 'un « coût moyen du barème » que `analyzePlanNet` ne calcule pas').not.toMatch(/coût moyen/);
  });

  it('Revenus · le coût API n’est plus appelé « pire cas », les espaces ne sont plus des « clients payants », « 47 % » espacé', async () => {
    const t = await rendre('admin/finance');
    expect(t, '« Coût API pire cas » posé à côté du vrai pire cas').not.toContain('Coût API pire cas');
    expect(t).toContain('Coût API · allocation pleine 33,33 €');
    expect(t, 'le pire cas de marge est calculé hors frais · le libellé doit le dire').toMatch(/Pire cas de marge · hors frais \d+ % · /);
    expect(t, 'l’intro de Revenus parle d’un « coût moyen du barème »').not.toMatch(/coût moyen/);
    expect(t, 'l’intro ne lit pas le markup réglé (CREDIT_MARKUP)').toContain(`coût au markup cible · ×${creditMarkup().toLocaleString('fr-FR')}, variable CREDIT_MARKUP`);
    expect(t).toContain('Espaces sur formule payante 2');
    expect(t).not.toContain('Clients payants');
    expect(t, 'un pourcentage sans espace avant %').not.toMatch(/\d%/);
    expect(t, 'un zéro écrit au millième').not.toContain('0,000 €');
  });

  it('Inscriptions & comptes · « 3 signaux », jamais « signalaux »', async () => {
    const t = await rendre('admin/signups', { searchParams: Promise.resolve({}) });
    expect(t).toContain('3 signaux');
    expect(t).not.toMatch(/signalaux/);
    expect([0, 1, 2].map(libelleRisque)).toEqual(['Aucun signal', '1 signal', '2 signaux']);
  });
});
