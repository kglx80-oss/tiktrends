import { describe, it, expect } from 'vitest';
import { RECETTES_STYLE_PACK, CATALOGUE_STYLES } from '../lib/studios/styles';
import { chargerSource } from '../lib/studios/prompts/source';

/**
 * L1 · les recettes du catalogue unique des styles (`packages/core/src/studios/styles/catalogue.ts`)
 * sont une COPIE des `styleRecipes` du pack embarqué · le noyau ne lit pas de fichier. Cette garde
 * échoue dès qu'elles divergent (pack réimporté, recette retouchée d'un seul côté).
 */
describe('L1 · recettes du catalogue de styles = pack embarqué', () => {
  it('mêmes ids, versions, titres, matières, lumières, compositions, portées, invariants et interdits, dans le même ordre', () => {
    const pack = chargerSource().pack.styleRecipes.map((r) => ({
      id: r.id, version: r.version, title: r.title, material: r.material, lighting: r.lighting, composition: r.composition,
      scope: r.scope, invariants: r.invariants, forbiddenTransfers: r.forbiddenTransfers,
    }));
    expect(RECETTES_STYLE_PACK.map((r) => ({ ...r, invariants: [...r.invariants], forbiddenTransfers: [...r.forbiddenTransfers] })), 'recettes du catalogue de styles différentes du pack embarqué').toEqual(pack);
    for (const r of pack) expect(CATALOGUE_STYLES.some((s) => s.id === r.id && s.origine === 'recette'), `recette « ${r.id} » absente du catalogue`).toBe(true);
  });
});
