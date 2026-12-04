import { describe, expect, it } from 'vitest';
import { marqueActiveResolue } from '../src/marque-active';
import { marquesAccessibles } from '../src/studios/portee';

/**
 * La marque active · le cookie s'il désigne une marque accessible, sinon la
 * seule marque accessible, sinon aucune. Relevé de #1179 · une connexion neuve
 * (sans cookie) sur un espace à une seule marque affichait « Aucune marque
 * active ».
 */
const resolue = (accessibles: string[], cookie?: string | null) => marqueActiveResolue({ accessibles, cookie });

describe('marque active · cookie et marques accessibles', () => {
  it('zéro marque · aucune, quel que soit le cookie', () => {
    expect(resolue([])).toBeNull();
    expect(resolue([], 'a1'), 'un cookie honoré sans aucune marque accessible').toBeNull();
  });

  it('une seule marque · elle, sans cookie, avec un cookie vide, invalide ou étranger', () => {
    expect(resolue(['a1']), 'une seule marque et pas de cookie · « Aucune marque active »').toBe('a1');
    expect(resolue(['a1'], ''), 'cookie vide').toBe('a1');
    expect(resolue(['a1'], 'inconnue'), 'cookie invalide').toBe('a1');
    expect(resolue(['a1'], 'b1'), 'cookie d’un autre espace · honoré, ou la seule marque perdue').toBe('a1');
    expect(resolue(['a1'], 'a1')).toBe('a1');
  });

  it('deux marques · le cookie valide tranche, sinon aucune · jamais devinée', () => {
    expect(resolue(['a1', 'a2']), 'une marque devinée parmi deux').toBeNull();
    expect(resolue(['a1', 'a2'], 'inconnue'), 'cookie invalide · une marque devinée').toBeNull();
    expect(resolue(['a1', 'a2'], 'b1'), 'cookie étranger honoré').toBeNull();
    expect(resolue(['a1', 'a2'], 'a2')).toBe('a2');
    expect(resolue(['a1', 'a2'], 'a1')).toBe('a1');
  });

  it('un doublon dans la liste ne compte qu’une fois', () => {
    expect(resolue(['a1', 'a1'])).toBe('a1');
  });

  it('droits compris · une marque restreinte n’est ni honorée ni devinée', () => {
    const espace = ['a1', 'a2'];
    const restreint = marquesAccessibles({ marquesDuWorkspace: espace, restrictionsMarque: ['a1'] });
    expect(resolue(restreint, 'a2'), 'cookie sur une marque sans droit · honoré').toBe('a1');
    expect(resolue(restreint)).toBe('a1');
    const incoherent = marquesAccessibles({ marquesDuWorkspace: ['a1'], restrictionsMarque: ['x9'] });
    expect(resolue(incoherent), 'restriction hors espace · la seule marque de l’espace devinée sans droit').toBeNull();
    expect(resolue(incoherent, 'a1'), 'restriction hors espace · cookie honoré sans droit').toBeNull();
  });
});
