import { describe, it, expect } from 'vitest';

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
