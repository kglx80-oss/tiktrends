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
  // L2 · la liste publique des styles se construit depuis le catalogue · serveur seulement.
  'stylesPublics',
  // Le texte des 14 directions artistiques (`ad-directions.ts`).
  'AD_DIRECTIONS', 'directionByKey',
];

describe('L1 · le catalogue des styles n’est pas exporté par le baril du noyau', () => {
  it('aucun export du baril ne donne accès au catalogue ni à une fonction qui rend du texte de style', async () => {
    const baril = Object.keys(await import('@tiktrends/core'));
    expect(baril.length).toBeGreaterThan(100);
    for (const nom of INTERDITS) expect(baril, `« ${nom} » est exporté par le baril @tiktrends/core · son texte part dans le JS client`).not.toContain(nom);
  });

  it('les modules serveur, eux, les exposent', async () => {
    const serveur = [...Object.keys(await import('../lib/studios/styles')), ...Object.keys(await import('../lib/studios/directions'))];
    for (const nom of INTERDITS) expect(serveur, `« ${nom} » absent des modules serveur`).toContain(nom);
  });
});

describe('L2 · la liste des styles passée au client ne porte aucun texte de style', () => {
  it('stylesPublics · identifiant, version, libellé et modes seulement · aucun fragment, aucune indication', async () => {
    const { stylesPublics, CATALOGUE_STYLES, RECETTES_STYLE_PACK } = await import('../lib/studios/styles');
    const { AD_DIRECTIONS } = await import('../lib/studios/directions');
    const liste = stylesPublics();
    expect(liste).toHaveLength(CATALOGUE_STYLES.length);
    for (const s of liste) expect(Object.keys(s).sort(), s.id).toEqual(['id', 'libelle', 'modes', 'version']);
    const json = JSON.stringify(liste);
    const secrets = [
      ...CATALOGUE_STYLES.flatMap((s) => Object.values(s.fragments).filter((t): t is string => typeof t === 'string')),
      ...AD_DIRECTIONS.map((d) => d.hint),
      ...RECETTES_STYLE_PACK.flatMap((r) => [r.material, r.lighting, r.composition]),
    ];
    expect(secrets.length).toBeGreaterThan(80);
    const fuites = secrets.filter((t) => json.includes(t) || Array.from({ length: Math.max(0, t.length - 23) }, (_, i) => t.slice(i, i + 24)).some((f) => json.includes(f)));
    expect(fuites, 'texte de style dans la liste publique').toEqual([]);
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
/**
 * Le chemin profond, écrit en morceaux pour que ce test ne se dénonce pas
 * lui-même · par le paquet (`@tiktrends/core/src/…`) OU par chemin relatif
 * (`…/packages/core/src/…`), les deux atteignent le même module.
 */
const RACINE_CORE = String.raw`(?:@tiktrends/core|packages/core)/src/`;
const PROFOND = new RegExp(RACINE_CORE + ['studios', 'styles'].join('/'));
/** Le CODE d'une source · ses commentaires retirés (un chemin cité dans un commentaire n'importe rien). */
const code = (p: string): string => readFileSync(join(APPS, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('L1 · le catalogue n’est atteint par chemin profond que depuis le module serveur', () => {
  it('aucune source de apps/ n’importe le catalogue par chemin profond, sauf lib/studios/styles.ts (server-only) et le worker', () => {
    const toutes = sources(APPS).map((p) => relative(APPS, p));
    expect(toutes.length, 'aucune source lue · le parcours de apps/ est cassé').toBeGreaterThan(500);
    const fautifs = toutes.filter((p) => PROFOND.test(code(p)) && !AUTORISES.includes(p));
    expect(fautifs, `chemin profond vers le catalogue hors du module serveur : ${fautifs.join(', ')}`).toEqual([]);
    expect(readFileSync(join(APPS, AUTORISES[0]!), 'utf8')).toMatch(/^import 'server-only';/);
  });

  it('aucune source de apps/ n’importe le texte des directions par chemin profond, sauf lib/studios/directions.ts (server-only)', () => {
    // Le chemin profond, écrit en morceaux · `ad-directions-publiques` (sans texte) n'est pas visé.
    const directions = new RegExp(RACINE_CORE + 'ad-directions' + String.raw`(?![-\w])`);
    const autorise = 'web/lib/studios/directions.ts';
    const fautifs = sources(APPS).map((p) => relative(APPS, p)).filter((p) => directions.test(code(p)) && p !== autorise);
    expect(fautifs, `chemin profond vers le texte des directions hors du module serveur : ${fautifs.join(', ')}`).toEqual([]);
    expect(readFileSync(join(APPS, autorise), 'utf8')).toMatch(/^import 'server-only';/);
  });
});
