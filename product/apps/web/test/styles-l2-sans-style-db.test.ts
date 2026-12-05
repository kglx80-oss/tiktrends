import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { preparateurFal } from '../../workers/src/studios/fournisseurs';

/**
 * L2 · NON-RÉGRESSION · un brief SANS style choisi (aucun `styleRef`), avec le
 * choix automatique ÉTEINT (défaut), produit au caractère près ce que `main`
 * produisait : l'appel texte `image.compile` (tous ses messages), la consigne
 * compilée et le corps fal posté par le worker.
 *
 * La capture de référence (`fixtures/styles-l2-sans-style-main.json`) a été
 * PRISE SUR MAIN (6cb383ab) en lançant ce même fichier avec
 * `ECRIRE_CAPTURE_L2=1`, avant toute modification du lot L2. Les identifiants
 * tirés au hasard (projets, versions, médias, compilations), les empreintes
 * SHA-256 et références de photo qui en dérivent, et le suffixe aléatoire du
 * titre sont remplacés par des repères stables, dans l'ordre de première
 * apparition · rien d'autre n'est normalisé (le texte des prompts, jamais).
 */

const etat = vi.hoisted(() => ({ ids: null as unknown as import('./studios-semis').IdsStudios, session: null as unknown }));
vi.hoisted(() => {
  const { randomUUID } = require('node:crypto') as typeof import('node:crypto');
  const u = () => randomUUID();
  etat.ids = { wsA: u(), wsB: u(), brandA1: u(), brandA2: u(), brandB1: u(), ua: u(), uv: u(), ur: u(), ub: u() };
});

