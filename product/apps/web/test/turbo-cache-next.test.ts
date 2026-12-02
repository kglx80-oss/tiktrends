import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';

/**
 * Le cache Turbo ne doit pas archiver `.next/cache` (cache webpack de Next).
 *
 * Pourquoi · `turbo.json` déclarait `".next/**"` en sortie de `build` : chaque
 * build de `@tiktrends/web` archivait aussi `.next/cache`, que Next régénère
 * seul et dont il recommande l'exclusion. 24 Go accumulés dans
 * `.turbo/cache` sur la machine de développement (nettoyés le 2/12).
 * Mesure de l'archive web#build : voir la PR (avant / après).
 *
 * La CI ne restaure pas `.turbo` (aucune action de cache dans
 * `.github/workflows/ci.yml`) et l'image Docker construit par
 * `pnpm --filter @tiktrends/web build` (sans Turbo) : rien ne dépend de
 * `.next/cache` rejoué par Turbo.
 *
 * On lit le VRAI `turbo.json` et on applique ses globs (positifs, puis
 * exclusions `!`) à des chemins réels d'un build Next : le cache doit tomber
 * dehors, le reste du build rester dedans.
 *
 * Mutations faites (copie mktemp, restaurée, diff vide) :
 *  - retirer `"!.next/cache/**"` ⇒ « .next/cache/… serait archivé » ;
 *  - remplacer `".next/**"` par `"!.next/**"` ⇒ « .next/BUILD_ID ne serait
 *    plus archivé » ;
 *  - ajouter `"@tiktrends/web#build"` à la racine, ou un `apps/web/turbo.json`
 *    qui redéclare `outputs` ⇒ « surcharge … » (Turbo la préférerait à
 *    `tasks.build`, la garde ne la lirait pas).
 *
 * La règle d'appariement est plus stricte que Turbo sur `!.next/cache` et
 * `!.next/cache/*` (Turbo excluent aussi le sous-arbre) · faux rouge possible,
 * jamais faux vert.
 */

const TURBO = join(__dirname, '..', '..', '..', 'turbo.json');

function sortiesDuBuild(): string[] {
  const conf = JSON.parse(readFileSync(TURBO, 'utf8')) as { tasks: Record<string, { outputs?: string[] }> };
  return conf.tasks.build?.outputs ?? [];
}

/** Turbo archive un fichier s'il répond à un glob positif et à aucune exclusion `!`. */
function archive(sorties: string[], chemin: string): boolean {
  const positifs = sorties.filter((g) => !g.startsWith('!'));
  const exclus = sorties.filter((g) => g.startsWith('!')).map((g) => g.slice(1));
  return positifs.some((g) => matchesGlob(chemin, g)) && !exclus.some((g) => matchesGlob(chemin, g));
}

const CACHE_NEXT = [
  '.next/cache/webpack/client-production/0.pack',
  '.next/cache/webpack/server-production/index.pack.gz',
  '.next/cache/images/abc/60.webp',
  '.next/cache/fetch-cache/0123',
];

const BUILD_NEXT = [
  '.next/BUILD_ID',
  '.next/server/app/page.js',
  '.next/static/chunks/main.js',
  '.next/standalone/apps/web/server.js',
  '.next/types/routes.d.ts',
  '.next/trace',
  'dist/index.js',
];

describe('turbo.json · sorties de build', () => {
  it('.next/cache n’est jamais archivé dans le cache Turbo', () => {
    const s = sortiesDuBuild();
    for (const c of CACHE_NEXT) expect(archive(s, c), `${c} serait archivé (sorties : ${JSON.stringify(s)})`).toBe(false);
  });

  it('le reste du build Next et des paquets reste archivé', () => {
    const s = sortiesDuBuild();
    for (const c of BUILD_NEXT) expect(archive(s, c), `${c} ne serait plus archivé (sorties : ${JSON.stringify(s)})`).toBe(true);
  });
});

const RACINE = join(__dirname, '..', '..', '..');

/** Les tâches qui pourraient redéfinir les sorties d'un build sans passer par `tasks.build`. */
function surchargesDuBuild(): string[] {
  const trouvees: string[] = [];
  const racine = JSON.parse(readFileSync(TURBO, 'utf8')) as { tasks: Record<string, unknown> };
  for (const cle of Object.keys(racine.tasks)) if (cle.endsWith('#build')) trouvees.push(`turbo.json · ${cle}`);
  for (const dossier of ['apps', 'packages']) {
    for (const paquet of readdirSync(join(RACINE, dossier))) {
      const f = join(RACINE, dossier, paquet, 'turbo.json');
      if (!existsSync(f)) continue;
      const conf = JSON.parse(readFileSync(f, 'utf8')) as { tasks?: Record<string, { outputs?: unknown }> };
      for (const [cle, t] of Object.entries(conf.tasks ?? {})) {
        if ((cle === 'build' || cle.endsWith('#build')) && t?.outputs !== undefined) trouvees.push(`${dossier}/${paquet}/turbo.json · ${cle}`);
      }
    }
  }
  return trouvees;
}

describe('turbo.json · aucune surcharge ne contourne les sorties de build', () => {
  it('ni tâche `<paquet>#build` à la racine, ni `turbo.json` de paquet qui redéclare `outputs`', () => {
    const s = surchargesDuBuild();
    expect(s, `surcharge des sorties de build hors de \`tasks.build\` (la garde ne la lit pas, Turbo la préfère) : ${s.join(' ; ')}`).toEqual([]);
  });
});
