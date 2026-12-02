import { describe, expect, it } from 'vitest';
import {
  CADRE_PLATEAU, COULOIR_MIN, ECART_COULOIRS, NOEUD_LE_PLUS_LARGE, NOEUD_MIN_PILE, TEXTE_JOURNAL_MIN, baseFlexPlateau, dispositionCouloirs, largeurFrise, panneauJarvisACote,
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

/** Ce que l'écran rend · le panneau à côté s'il laisse la frise, sinon dessous et le plateau prend toute la rangée. */
function rendu(ws: number) {
  const aCote = panneauJarvisACote(ws, COULOIRS);
  const plateau = aCote ? ws - 16 - 300 : ws;
  const interieur = plateau - CADRE_PLATEAU;
  const disposition = dispositionCouloirs(interieur, COULOIRS);
  const couloir = disposition === 'frise' ? (interieur - (COULOIRS - 1) * ECART_COULOIRS) / COULOIRS : null;
  return { aCote, disposition, couloir };
}

describe('Fiche projet · la frise tient sur les écrans d’ordinateur relevés, la pile au téléphone', () => {
  it('à 1440 (l’écran du propriétaire) · panneau Jarvis dessous, cinq couloirs côte à côte, chaque nœud relevé y tient', () => {
    const r = rendu(WS.o1440);
    expect(r.aCote, 'le panneau à côté rogne la frise à 1440').toBe(false);
    expect(r.disposition).toBe('frise');
    expect(r.couloir!, 'un couloir plus étroit que le nœud le plus large relevé').toBeGreaterThanOrEqual(NOEUD_LE_PLUS_LARGE);
  });
  it('à 1920 · même chose, avec plus de place', () => {
    expect(rendu(WS.o1920)).toMatchObject({ aCote: false, disposition: 'frise' });
  });
  it('à 1280 · la frise exigerait des couloirs plus étroits que les nœuds · pile, rien à faire glisser de côté', () => {
    expect((WS.o1280 - CADRE_PLATEAU - 4 * ECART_COULOIRS) / 5).toBeLessThan(COULOIR_MIN);
    expect(rendu(WS.o1280)).toMatchObject({ aCote: false, disposition: 'pile' });
  });
  it('au téléphone (390, 360) · pile', () => {
    expect(rendu(WS.mobile).disposition).toBe('pile');
    expect(rendu(WS.mobile360).disposition).toBe('pile');
  });
  it('le panneau reste à côté quand la frise entière tient avec lui · pas avant', () => {
    const seuil = baseFlexPlateau(COULOIRS) + 16 + 300;
    expect(panneauJarvisACote(seuil, COULOIRS)).toBe(true);
    expect(panneauJarvisACote(seuil - 1, COULOIRS)).toBe(false);
    expect(rendu(seuil)).toMatchObject({ aCote: true, disposition: 'frise' });
  });
  it('non mesuré (rendu serveur) · la frise de la maquette', () => {
    expect(dispositionCouloirs(null, COULOIRS)).toBe('frise');
    expect(dispositionCouloirs(Number.NaN, COULOIRS)).toBe('frise');
  });
  it('les bornes · la frise est la somme des couloirs et des écarts ; en pile, le nœud le plus large tient', () => {
    expect(largeurFrise(5)).toBe(5 * COULOIR_MIN + 4 * ECART_COULOIRS);
    expect(dispositionCouloirs(largeurFrise(5), 5)).toBe('frise');
    expect(dispositionCouloirs(largeurFrise(5) - 1, 5)).toBe('pile');
    expect(NOEUD_MIN_PILE).toBeGreaterThanOrEqual(NOEUD_LE_PLUS_LARGE);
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
