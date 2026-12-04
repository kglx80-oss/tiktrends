import { describe, expect, it } from 'vitest';
import { marqueActiveResolue } from '../src/marque-active';
import { marquesAccessibles } from '../src/studios/portee';

/**
 * La marque active · le cookie s'il désigne une marque accessible ; SANS
 * cookie, la seule marque accessible ; sinon aucune. Relevé de #1179 · une
 * connexion neuve (sans cookie) sur un espace à une seule marque affichait
 * « Aucune marque active ». Relecture de #1182 · un cookie PRÉSENT mais périmé
 * (marque supprimée, restriction posée depuis) ne se replie jamais sur la
 * seule marque restante · une écriture sans `brandId` agirait sur une autre
 * marque que celle choisie.
 */
const resolue = (accessibles: string[], cookie?: string | null) => marqueActiveResolue({ accessibles, cookie });

describe('marque active · cookie et marques accessibles', () => {
  it('zéro marque · aucune, quel que soit le cookie', () => {
    expect(resolue([])).toBeNull();
    expect(resolue([], 'a1'), 'un cookie honoré sans aucune marque accessible').toBeNull();
  });

  it('une seule marque, AUCUN cookie (absent ou vide) · elle', () => {
    expect(resolue(['a1']), 'une seule marque et pas de cookie · « Aucune marque active »').toBe('a1');
    expect(resolue(['a1'], null), 'cookie absent').toBe('a1');
    expect(resolue(['a1'], ''), 'cookie vide').toBe('a1');
    expect(resolue(['a1'], 'a1')).toBe('a1');
  });

  it('une seule marque, cookie PRÉSENT mais invalide ou étranger · aucune, jamais un repli silencieux', () => {
    expect(resolue(['a1'], 'supprimee'), 'cookie périmé · repli silencieux sur la seule marque restante').toBeNull();
    expect(resolue(['a1'], 'b1'), 'cookie d’un autre espace · honoré, ou repli silencieux sur la seule marque').toBeNull();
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
    expect(resolue(restreint, 'a2'), 'cookie sur une marque sans droit · honoré, ou repli silencieux sur la seule accessible').toBeNull();
    expect(resolue(restreint), 'sans cookie · la seule marque accessible').toBe('a1');
    const incoherent = marquesAccessibles({ marquesDuWorkspace: ['a1'], restrictionsMarque: ['x9'] });
    expect(resolue(incoherent), 'restriction hors espace · la seule marque de l’espace devinée sans droit').toBeNull();
    expect(resolue(incoherent, 'a1'), 'restriction hors espace · cookie honoré sans droit').toBeNull();
  });
});
