import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

/**
 * Le texte des styles reste SERVEUR. Next transpile `@tiktrends/core` pour le
 * navigateur et embarque tout module ATTEINT depuis son baril (un module
 * évalué au chargement ne s'élague pas). Ne pas exporter le catalogue ne
 * suffit donc pas : aucun module du baril ne doit l'IMPORTER (valeur, ou
 * import à effet de bord), même indirectement.
 *
 * Garde de RÉSULTAT · le graphe d'import réel, relu depuis `src/index.ts`
 * (les `import type` sont effacés à la compilation et ne comptent pas). Tout
 * module de `src/studios/styles/` est secret, sauf ceux déclarés SANS TEXTE.
 */
const SRC = resolve(__dirname, '..', 'src');
const DOSSIER_STYLES = join(SRC, 'studios', 'styles');
/** Modules de `studios/styles/` qui ne portent aucun texte de style · seuls admis dans le baril. */
const SANS_TEXTE = ['forme.ts'];
/** Le texte des 14 directions artistiques · hors du baril lui aussi (seuls clés et libellés y restent, `ad-directions-publiques.ts`). */
const FRAGMENTS_DIRECTIONS = join(SRC, 'ad-directions.ts');
const SECRETS = [
  ...readdirSync(DOSSIER_STYLES).filter((n) => /\.tsx?$/.test(n) && !SANS_TEXTE.includes(n)).map((n) => join(DOSSIER_STYLES, n)),
  FRAGMENTS_DIRECTIONS,
];

function resoudre(depuis: string, spec: string): string | null {
  const base = resolve(dirname(depuis), spec);
  for (const c of [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

/** Les imports et réexports qui chargent du code à l'exécution · relatifs seulement. */
function importsValeur(fichier: string): string[] {
  const texte = readFileSync(fichier, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out: string[] = [];
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?([\s\S]*?)\s*from\s*['"](\.[^'"]+)['"]|(?:^|\n)\s*import\s*['"](\.[^'"]+)['"]/g;
  for (let m = re.exec(texte); m; m = re.exec(texte)) {
    if (m[5]) { out.push(m[5]); continue; } // import à effet de bord
    if (m[2]) continue; // `import type … from` / `export type … from` : effacé
    const accolades = /^\{([\s\S]*)\}$/.exec((m[3] ?? '').trim());
    if (accolades && accolades[1]!.split(',').map((x) => x.trim()).filter(Boolean).every((x) => x.startsWith('type '))) continue;
    out.push(m[4]!);
  }
  return out;
}

function graphe(entree: string): Map<string, string> {
  const vus = new Map<string, string>([[entree, '(baril)']]);
  const pile = [entree];
  while (pile.length) {
    const f = pile.pop()!;
    for (const spec of importsValeur(f)) {
      const cible = resoudre(f, spec);
      if (cible && !vus.has(cible)) { vus.set(cible, relative(SRC, f)); pile.push(cible); }
    }
  }
  return vus;
}

describe('le baril du noyau n’atteint aucun module de texte de style', () => {
  it('aucun module atteint depuis src/index.ts n’importe un module secret de studios/styles/', () => {
    const atteints = graphe(join(SRC, 'index.ts'));
    expect(atteints.size, 'graphe d’import anormalement petit · le lecteur ne suit plus les imports').toBeGreaterThan(300);
    expect(SECRETS.length, 'aucun module secret trouvé dans studios/styles/').toBeGreaterThan(1);
    expect(atteints.has(join(SRC, 'ad-directions-publiques.ts')), 'les clés et libellés des directions ne sont plus dans le baril').toBe(true);
    for (const p of SECRETS) {
      expect(atteints.has(p), `${relative(SRC, p)} est atteint depuis le baril (importé par ${atteints.get(p)}) · le texte des styles part dans le JS client`).toBe(false);
    }
  });
});
