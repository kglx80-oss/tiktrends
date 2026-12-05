import { describe, expect, it } from 'vitest';
import {
  INDICATION_PALETTE, INDICATION_PALETTE_TELEPHONE, INDICATION_PALETTE_TELEPHONE_MAX_SIGNES, PRIMITIVES_TACTILES,
  STYLE_EN_TETE_TELEPHONE, creditsDansMenuProfil, indicationPalette, outilsEnTete,
} from '../src';

describe('Spatial · en-tête au téléphone (règles pures)', () => {
  it('au bureau, les quatre outils de la maquette, dans son ordre', () => {
    expect(outilsEnTete('complets', false)).toEqual(['recherche', 'cloche', 'credits', 'profil']);
    expect(creditsDansMenuProfil(false), 'au bureau, le menu profil ne change pas').toBe(false);
  });

  it('au téléphone, la recherche reste, les crédits passent dans le menu profil · rien ne se perd', () => {
    const t = outilsEnTete('complets', true);
    expect(t, 'la palette n’a plus de point d’entrée sans clavier').toContain('recherche');
    expect(t).not.toContain('credits');
    expect(creditsDansMenuProfil(true), 'les crédits ne sont plus nulle part au téléphone').toBe(true);
  });

  it('la variante courte (Jarvis) garde crédits et avatar, partout', () => {
    expect(outilsEnTete('credits', true)).toEqual(['credits', 'profil']);
    expect(outilsEnTete('credits', false)).toEqual(['credits', 'profil']);
  });

  it('les outils restent sur la ligne du titre · pas de passage à la ligne, titre qui rétrécit, recherche de 44 px', () => {
    const st = STYLE_EN_TETE_TELEPHONE;
    expect(st.entete.display).toBe('grid');
    expect(st.entete.gridTemplateColumns, 'la colonne du titre doit pouvoir rétrécir').toBe('minmax(0, 1fr) auto');
    expect([st.h1.gridRow, st.outils.gridRow], 'titre et outils sur la même ligne').toEqual(['1', '1']);
    expect(st.sous.gridColumn, 'le sous-titre prend toute la largeur').toBe('1 / -1');
    expect(st.titre.display).toBe('contents');
    expect([st.h1.hyphens, st.h1.WebkitHyphens], 'un titre d’un seul long mot se coupe sans trait d’union').toEqual(['auto', 'auto']);
    expect(st.h1.overflowWrap, 'filet · un mot hors dictionnaire déborderait sur les outils').toBe('break-word');
    expect(Object.keys(STYLE_EN_TETE_TELEPHONE.recherche), 'une taille fixe ignore le zoom de la vue · la cible vient de la coquille').not.toEqual(expect.arrayContaining(['width']));
    expect(STYLE_EN_TETE_TELEPHONE.recherche.display, 'la recherche reste masquée par la feuille').not.toBe('none');
  });

  it('l’indication de la palette · la courte au téléphone, sous la place mesurée à 320 px ; celle de la maquette au bureau', () => {
    expect(indicationPalette(false)).toBe(INDICATION_PALETTE);
    expect(indicationPalette(true)).toBe(INDICATION_PALETTE_TELEPHONE);
    expect(INDICATION_PALETTE_TELEPHONE.length).toBeLessThanOrEqual(INDICATION_PALETTE_TELEPHONE_MAX_SIGNES);
    expect(INDICATION_PALETTE.length, 'la maquette tiendrait · la courte serait inutile').toBeGreaterThan(INDICATION_PALETTE_TELEPHONE_MAX_SIGNES);
    expect(INDICATION_PALETTE_TELEPHONE).not.toContain('—');
  });

  it('les entrées de la palette et le bouton « Rechercher » sont des primitives tactiles (44 px à l’écran au téléphone)', () => {
    expect(PRIMITIVES_TACTILES.find((p) => p.selecteur === '.pal .res a')?.mode).toBe('agrandir');
    expect(PRIMITIVES_TACTILES.find((p) => p.selecteur === '.search')?.mode).toBe('agrandir');
  });
});

describe('segmentsTitre · les mots courts du titre, protégés de la césure (Safari ignore hyphenate-limit-chars)', () => {
  it('chaque mot de moins de 8 lettres est un segment insécable, le reste est regroupé, le texte est rendu à l’identique', async () => {
    const { segmentsTitre, MOT_SECABLE_MIN_LETTRES } = await import('../src');
    expect(MOT_SECABLE_MIN_LETTRES).toBe(8);
    expect(segmentsTitre('Nouveau projet')).toEqual([{ texte: 'Nouveau', insecable: true }, { texte: ' ', insecable: false }, { texte: 'projet', insecable: true }]);
    expect(segmentsTitre('Bonjour Kevin').filter((x) => x.insecable).map((x) => x.texte)).toEqual(['Bonjour', 'Kevin']);
    expect(segmentsTitre('Apprentissages'), 'un mot long garde sa césure').toEqual([{ texte: 'Apprentissages', insecable: false }]);
    expect(segmentsTitre('Rôles & droits').filter((x) => x.insecable).map((x) => x.texte), '« & » n’a pas de lettre').toEqual(['Rôles', 'droits']);
    expect(segmentsTitre('Intelligence marché').filter((x) => x.insecable).map((x) => x.texte)).toEqual(['marché']);
    for (const t of ['Nouveau projet', 'Tour de contrôle · vue d’ensemble', '  Bonjour   Bo ', '']) expect(segmentsTitre(t).map((x) => x.texte).join('')).toBe(t);
  });
});
