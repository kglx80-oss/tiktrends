import { describe, expect, it } from 'vitest';
import { marquesAtteignables, objetAtteignable } from '../src/acces-par-identifiant';

/**
 * L'accès par identifiant · un membre sans restriction atteint tout l'espace
 * (aucun filtre, la requête d'avant) ; un membre restreint n'atteint que ses
 * marques et les objets COMMUNS, quelle que soit la marque active.
 */
const espace = ['a1', 'a2'];
const atteignables = (restrictionsMarque: string[], marquesDuWorkspace: string[] = espace) => marquesAtteignables({ marquesDuWorkspace, restrictionsMarque });

describe('marques atteignables par identifiant', () => {
  it('sans restriction · « toutes » (aucun filtre, droits acquis)', () => {
    expect(atteignables([]), 'un membre libre voit un filtre posé sur ses accès par id').toBe('toutes');
    expect(atteignables([], [])).toBe('toutes');
  });

  it('restreint · ses marques seules, jamais « toutes »', () => {
    expect(atteignables(['a1']), 'un membre restreint à A1 atteint les objets de A2 par leur id').toEqual(['a1']);
  });

  it('une restriction étrangère à l’espace ne rouvre rien', () => {
    expect(atteignables(['z'])).toEqual([]);
  });
});

describe('objet atteignable · commun, marque permise, marque interdite', () => {
  it('membre libre · tout, commun compris', () => {
    expect(objetAtteignable('a2', 'toutes')).toBe(true);
    expect(objetAtteignable(null, 'toutes')).toBe(true);
  });

  it('membre restreint à A1 · A1 et les communs, jamais A2', () => {
    expect(objetAtteignable('a1', ['a1'])).toBe(true);
    expect(objetAtteignable(null, ['a1']), 'un objet commun refusé à un membre restreint').toBe(true);
    expect(objetAtteignable(undefined, ['a1'])).toBe(true);
    expect(objetAtteignable('a2', ['a1']), 'un objet de A2 atteint par un membre restreint à A1').toBe(false);
  });

  it('aucune marque atteignable · les communs seuls', () => {
    expect(objetAtteignable('a1', [])).toBe(false);
    expect(objetAtteignable(null, [])).toBe(true);
  });
});