vi.mock('@tiktrends/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tiktrends/db')>();
  const { pgMemoire } = await import('./helpers/pg-memoire');
  const db = await pgMemoire(actual.schema as unknown as Record<string, unknown>);
  return { ...actual, db };
});
vi.mock('../lib/auth', () => ({ getSession: async () => etat.session }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

import { db, schema, eq } from '@tiktrends/db';
import type { ChangementPatch } from '@tiktrends/core';
import { enregistrerVersion } from '../lib/studios/depot';
import * as depotPrompts from '../lib/studios/prompts/depot-prompts';
import { chargerCatalogueProjet } from '../lib/studios/produit/catalogue';
import { epinglerProduitPour } from '../lib/studios/produit/commandes';
import { compilerEtAttesterPour, retenirConsignePour } from '../lib/studios/image/consigne';
import { preparerLotImagesPour } from '../lib/studios/image/lot-images';
import { approuverLotImagesPour } from '../lib/studios/image/lot-images';
import { semer, session } from './studios-semis';
import { acteurPlateforme, publierRegistreDeTest } from './l2-outils';
import { adaptateurSimule } from './l2-adaptateur-simule';
import { ctxDe } from './l4a-outils';
import { semerCatalogue, projetStatique, type Catalogue } from './l5c-outils';
import type { AppelModele } from '../lib/studios/prompts/adaptateur';
import type { BaseStudio } from '../lib/studios/execution/types';

const ids = etat.ids;
const base = db as unknown as BaseStudio;
const T = new Date('2026-10-08T10:00:00Z');
const O = { veilleOuverte: true, maintenant: T };
const appelsTexte: AppelModele[] = [];
const deps = {
  adaptateur: adaptateurSimule((a) => {
    appelsTexte.push(a);
    const ti = JSON.parse(a.messages[2]!.contenu.split('TASK_INPUTS_JSON=')[1]!) as { referenceIds: string[] };
    return {
      status: 'ready', questions: [], warnings: [], evidenceIds: [],
      result: {
        generationInstruction: 'Scène : coureur portant les lunettes et le bandeau, piste de nuit.', negativeConstraints: ['Pas de texte dans l’image'], needsDeterministicOverlay: true, protectedComponents: ['lunettes', 'bandeau'],
        referenceBindings: ti.referenceIds.map((id) => (id.startsWith('pph_') ? { referenceId: id, role: 'product', scope: 'product' } : { referenceId: id, role: 'style', scope: 'background' })),
      },
    };
  }),
  environnement: 'test' as const, ...O,
};
let cat: Catalogue;
const ctx = () => ctxDe(ids, 'ua');
const MARQUE = { creativeRules: 'Logo toujours en bas à droite.', colors: ['#0A7F5A', '#F4EDE0'], fonts: ['Satoshi'] };

const courante = async (projectId: string) => {
  const [p] = await db.select().from(schema.studioProjects).where(eq(schema.studioProjects.id, projectId));
  const [v] = await db.select().from(schema.studioProjectVersions).where(eq(schema.studioProjectVersions.id, p!.currentVersionId!));
  return v!;
};

/** Les scénarios capturés · aucun ne porte de `styleRef` (les briefs d'avant L2). */
const SCENARIOS: Array<{ nom: string; typographie?: 'entiere'; changes: ChangementPatch[] }> = [
  { nom: 'calques · intention sans style nommé', changes: [{ op: 'replace', path: '/brief/styleIntent', newValue: 'Doux et lumineux', reason: 't' }] },
  {
    nom: 'calques · angle témoignage, intention sans style nommé', changes: [
      { op: 'replace', path: '/brief/styleIntent', newValue: 'Doux et lumineux', reason: 't' },
      { op: 'add', path: '/brief/angle', newValue: 'Depuis que j’utilise ces lunettes, je cours la nuit sans crainte', reason: 't' },
    ],
  },
  { nom: 'calques · style reconnu « Nuit cinématique »', changes: [{ op: 'replace', path: '/brief/styleIntent', newValue: 'Nuit cinématique, ambiance de piste', reason: 't' }] },
  {
    nom: 'pub entière · angle offre, sans style nommé', typographie: 'entiere', changes: [
      { op: 'replace', path: '/brief/styleIntent', newValue: 'Doux et lumineux', reason: 't' },
      { op: 'replace', path: '/brief/texts', newValue: ['Hook (fr) · Voir la piste comme en plein jour', 'CTA (fr) · Découvrir'], reason: 't' },
      { op: 'add', path: '/brief/angle', newValue: '-20 % sur la paire de rentrée', reason: 't' },
    ],
  },
];

async function capturer(s: (typeof SCENARIOS)[number]) {
  const p = await projetStatique(db, ids, cat);
  const c = await chargerCatalogueProjet(ctx(), p.projectId, O);
  if (!c.ok) throw new Error(c.code);
  const photo = c.catalogue.produits.find((x) => x.produit.id === cat.produit.id)!.photos[4]!.assetId;
  const v0 = await courante(p.projectId);
  const e = await epinglerProduitPour(ctx(), { projectId: p.projectId, baseVersionId: v0.id, productId: cat.produit.id, photoId: photo, composants: ['lunettes', 'bandeau'] }, O);
  if (!e.ok) throw new Error(JSON.stringify(e));
  const w = await enregistrerVersion(ctx(), { projectId: p.projectId, baseVersionId: e.version.id, changes: s.changes });
  if (!w.ok) throw new Error(JSON.stringify(w));
  appelsTexte.length = 0;
  const comp = await compilerEtAttesterPour(ctx(), { projectId: p.projectId, mode: 'generative_scene', ...(s.typographie ? { typographie: s.typographie } : {}) }, deps);
  if (!comp.ok || comp.statut !== 'compilee') throw new Error(JSON.stringify(comp));
  const texte = appelsTexte.map((a) => a.messages.map((m) => ({ role: m.role, contenu: m.contenu })));
  const v = await courante(p.projectId);
  const r = await retenirConsignePour(ctx(), { projectId: p.projectId, baseVersionId: v.id, runId: comp.runId });
  if (!r.ok) throw new Error(JSON.stringify(r));
  await db.update(schema.workspaces).set({ creditsBalance: 10000 }).where(eq(schema.workspaces.id, ids.wsA));
  const l = await preparerLotImagesPour(ctx(), { projectId: p.projectId, nombre: 1, controleVision: false }, base, T);
  if (!l.ok) throw new Error(JSON.stringify(l));
  const a = await approuverLotImagesPour(ctx(), { lotId: l.lot.id, empreinte: l.lot.empreinte, creditsAnnonces: l.lot.totalCredits, usdMicrosAnnonces: l.lot.totalUsdMicros, confirme: true }, { base, illimite: false, fournisseurImage: true, plafond: { capUsd: 100, depenseUsd: 0, bloque: false }, maintenant: T });
  if (!a.ok) throw new Error(JSON.stringify(a));
  const reseau = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Aucun transport autorisé dans ce test'));
  try {
    const prep = await preparateurFal(base, { modeles: { generation: 'fal-ai/nano-banana-2', edition: 'fal-ai/nano-banana-2/edit', animation: '' }, stockage: null })({ cleIdempotence: `l2-${s.nom}`, operations: [], parametres: {} }, a.jobs[0]!.id);
    if (!prep.ok) throw new Error(prep.motif);
    expect(reseau).not.toHaveBeenCalled();
    return { nom: s.nom, texte, consigne: comp.consigne, corps: prep.corps };
  } finally {
    reseau.mockRestore();
  }
}

/** Repères stables pour ce qui est tiré au hasard · identifiants, empreintes qui en dérivent et suffixe du titre, rien d'autre. */
function normaliser(x: unknown): unknown {
  const reperes = new Map<string, string>();
  const t = JSON.stringify(x)
    // Identifiants (uuid), empreintes SHA-256 et références de photo produit qui en dérivent.
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[0-9a-f]{64}\b|\bpph_[0-9a-f]+\b/gi, (u) => {
      const k = u.toLowerCase();
      if (!reperes.has(k)) reperes.set(k, `<id${reperes.size + 1}>`);
      return reperes.get(k)!;
    })
    .replace(/rentrée [0-9a-f]{4}/g, 'rentrée <xxxx>');
  return JSON.parse(t);
}

const FIXTURE = join(__dirname, 'fixtures', 'styles-l2-sans-style-main.json');

beforeAll(async () => {
  process.env.ANTHROPIC_API_KEY = 'cle-factice-styles-l2';
  await semer(db, schema, ids);
  cat = await semerCatalogue(db, ids);
  await publierRegistreDeTest(depotPrompts, acteurPlateforme());
  etat.session = session(ids, 'ua');
  await db.update(schema.brands).set(MARQUE).where(eq(schema.brands.id, ids.brandA1));
});

describe('L2 · sans style choisi, la sortie est celle de main au caractère près', () => {
  it('appel texte, consigne et corps fal identiques à la capture prise sur main', async () => {
    const captures = [];
    for (const s of SCENARIOS) captures.push(await capturer(s));
    const obtenu = normaliser(captures);
    if (process.env.ECRIRE_CAPTURE_L2 === '1') writeFileSync(FIXTURE, `${JSON.stringify(obtenu, null, 2)}\n`);
    const attendu = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Array<{ nom: string }>;
    expect(attendu.map((x) => x.nom)).toEqual(SCENARIOS.map((s) => s.nom));
    (obtenu as unknown[]).forEach((o, i) => expect(JSON.stringify(o, null, 2), `scénario « ${SCENARIOS[i]!.nom} » · sortie différente de main`).toBe(JSON.stringify(attendu[i], null, 2)));
  });
});
