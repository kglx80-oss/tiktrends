import { describe, expect, it } from 'vitest';
import { FONDU_BORD_PX, RANGEES_ONGLETS, SELECTEUR_ONGLET_ACTIF, SELECTEUR_RANGEE_ONGLETS, bordsMasques, defilementCentre, masqueFondu, styleOngletDefilant, styleSousNavDefilante } from '../src';

describe('Spatial · sous-navigation au téléphone (règles)', () => {
  it('une seule rangée qui défile, barre masquée, jamais plus large que son conteneur · un onglet atteint au clavier reste hors du fondu', () => {
    expect(styleSousNavDefilante()).toEqual({ 'flex-wrap': 'nowrap', 'overflow-x': 'auto', 'scrollbar-width': 'none', 'max-width': '100%', 'scroll-padding-inline-start': `${FONDU_BORD_PX}px`, 'scroll-padding-inline-end': `${FONDU_BORD_PX}px` });
    expect(styleOngletDefilant(), 'un onglet comprimé à sa cible de 44 px laisse déborder son libellé').toEqual({ 'flex-shrink': '0' });
    expect(RANGEES_ONGLETS.map((r) => r.selecteur), 'sous-navigation de rubrique, onglets de la fiche projet, étapes de « Nouveau projet »').toEqual(['nav.seg.subnav', '.wshead > .seg', 'nav.steps']);
    expect(SELECTEUR_RANGEE_ONGLETS).toBe('nav.seg.subnav, .wshead > .seg, nav.steps');
    expect(SELECTEUR_ONGLET_ACTIF).toBe('a[aria-current="page"], button[aria-pressed="true"], button[aria-current="step"]');
  });

  it('les bords masqués · au début, au milieu, au bout, rangée qui tient en entier (tolérance d’un pixel)', () => {
    expect(bordsMasques({ defilement: 0, visible: 360, totale: 1000 })).toEqual({ gauche: false, droite: true });
    expect(bordsMasques({ defilement: 300, visible: 360, totale: 1000 })).toEqual({ gauche: true, droite: true });
    expect(bordsMasques({ defilement: 640, visible: 360, totale: 1000 })).toEqual({ gauche: true, droite: false });
    expect(bordsMasques({ defilement: 639.5, visible: 360, totale: 1000 }), 'reste d’arrondi au bout').toEqual({ gauche: true, droite: false });
    expect(bordsMasques({ defilement: 0, visible: 360, totale: 300 })).toEqual({ gauche: false, droite: false });
  });

  it('le fondu · rien quand tout est visible, sinon un dégradé sur chaque bord qui cache des onglets', () => {
    expect(masqueFondu({ gauche: false, droite: false }, 362)).toBeNull();
    expect(masqueFondu({ gauche: false, droite: true }, 362)).toBe('linear-gradient(to right, #000 0px, #000 338px, transparent 362px)');
    expect(masqueFondu({ gauche: true, droite: false }, 362)).toBe('linear-gradient(to right, transparent 0px, #000 24px, #000 362px)');
    expect(masqueFondu({ gauche: true, droite: true }, 362)).toBe('linear-gradient(to right, transparent 0px, #000 24px, #000 338px, transparent 362px)');
    expect(masqueFondu({ gauche: true, droite: true }, 10), 'une boîte minuscule garde des arrêts croissants').toBe('linear-gradient(to right, transparent 0px, #000 24px, #000 24px, transparent 48px)');
  });

  it('l’onglet actif au centre de la rangée, borné aux deux bouts', () => {
    expect(defilementCentre({ gauche: 1145, largeur: 110 }, { visible: 360, totale: 2400 })).toBe(1020);
    expect(defilementCentre({ gauche: 5, largeur: 110 }, { visible: 360, totale: 2400 }), 'premier onglet · rien à défiler').toBe(0);
    expect(defilementCentre({ gauche: 2285, largeur: 110 }, { visible: 360, totale: 2400 }), 'dernier onglet · au bout, pas au-delà').toBe(2040);
    expect(defilementCentre({ gauche: 200, largeur: 80 }, { visible: 360, totale: 300 }), 'rangée qui tient · aucun défilement').toBe(0);
  });
});

describe('recentrerQuandActif · seule l’étape d’un assistant (qui avance sans qu’on la touche) recentre une rangée déjà là', () => {
  it('step · oui ; page, absent · non', async () => {
    const { recentrerQuandActif } = await import('../src');
    expect(recentrerQuandActif('step')).toBe(true);
    expect(recentrerQuandActif('page')).toBe(false);
    expect(recentrerQuandActif(null)).toBe(false);
  });
});
