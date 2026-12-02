import { describe, expect, it } from 'vitest';
import {
  CADRE_PLATEAU, COULOIR_MIN, ECART_COULOIRS, ECART_PLATEAU, MARGE_DEFILEMENT, NOEUD_EN_CADRE, NOEUD_LE_PLUS_LARGE, NOEUD_MIN_PILE, PANNEAU_JARVIS, PILE_LISIBLE, TEXTE_JOURNAL_MIN,
  baseFlexPlateau, dispositionCouloirs, largeurFrise, panneauJarvisACote, placementPanneauJarvis,
} from '../src/spatial/projet/mise-en-page';

/**
 * Fiche projet · la mise en page décidée par le noyau, éprouvée sur le RELEVÉ
 * du banc (largeur de `.ws` par écran, menu déployé) · recette du
 * propriétaire, point 11 · à 1440, « Mesure » coupée sous le panneau Jarvis,
 * « Itération » et « Ouvrir la copie » hors cadre ; au téléphone un seul
 * couloir visible.
 */
const WS = { o1920: 1124, o1440: 1064, o1280: 904, mobile: 332, mobile360: 302 } as const;
const COULOIRS = 5;

/** Ce que l'écran rend · le panneau là où le noyau le place, le plateau prend le reste de la rangée. */
function rendu(ws: number) {
  const panneau = placementPanneauJarvis(ws, COULOIRS);
  const plateau = panneau === 'cote' ? ws - ECART_PLATEAU - PANNEAU_JARVIS : ws;
  const interieur = plateau - CADRE_PLATEAU;
  const disposition = dispositionCouloirs(interieur, COULOIRS);
  const couloir = disposition === 'frise' ? (interieur - (COULOIRS - 1) * ECART_COULOIRS) / COULOIRS : null;
  return { panneau, interieur, disposition, couloir };
}

