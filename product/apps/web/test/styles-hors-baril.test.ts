import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * L1 · le texte des styles reste SERVEUR. Next transpile `@tiktrends/core`
 * pour le navigateur, et tout module atteint depuis son baril part dans le JS
 * client (vérifié sur un vrai build : le texte des recettes était dans un
 * chunk référencé par 137 pages, `/login` et `/legal` compris). Le catalogue
 * n'est donc atteignable que par `lib/studios/styles.ts` (`server-only`).
 *
 * Garde de RÉSULTAT · les exports réels du baril, relus à l'exécution.
 */
const INTERDITS = [
  'CATALOGUE_STYLES', 'RECETTES_STYLE_PACK', 'blocStyle', 'styleParId', 'empreinteStyle', 'styleAdmis',
  'violationsCatalogueStyles', 'VERSIONS_DIRECTIONS', 'FORMAT_BLOC_STYLE', 'MODES_STYLE',
  // L3 · ce qui lit le catalogue pour figer, recalculer ou choisir un style.
  'figerStyle', 'figerRef', 'motifStyleNonRecalcule', 'styleAFiger', 'CATALOGUE_STYLES_SERVEUR',
];

describe('L1 · le catalogue des styles n’est pas exporté par le baril du noyau', () => {
  it('aucun export du baril ne donne accès au catalogue ni à une fonction qui rend du texte de style', async () => {
    const baril = Object.keys(await import('@tiktrends/core'));
    expect(baril.length).toBeGreaterThan(100);
    for (const nom of INTERDITS) expect(baril, `« ${nom} » est exporté par le baril @tiktrends/core · son texte part dans le JS client`).not.toContain(nom);
  });

  it('le module serveur, lui, les expose', async () => {
    const serveur = await import('../lib/studios/styles');
    for (const nom of INTERDITS) expect(Object.keys(serveur), `« ${nom} » absent du module serveur`).toContain(nom);
  });
});

/** Les sources de `apps/` (web et worker), hors dépendances et sorties de build. */
function sources(dossier: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dossier)) {
    if (n === 'node_modules' || n === '.next' || n.startsWith('.')) continue;
    const p = join(dossier, n);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.(ts|tsx|mts|js|mjs)$/.test(n)) out.push(p);
  }
  return out;
}
const APPS = resolve(process.cwd(), '..');
/**
 * Les seules sources autorisées à atteindre le catalogue par chemin profond ·
 * serveur seulement : le module `server-only` du web, et le worker (processus
 * Node, jamais empaqueté pour le navigateur), qui injecte le catalogue (L3).
 */
const AUTORISES = ['web/lib/studios/styles.ts', 'workers/src/studios/fournisseurs.ts', 'workers/src/studios/formats-attestes.ts'];
/** Le chemin profond, écrit en morceaux pour que ce test ne se dénonce pas lui-même. */
const PROFOND = ['@tiktrends', 'core', 'src', 'studios', 'styles'].join('/');

describe('L1 · le catalogue n’est atteint par chemin profond que depuis le module serveur', () => {
  it('aucune source de apps/ n’importe le catalogue par chemin profond, sauf lib/studios/styles.ts (server-only) et le worker', () => {
    const toutes = sources(APPS).map((p) => relative(APPS, p));
    expect(toutes.length, 'aucune source lue · le parcours de apps/ est cassé').toBeGreaterThan(500);
    const fautifs = toutes.filter((p) => readFileSync(join(APPS, p), 'utf8').includes(PROFOND) && !AUTORISES.includes(p));
    expect(fautifs, `chemin profond vers le catalogue hors du module serveur : ${fautifs.join(', ')}`).toEqual([]);
    expect(readFileSync(join(APPS, AUTORISES[0]!), 'utf8')).toMatch(/^import 'server-only';/);
  });
});
