import { describe, expect, it } from 'vitest';
import { CARTE_MARQUE_MIN_PX, COLONNES_GRILLE_MARQUES_MAQUETTE, ECART_GRILLE_MARQUES_PX, colonnesGrilleMarques, styleGrilleMarques } from '../src';

/**
 * Grille de marques (banc 2026-12-01, G4) · 3 colonnes fixes dans la feuille,
 * ~104 px par carte à 390. La règle donne les colonnes selon la largeur
 * MESURÉE de la grille · les largeurs ci-dessous sont celles du banc.
 */
describe('colonnesGrilleMarques · les largeurs mesurées au banc', () => {
  it('liste `/brands` · une colonne au téléphone (390, 360, 320), trois à 1440', () => {
    expect([1028, 332, 302, 262].map((l) => colonnesGrilleMarques(l, 'liste'))).toEqual([3, 1, 1, 1]);
  });
  it('Réglages › Espace · deux colonnes à 390, une à 360 et 320, trois à 1440 (la maquette)', () => {
    expect([468, 294, 264, 224].map((l) => colonnesGrilleMarques(l, 'espace'))).toEqual([3, 2, 1, 1]);
  });
  it('largeur inconnue (rendu serveur, avant la mesure) · les colonnes de la maquette', () => {
    for (const l of [null, undefined, 0, -5, Number.NaN, Number.POSITIVE_INFINITY]) expect(colonnesGrilleMarques(l, 'liste'), String(l)).toBe(COLONNES_GRILLE_MARQUES_MAQUETTE);
  });
});

describe('colonnesGrilleMarques · aucune carte sous son minimum, jamais plus de 3', () => {
  it('à toute largeur de 1 à 2000 px · la carte obtenue tient son minimum, ou la grille est à une colonne', () => {
    for (const carte of ['liste', 'espace'] as const) {
      for (let l = 1; l <= 2000; l++) {
        const n = colonnesGrilleMarques(l, carte);
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(COLONNES_GRILLE_MARQUES_MAQUETTE);
        const largeurCarte = (l - (n - 1) * ECART_GRILLE_MARQUES_PX) / n;
        if (n > 1) expect(largeurCarte, `${carte} à ${l} px · ${n} colonnes de ${largeurCarte} px`).toBeGreaterThanOrEqual(CARTE_MARQUE_MIN_PX[carte]);
        // Et pas une colonne de moins que ce qui tient.
        if (n < COLONNES_GRILLE_MARQUES_MAQUETTE) expect((l - n * ECART_GRILLE_MARQUES_PX) / (n + 1), `${carte} à ${l} px · une colonne de plus tenait`).toBeLessThan(CARTE_MARQUE_MIN_PX[carte]);
      }
    }
  });
  it('les minimums couvrent ce qui a été mesuré (gestes côte à côte · mot le plus long), rembourrage et bordure compris', () => {
    const CADRE = 10 + 10 + 1 + 1;
    expect(CARTE_MARQUE_MIN_PX.liste).toBeGreaterThanOrEqual(114 + 6 + 116 + CADRE);
    expect(CARTE_MARQUE_MIN_PX.espace).toBeGreaterThanOrEqual(117 + CADRE);
  });
});

describe('styleGrilleMarques', () => {
  it('aux colonnes de la maquette · aucun style (la parité du bureau tient)', () => {
    expect(styleGrilleMarques(3)).toBeNull();
  });
  it('sous trois colonnes · la grille de la feuille, au bon nombre de colonnes', () => {
    expect(styleGrilleMarques(1)).toEqual({ gridTemplateColumns: 'repeat(1,minmax(0,1fr))' });
    expect(styleGrilleMarques(2)).toEqual({ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' });
  });
});