describe('Fiche projet · la frise tient sur les écrans d’ordinateur relevés, la pile au téléphone', () => {
  it('à 1440 (l’écran du propriétaire) · panneau Jarvis dessous, ce qui rend la frise possible · chaque nœud relevé y tient', () => {
    const r = rendu(WS.o1440);
    expect(panneauJarvisACote(WS.o1440, COULOIRS), 'le panneau à côté laisse la frise à 1440').toBe(false);
    expect(r.panneau).toBe('dessous');
    expect(r.disposition).toBe('frise');
    expect(r.couloir!, 'un couloir plus étroit que le nœud le plus large relevé').toBeGreaterThanOrEqual(NOEUD_LE_PLUS_LARGE);
    expect(r.couloir!, 'un couloir plus étroit que le cadre de lot le plus large relevé').toBeGreaterThanOrEqual(NOEUD_EN_CADRE);
  });
  it('à 1920 · même chose, avec plus de place', () => {
    expect(rendu(WS.o1920)).toMatchObject({ panneau: 'dessous', disposition: 'frise' });
  });
  it('à 1280 · la frise exigerait des couloirs plus étroits que les nœuds même panneau dessous · pile, et le panneau reste À CÔTÉ', () => {
    expect((WS.o1280 - CADRE_PLATEAU - 4 * ECART_COULOIRS) / 5).toBeLessThan(COULOIR_MIN);
    const r = rendu(WS.o1280);
    expect(r.panneau, 'le panneau passé dessous sans rendre la frise possible').toBe('cote');
    expect(r.disposition).toBe('pile');
    expect(r.interieur, 'la pile à côté du panneau sous le plancher de lisibilité').toBeGreaterThanOrEqual(PILE_LISIBLE);
  });
  it('au téléphone (390, 360) · pile, panneau dessous (la maquette le fait aussi sous 1100 px)', () => {
    expect(rendu(WS.mobile)).toMatchObject({ panneau: 'dessous', disposition: 'pile' });
    expect(rendu(WS.mobile360)).toMatchObject({ panneau: 'dessous', disposition: 'pile' });
  });
  it('le plancher de lisibilité · la pile la plus étroite relevée (téléphone de 360) · en dessous, le panneau passe dessous', () => {
    expect(PILE_LISIBLE, 'le plancher n’est pas la pile relevée à 360').toBe(WS.mobile360 - CADRE_PLATEAU);
    const seuil = PILE_LISIBLE + CADRE_PLATEAU + ECART_PLATEAU + PANNEAU_JARVIS;
    expect(placementPanneauJarvis(seuil, COULOIRS)).toBe('cote');
    expect(placementPanneauJarvis(seuil - 1, COULOIRS)).toBe('dessous');
  });
  it('le panneau reste à côté quand la frise entière tient avec lui · pas avant', () => {
    const seuil = baseFlexPlateau(COULOIRS) + ECART_PLATEAU + PANNEAU_JARVIS;
    expect(panneauJarvisACote(seuil, COULOIRS)).toBe(true);
    expect(panneauJarvisACote(seuil - 1, COULOIRS)).toBe(false);
    expect(rendu(seuil)).toMatchObject({ panneau: 'cote', disposition: 'frise' });
    expect(rendu(seuil - 1)).toMatchObject({ panneau: 'dessous', disposition: 'frise' });
  });
  it('le panneau passe dessous dès que cela rend la frise possible · pas avant', () => {
    const seuil = largeurFrise(COULOIRS) + CADRE_PLATEAU;
    expect(rendu(seuil)).toMatchObject({ panneau: 'dessous', disposition: 'frise' });
    expect(rendu(seuil - 1)).toMatchObject({ panneau: 'cote', disposition: 'pile' });
  });
  it('hystérésis · aller-retour 1020 → 1005 → 1020 (barre de défilement de 15 px) · dessous de bout en bout', () => {
    const seuil = largeurFrise(COULOIRS) + CADRE_PLATEAU;
    expect(seuil).toBe(1020);
    let placement = placementPanneauJarvis(1020, COULOIRS);
    const suite = [placement];
    for (const ws of [1005, 1020, 1005, 1020]) { placement = placementPanneauJarvis(ws, COULOIRS, placement); suite.push(placement); }
    expect(suite, 'le panneau oscille au seuil').toEqual(['dessous', 'dessous', 'dessous', 'dessous', 'dessous']);
    expect(placementPanneauJarvis(1005, COULOIRS, 'cote'), 'venu d’à côté, sous le seuil · il reste à côté').toBe('cote');
    expect(placementPanneauJarvis(seuil - MARGE_DEFILEMENT, COULOIRS, 'dessous')).toBe('dessous');
    expect(placementPanneauJarvis(seuil - MARGE_DEFILEMENT - 1, COULOIRS, 'dessous'), 'au-delà de la marge, il revient à côté').toBe('cote');
  });
  it('la marge dépasse toute barre de défilement classique (Windows 17 px, macOS « toujours visible » 15 px)', () => {
    expect(MARGE_DEFILEMENT).toBeGreaterThan(17);
  });
  it('non mesuré (rendu serveur) · la maquette · frise, panneau à côté', () => {
    expect(dispositionCouloirs(null, COULOIRS)).toBe('frise');
    expect(dispositionCouloirs(Number.NaN, COULOIRS)).toBe('frise');
    expect(placementPanneauJarvis(null, COULOIRS)).toBe('cote');
  });
  it('les bornes · la frise est la somme des couloirs et des écarts ; en pile, le nœud le plus large tient', () => {
    expect(largeurFrise(5)).toBe(5 * COULOIR_MIN + 4 * ECART_COULOIRS);
    expect(dispositionCouloirs(largeurFrise(5), 5)).toBe('frise');
    expect(dispositionCouloirs(largeurFrise(5) - 1, 5)).toBe('pile');
    expect(NOEUD_MIN_PILE).toBeGreaterThanOrEqual(NOEUD_LE_PLUS_LARGE);
    expect(NOEUD_MIN_PILE, 'en pile, un cadre de lot plus large que sa colonne').toBeGreaterThanOrEqual(NOEUD_EN_CADRE);
  });
});

describe('Activité · une ligne du journal · la phrase à côté de l’icône, le lien dessous au téléphone', () => {
  /** Ligne relevée au banc (390, 360), 320 déduit (marges fixes) · icône 34 + écart 12, « Ouvrir la copie » 117. */
  const LIGNE = { o390: 294, o360: 264, o320: 224 } as const;
  const ICONE = 34 + 12;
  const LIEN = 12 + 117;
  it('à 320, 360 et 390 · la phrase tient à côté de l’icône (sinon l’icône reste seule sur sa ligne)', () => {
    for (const l of Object.values(LIGNE)) expect(ICONE + TEXTE_JOURNAL_MIN, `ligne de ${l} px`).toBeLessThanOrEqual(l);
  });
  it('à 390 · le lien passe sous la phrase au lieu de l’écraser (relevé avant · 90 px, quatre lignes)', () => {
    expect(ICONE + TEXTE_JOURNAL_MIN + LIEN).toBeGreaterThan(LIGNE.o390);
  });
});
