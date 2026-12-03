// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · la tuile « Marge brute » affiche un PIRE CAS sous
 * hypothèse, frais compris (décision du 03/12 · « au plus réel, et au plus
 * prudent pour décider des prix »). VRAIES pages rendues sur pglite
 * (migrations du dépôt).
 *
 * Avant · la tuile (vue d'ensemble, Coûts IA) affichait la marge au markup
 * cible (`crédits × 0,005 € ÷ 3`), 63,1 % pour un Core seul (62,4 % depuis que
 * Stripe Billing est compté).
 *
 * Hypothèse dite à l'écran · allocation du mois seule (ni report ni
 * recharges), sur l'action DÉBITÉE la moins margée (les appels inclus sans
 * débit ne comptent pas), frais de traitement et Stripe Billing (sans Stripe
 * Tax · non appliqué aux abonnés basculés par l'échéancier).
 *
 * Chaque chiffre est recalculé ICI, à la main, depuis le barème du code ·
 * aucune fonction du noyau n'est appelée pour l'attendu.
 *
 *  · Le coût fournisseur (`COST_MODEL.realEur`) porte des DOLLARS (audit du
 *    29/10) · converti à 0,92 € (`TAUX_USD_EUR`).
 *  · L'action la moins margée par crédit · la vidéo IA, 0,35 $.
 *      - barème actuel · 200 crédits · 0,35 × 0,92 ÷ 200 = 0,00161 € par
 *        crédit (le rapport suit · 0,09 × 0,92 ÷ 60 = 0,00138 €) ;
 *      - barème V2 (formule V2 ET `TARIFS_V2` posé, `regimeTarifaire`) ·
 *        325 crédits · 0,35 × 0,92 ÷ 325 = 0,000991 € (le rapport suit ·
 *        0,09 × 0,92 ÷ 85 = 0,000974 €).
 *    Coût au markup cible · 0,005 € ÷ 3 = 0,001667 € par crédit.
 *  · Frais de paiement · (2,9 % + 0,7 % de Stripe Billing) du montant PRÉLEVÉ
 *    + 0,30 € (03/12 et relecture de #1180 · 129 € TTC pour Agence, 411,60 €
 *    TTC une fois par an pour Pro annuel). Stripe Tax non compté.
 *  · Semis · Core mensuel 99 € HT (20 000 crédits), Plus mensuel 299 € HT
 *    (70 000 crédits), Agence mensuel 129 € TTC = 107,50 € HT (18 500
 *    crédits), Pro ANNUEL 28,58 € HT par mois (49 € TTC − 30 %, TVA retirée ·
 *    7 000 crédits), un Starter gratuit. Plus est là pour qu'aucun attendu ne
 *    tombe à moins de 0,02 point d'un seuil d'arrondi (vérifié ci-dessous) ·
 *    sans lui, le pire cas valait 64,556 %, à 0,006 point.
 *
 *  | Formule | HT     | Frais   | Pire cas actuel | Pire cas V2 | Markup   |
 *  | Core    | 99     | 3,864   | 63,572 %        | (actuel)    | 62,427 % |
 *  | Plus    | 299    | 11,064  | 58,607 %        | (actuel)    | 57,281 % |
 *  | Agence  | 107,50 | 4,944   | 67,694 %        | 78,350 %    | 66,719 % |
 *  | Pro an. | 28,58  | 1,2598  | 56,159 %        | 71,325 %    | 54,771 % |
 *
 *  Pondéré par le MRR (534,08 €) · sans `TARIFS_V2` 61,2 %, avec 64,2 % ·
 *  markup cible 60,0 % dans les deux cas. Le pire cas dépasse le markup ·
 *  c'est le barème, pas une erreur · converti en euros, un crédit vidéo coûte
 *  moins que les 0,001667 € que suppose le markup (et le barème V2 est calé
 *  pour qu'aucun crédit ne coûte plus de 0,001 €).
 */

const etat = vi.hoisted(() => ({ session: null as unknown }));
const ids = vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  return { core: randomUUID(), plus: randomUUID(), agence: randomUUID(), pro: randomUUID(), starter: randomUUID() };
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

const env = { cap: process.env.AI_SPEND_CAP_USD, markup: process.env.CREDIT_MARKUP, v2: process.env.TARIFS_V2 };
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const rendre = async (chemin: string, props: Record<string, unknown> = {}) => {
  const Page = (await import(`../app/(spatial)/sp/${chemin}/page`)).default as (p: Record<string, unknown>) => Promise<React.ReactElement>;
  return texte(renderToStaticMarkup(avecSpatial(await Page(props))));
};

/* ── L'attendu, à la main ─────────────────────────────────────────────── */
const USD_EUR = 0.92;
const PIRE_ACTUEL = (0.35 * USD_EUR) / 200;     // vidéo IA, barème actuel
const PIRE_V2 = (0.35 * USD_EUR) / 325;         // vidéo IA, barème V2
const MARKUP_EUR_PAR_CREDIT = 0.005 / 3;        // valeur d'un crédit ÷ markup cible
const frais = (preleve: number, mois = 1) => (preleve * (0.029 + 0.007) + 0.30) / mois;
const SEMIS = [
  { ht: 99, credits: 20000, v2: false, f: frais(99) },
  { ht: 299, credits: 70000, v2: false, f: frais(299) },
  { ht: 107.5, credits: 18500, v2: true, f: frais(129) },
  { ht: 28.58, credits: 7000, v2: true, f: frais(411.6, 12) },
];
const marge = (ht: number, cout: number, f = frais(ht)) => ((ht - cout - f) / ht) * 100;
const mrr = SEMIS.reduce((s, l) => s + l.ht, 0);
const plancher = (tarifsV2: boolean) => SEMIS.reduce((s, l) => s + marge(l.ht, l.credits * (tarifsV2 && l.v2 ? PIRE_V2 : PIRE_ACTUEL), l.f) * l.ht, 0) / mrr;
const MARKUP = SEMIS.reduce((s, l) => s + marge(l.ht, l.credits * MARKUP_EUR_PAR_CREDIT, l.f) * l.ht, 0) / mrr;
const pct = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

const BASE = 'Pire cas · allocation du mois seule, sur l’action débitée la moins margée, frais de traitement et Stripe Billing · Stripe Tax non compté';
/** Distance d'un pourcentage au plus proche seuil d'arrondi au dixième (x,x5). */
const auSeuil = (x: number) => Math.abs(((x * 10) % 1) - 0.5) / 10;
const TUILE = /Marge brute (\d+,\d) % (.+?) au markup cible : (\d+,\d) %/;

beforeAll(async () => {
  process.env.AI_SPEND_CAP_USD = '10';
  delete process.env.CREDIT_MARKUP;
  delete process.env.TARIFS_V2;
  etat.session = { user: { id: ids.core, email: 'kguilbaux@agence-glx.fr', name: 'K' }, workspaceId: ids.core, workspaceName: 'Core abonné', plan: 'core', role: 'owner', equipe: null };
  const { db, schema } = await import('@tiktrends/db');
  await db!.insert(schema.workspaces).values([
    { id: ids.core, name: 'Core abonné', plan: 'core', stripeSubscriptionId: 'sub_core', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.plus, name: 'Plus mensuel', plan: 'plus', stripeSubscriptionId: 'sub_plus', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.agence, name: 'Agence mensuelle', plan: 'agence', stripeSubscriptionId: 'sub_agence', subscriptionStatus: 'active', billingInterval: 'mensuel' },
    { id: ids.pro, name: 'Pro annuel', plan: 'pro', stripeSubscriptionId: 'sub_pro', subscriptionStatus: 'active', billingInterval: 'annuel' },
    { id: ids.starter, name: 'Starter gratuit', plan: 'starter' },
  ]);
});
afterAll(() => {
  for (const [k, v] of [['AI_SPEND_CAP_USD', env.cap], ['CREDIT_MARKUP', env.markup], ['TARIFS_V2', env.v2]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

describe('Tour de contrôle · la tuile « Marge brute » est le pire cas sous hypothèse, frais compris', () => {
  it('l’attendu, recalculé à la main · Core seul 63,6 % (60,7 % en comptant des dollars comme des euros) ; le semis 61,2 % sans TARIFS_V2, 64,2 % avec, aucun attendu au bord d’un arrondi', () => {
    expect(pct(marge(99, 20000 * PIRE_ACTUEL, frais(99)))).toBe('63,6 %');
    expect(pct(marge(99, 20000 * (0.35 / 200), frais(99)))).toBe('60,7 %');
    expect(pct(marge(99, 20000 * MARKUP_EUR_PAR_CREDIT, frais(99)))).toBe('62,4 %');
    expect(pct(plancher(false))).toBe('61,2 %');
    expect(pct(plancher(true))).toBe('64,2 %');
    expect(pct(MARKUP)).toBe('60,0 %');
    for (const x of [plancher(false), plancher(true), MARKUP]) expect(auSeuil(x), `${x} est à moins de 0,02 point d’un seuil d’arrondi`).toBeGreaterThanOrEqual(0.02);
  });

  for (const [regime, tarifsV2] of [['sans TARIFS_V2 · barème actuel partout', false], ['avec TARIFS_V2 · barème V2 pour Agence et Pro', true]] as const) {
    for (const [ecran, chemin, props] of [
      ['vue d’ensemble', 'admin', {}],
      ['Coûts IA & marges', 'admin/depenses', { searchParams: Promise.resolve({}) }],
    ] as const) {
      it(`${ecran}, ${regime} · la tuile affiche le pire cas, dollars convertis, et la marge au markup cible en second`, async () => {
        if (tarifsV2) process.env.TARIFS_V2 = '1'; else delete process.env.TARIFS_V2;
        const t = await rendre(chemin, props);
        const m = TUILE.exec(t);
        expect(m, `tuile « Marge brute » absente, ou sans la marge au markup cible en second · ${t.slice(t.indexOf('Marge brute'), t.indexOf('Marge brute') + 160)}`).not.toBeNull();
        expect(`${m![1]} %`, 'la tuile n’affiche pas le pire cas (barème du régime, dollars convertis en euros, frais compris)').toBe(pct(plancher(tarifsV2)));
        expect(m![2]!.trim(), 'la tuile ne dit pas l’hypothèse du pire cas').toBe(BASE);
        expect(`${m![3]} %`, 'la marge au markup cible, dite en second, est fausse').toBe(pct(MARKUP));
        expect(t, 'l’ancienne base (markup cible) est encore la valeur principale').not.toContain('Allocation pleine · coût au markup cible');
      });
    }
  }

  it('les libellés du même écran disent que leur marge est au markup cible', async () => {
    delete process.env.TARIFS_V2;
    expect(await rendre('admin'), 'la colonne « Marge » des forfaits ne dit pas sa base (markup cible) à côté de la tuile au pire cas').toContain('Marge · markup cible');
    const r = await rendre('admin/finance');
    expect(r, 'la rentabilité ne dit pas que son coût IA est au markup cible').toContain('Marge = prix − coût IA au markup cible si toute l’allocation est consommée − frais de paiement');
  });
});
