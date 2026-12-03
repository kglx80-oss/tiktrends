import { describe, it, expect } from 'vitest';

/**
 * L3 · la FORME d'un style figé (sans aucun texte de style) est, elle, dans le
 * baril : les règles du noyau (`requeteFalImage`, `parametresDepuisConsigne`,
 * `verdictConsigne`) en ont besoin, et le catalogue leur est injecté. Le
 * contraire · rien de ce qui lit le catalogue n'y est · est gardé par
 * `styles-hors-baril-graphe.test.ts` (graphe d'import, copies du texte) et
 * `apps/web/test/styles-hors-baril.test.ts` (exports réels).
 */
describe('L3 · la forme d’un style figé est exportée par le baril', () => {
  it('sectionStyle, ErreurStyleNonRecalculable et PRIORITE_CHARTE_MARQUE sont dans les exports réels du baril', async () => {
    const baril = Object.keys(await import('../src/index'));
    for (const nom of ['sectionStyle', 'ErreurStyleNonRecalculable', 'PRIORITE_CHARTE_MARQUE', 'violationsStyleFige', 'refStyleDe']) {
      expect(baril, `« ${nom} » (forme d’un style figé, sans texte) absent du baril`).toContain(nom);
    }
  });
});
