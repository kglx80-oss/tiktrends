import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

/**
 * L1/L3 · le texte des styles reste SERVEUR. Next transpile `@tiktrends/core`
 * pour le navigateur et embarque tout module ATTEINT depuis son baril (un
 * module évalué au chargement ne s'élague pas). Ne pas exporter le catalogue
 * ne suffit donc pas : aucun module du baril ne doit l'IMPORTER (valeur), même
 * indirectement · c'est par là que `fal-image.ts` l'aurait fait partir.
 *
 * Garde de RÉSULTAT · le graphe d'import réel, relu depuis `src/index.ts`
 * (les `import type` sont effacés à la compilation et ne comptent pas).
 */
const SRC = resolve(__dirname, '..', 'src');
const SECRETS = ['studios/styles/catalogue.ts', 'studios/styles/fige.ts', 'studios/styles/index.ts'];

function resoudre(depuis: string, spec: string): string | null {
  const base = resolve(dirname(depuis), spec);
  for (const c of [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

/** Les imports et réexports qui chargent du code à l'exécution · relatifs seulement (le noyau n'en a pas d'autres vers lui-même). */
function importsValeur(fichier: string): string[] {
  const texte = readFileSync(fichier, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out: string[] = [];
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?([\s\S]*?)\s*from\s*['"](\.[^'"]+)['"]|(?:^|\n)\s*import\s*['"](\.[^'"]+)['"]/g;
  for (let m = re.exec(texte); m; m = re.exec(texte)) {
    if (m[5]) { out.push(m[5]); continue; }
    if (m[2]) continue; // `import type … from` / `export type … from` : effacé
    const liste = m[3] ?? '';
    // `import { type A, type B } from` : uniquement des types, effacé.
    const accolades = /^\{([\s\S]*)\}$/.exec(liste.trim());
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

describe('le baril du noyau n’atteint pas le catalogue des styles', () => {
  it('aucun module atteint depuis src/index.ts n’importe le catalogue ni ce qui le lit', () => {
    const atteints = graphe(join(SRC, 'index.ts'));
    expect(atteints.size, 'graphe d’import anormalement petit · le lecteur ne suit plus les imports').toBeGreaterThan(300);
    for (const s of SECRETS) {
      const p = join(SRC, s);
      expect(atteints.has(p), `${s} est atteint depuis le baril (importé par ${atteints.get(p)}) · le texte des styles part dans le JS client`).toBe(false);
    }
    // La forme (sans texte) y est, elle.
    expect(atteints.has(join(SRC, 'studios/styles/forme.ts'))).toBe(true);
  });
});
