// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · « Coûts IA & marges » · CHAQUE montant de l'écran se
 * recoupe avec la tuile « Coûts IA · 30 j » (la somme du plafond), sur une
 * VRAIE base (pglite, migrations du dépôt) et la VRAIE page rendue.
 *
 *  · une ligne réconciliée compte pour son FACTURÉ partout · tuile, coûts par
 *    fournisseur, « Où part l'argent », « Derniers appels » (avant · le
 *    tableau des fournisseurs et le détail gardaient le maximum réservé) ;
 *  · « Où part l'argent » somme au total · les postes au-delà de la liste
 *    bornée (12) tiennent dans une ligne « Autres postes » (avant · ils
 *    disparaissaient sans le dire) ;
 *  · la valeur d'un crédit s'écrit 0,005 € (avant · « 0,01 € » au centime,
 *    le double du revenu calculé dans la même table) ;
 *  · le coût par MODÈLE (`/admin/ia-studios`) compte lui aussi le facturé ;
 *  · compteur du plafond illisible (`spentUsd` rejette, `spendStatus` se
 *    replie sur le plafond) · « Où part l'argent » somme toujours au montant
 *    LU, aucun poste fictif « Autres postes » jusqu'à 10 $ pour 0 appel.
 */

const etat = vi.hoisted(() => ({ session: null as unknown, compteurEnPanne: false }));
vi.mock('../lib/founder', async (importOriginal) => (await import('./helpers/fondateurs-codes-de-test')).fondateursCodesDeTest(await importOriginal<typeof import('../lib/founder')>(), ['fondateur-recoupe@exemple.invalid']));
vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  // `depenseDepuis` est le compteur du plafond (`spentUsd`) · on peut le faire tomber pour un rendu.
  const depenseDepuis: typeof actual.depenseDepuis = (...a) => (etat.compteurEnPanne ? Promise.reject(new Error('compteur injoignable')) : actual.depenseDepuis(...a));
  return { ...actual, depenseDepuis, db: await pgMemoire(actual.schema as unknown as Record<string, unknown>) };
});
vi.mock('../lib/auth', () => ({ getSession: async () => etat.session }));
vi.mock('next/navigation', () => ({ redirect: (u: string) => { throw new Error(`redirect ${u}`); }, usePathname: () => '/admin/depenses', useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock('../app/actions/reconciliation-depense', () => ({ reconcilierDepenseAction: async () => ({ statut: 'initial', message: '' }) }));

import { randomUUID } from 'node:crypto';
import { db, schema } from '@tiktrends/db';
import { postesDepense } from '@tiktrends/core';
import CoutsSpatial from '../app/(spatial)/sp/admin/depenses/page';
import { chargerDepenseParFournisseur } from '../app/(spatial)/sp/admin/donnees';
import { avecSpatial } from './spatial/fournisseur';

const FONDATEUR = 'fondateur-recoupe@exemple.invalid';
const ids = { fondateur: randomUUID(), ws: randomUUID() };
const env = { f: process.env.FOUNDER_EMAILS, cap: process.env.AI_SPEND_CAP_USD };
const il = (h: number) => new Date(Date.now() - h * 3_600_000);

const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** La tuile de section dont le titre (h2) commence par `titre`. */
const section = (html: string, titre: string) => {
  const i = html.indexOf(`<h2>${titre}`);
  if (i < 0) return '';
  const debut = html.lastIndexOf('<section', i);
  return html.slice(debut, html.indexOf('</section>', i));
};
/** Les montants en dollars d'un fragment (« 0,312 $ » → 0.312). */
const dollars = (fragment: string) => [...texte(fragment).matchAll(/(\d+(?:[  ]\d{3})*,\d+) \$/g)].map((m) => Number(m[1]!.replace(/[  ]/g, '').replace(',', '.')));
const somme = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) * 1000) / 1000;

let html = '';
let htmlPanne = '';

beforeAll(async () => {
  process.env.FOUNDER_EMAILS = FONDATEUR;
  process.env.AI_SPEND_CAP_USD = '10';
  etat.session = { user: { id: ids.fondateur, email: FONDATEUR, name: 'K' }, workspaceId: ids.ws, workspaceName: 'Espace', role: 'owner', plan: 'business', equipe: null };
  await db!.insert(schema.users).values({ id: ids.fondateur, email: FONDATEUR });
  // Une ligne incertaine réservée 0,42 $, rapprochée de la facture · facturé 0,30 $.
  const [brief] = await db!.insert(schema.aiSpend).values({ provider: 'anthropic', model: 'claude-sonnet-5', action: 'studio:brief', estimatedUsd: 0.42, actualUsd: 0.42, reconcileReason: 'coupure', createdAt: il(2) }).returning();
  await db!.insert(schema.aiSpendReconciliations).values({
    aiSpendId: brief!.id, reservedMicros: 420_000, billedMicros: 300_000, currency: 'USD', providerRef: 'in_recoupe', reason: 'Facture du mois', authorId: ids.fondateur, idempotencyKey: `cle-${randomUUID()}`,
  });
  await db!.insert(schema.aiSpend).values([
    { provider: 'fal', model: 'nano-banana', action: 'studio:image', estimatedUsd: 0.08, actualUsd: 0.08, createdAt: il(1) },
    // Douze petits postes · la liste « Où part l'argent » en lit douze au total, deux restent dehors.
    ...Array.from({ length: 12 }, (_, i) => ({ provider: 'anthropic', model: 'claude-haiku', action: `poste:${String(i + 1).padStart(2, '0')}`, estimatedUsd: 0.001, actualUsd: 0.001, inputTokens: 10, outputTokens: 2, createdAt: il(3) })),
    // Hors fenêtre de 30 jours · ne compte nulle part.
    { provider: 'anthropic', model: 'claude-sonnet-5', action: 'vieux:appel', estimatedUsd: 5, actualUsd: 5, createdAt: il(24 * 40) },
  ]);
  html = renderToStaticMarkup(avecSpatial(await CoutsSpatial({ searchParams: Promise.resolve({}) })));
  etat.compteurEnPanne = true;
  try { htmlPanne = renderToStaticMarkup(avecSpatial(await CoutsSpatial({ searchParams: Promise.resolve({}) }))); } finally { etat.compteurEnPanne = false; }
});
afterAll(() => {
  for (const [k, v] of [['FOUNDER_EMAILS', env.f], ['AI_SPEND_CAP_USD', env.cap]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

describe('Coûts IA & marges · les montants se recoupent avec la tuile', () => {
  it('la tuile « Coûts IA · 30 j » compte le facturé de la ligne réconciliée', () => {
    // 0,30 (facturé) + 0,08 + 12 × 0,001 = 0,392 $.
    expect(texte(html)).toContain('Coûts IA · 30 j 0,392 $ 14 appels');
  });

  it('« Coûts par fournisseur » somme à la tuile · Anthropic au facturé, pas au réservé', () => {
    const s = section(html, 'Coûts par fournisseur');
    expect(s, 'section « Coûts par fournisseur » absente').not.toBe('');
    expect(dollars(s), 'les fournisseurs gardent le maximum réservé d’une ligne réconciliée').toEqual([0.312, 0.08]);
    expect(somme(dollars(s))).toBe(0.392);
  });

  it('« Où part l’argent » somme à la tuile · les postes hors liste tiennent dans « Autres postes »', () => {
    const s = section(html, 'Où part l’argent');
    expect(s, 'section « Où part l’argent » absente').not.toBe('');
    expect(somme(dollars(s)), 'la liste des postes ne somme pas au total de la tuile').toBe(0.392);
    expect(texte(s)).toMatch(/Autres postes 0,002 \$ 2 appels/);
  });

  it('« Derniers appels » · la ligne réconciliée coûte son facturé', () => {
    const s = section(html, 'Derniers appels');
    const t = document.createElement('template'); t.innerHTML = s;
    const brief = [...t.content.querySelectorAll('.atr')].map((e) => e.textContent!.replace(/\s+/g, ' ')).find((x) => x.includes('studio:brief'));
    expect(brief, 'l’appel réconcilié n’est pas listé').toBeDefined();
    expect(brief, 'le détail affiche le maximum réservé au lieu du facturé').toContain('0,300 $');
    expect(brief).not.toContain('0,420 $');
  });

  it('la valeur d’un crédit s’écrit au millième · 0,005 €, pas 0,01 €', () => {
    expect(texte(html)).toContain('Valeur d’un crédit : 0,005 €');
    expect(texte(html)).not.toContain('Valeur d’un crédit : 0,01 €');
  });
});

describe('Coût par modèle (/admin/ia-studios) · au facturé', () => {
  it('le modèle de la ligne réconciliée coûte son facturé (0,30 $), pas le réservé (0,42 $)', async () => {
    const { modeles } = await chargerDepenseParFournisseur(new Date());
    const usd = (m: string) => Math.round((modeles.find((x) => x.modele === m)?.usd ?? Number.NaN) * 1000) / 1000;
    expect(usd('claude-sonnet-5'), 'le coût par modèle garde le maximum réservé d’une ligne réconciliée').toBe(0.3);
    expect(usd('claude-haiku')).toBe(0.012);
    expect(usd('nano-banana')).toBe(0.08);
  });
});

describe('Compteur du plafond illisible · aucun poste fictif', () => {
  it('le repli de `spendStatus` sur le plafond est bien exercé (la tuile affiche 10,00 $)', () => {
    expect(texte(htmlPanne), 'le compteur n’est pas tombé · le cas de panne n’est pas rendu').toContain('Coûts IA · 30 j 10,00 $');
  });
  it('« Où part l’argent » somme au montant lu (0,392 $) · « Autres postes » garde 0,002 $ pour 2 appels', () => {
    const s = section(htmlPanne, 'Où part l’argent');
    expect(s, 'section « Où part l’argent » absente').not.toBe('');
    expect(somme(dollars(s)), 'un poste fictif comble l’écart jusqu’au plafond').toBe(0.392);
    expect(texte(s)).toMatch(/Autres postes 0,002 \$ 2 appels/);
  });
});

describe('postesDepense · la règle du reste', () => {
  it('aucune ligne « Autres postes » quand la liste couvre déjà le total', () => {
    const l = postesDepense([{ action: 'a', usd: 0.3, calls: 2 }, { action: 'b', usd: 0.1, calls: 1 }], { usd: 0.4, appels: 3 });
    expect(l.map((x) => x.poste)).toEqual(['a', 'b']);
    expect(l.map((x) => Math.round(x.part))).toEqual([75, 25]);
  });
  it('un reste d’appels à 0 $ (dépense rendue) se dit aussi · les appels se recoupent', () => {
    const l = postesDepense([{ action: 'a', usd: 0.3, calls: 1 }], { usd: 0.3, appels: 2 });
    expect(l.at(-1)).toMatchObject({ poste: 'Autres postes', usd: 0, appels: 1, reste: true });
  });
  it('total nul · parts à 0, jamais une division par zéro', () => {
    expect(postesDepense([], { usd: 0, appels: 0 })).toEqual([]);
  });
});
