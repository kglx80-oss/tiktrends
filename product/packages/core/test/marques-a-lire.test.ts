import { describe, expect, it } from 'vitest';
import { marquesALire } from '../src/marques-a-lire';

/**
 * Les marques à lire · la marque active si elle est accessible ; sans marque
 * active, `'toutes'` pour qui n'a AUCUNE restriction (aucun filtre posé, la
 * requête d'avant), sinon ses seules marques accessibles. Le défaut réparé ·
 * « Toutes les marques » rendait tout l'espace à un membre restreint.
 */
const espace = ['a', 'b', 'c'];
const lire = (active: string | null, restrictionsMarque: string[], marquesDuWorkspace: string[] = espace) =>
  marquesALire({ active, marquesDuWorkspace, restrictionsMarque });

describe('marques à lire · marque active, marques de l’espace, restrictions', () => {
  it('sans restriction ni marque active · « toutes » (aucun filtre, droits acquis)', () => {
    expect(lire(null, [])).toBe('toutes');
    expect(lire(null, [], []), 'un espace sans marque reste sans filtre').toBe('toutes');
  });

  it('restreint, sans marque active · SES marques seulement, jamais « toutes »', () => {
    expect(lire(null, ['a']), 'un membre restreint à A lit tout l’espace sans marque active').toEqual(['a']);
    expect(lire(null, ['a', 'c'])).toEqual(['a', 'c']);
  });

  it('une restriction hors de l’espace (donnée incohérente) ne rouvre rien', () => {
    expect(lire(null, ['z']), 'une restriction étrangère rouvre tout l’espace').toEqual([]);
    expect(lire(null, ['z', 'b'])).toEqual(['b']);
  });

  it('une marque active accessible · elle seule, restreint ou non', () => {
    expect(lire('b', [])).toEqual(['b']);
    expect(lire('a', ['a'])).toEqual(['a']);
  });

  it('une marque active NON accessible (restreinte, autre espace) · aucune', () => {
    expect(lire('b', ['a']), 'une marque active interdite est lue').toEqual([]);
    expect(lire('z', []), 'une marque d’un autre espace est lue').toEqual([]);
  });

  it('les doublons de l’espace ne doublent rien', () => {
    expect(lire(null, ['a'], ['a', 'a', 'b'])).toEqual(['a']);
  });
});
