import { describe, expect, it } from 'vitest';
import { COUCHES_BASSES as C, DEGAGEMENT_RAIL_TELEPHONE, HAUT_COUCHES_TELEPHONE, MARGE_DROITE_BUREAU, ORBE_BAS_TELEPHONE, ancrageSousDeclencheur, basOrbe, feuilleTelephone, hauteurFilTelephone, margeDroiteApplication, orbeSurChemin, panneauTelephone } from '../src';

/**
 * Évalue une valeur CSS de `couches-basses` à une largeur d'écran donnée · le
 * `clamp(petit, (A - 100vw) * K, grand)` (ou `(100vw - A) * K`) résolu comme le
 * navigateur, la zone sûre à 0. Ce que la garde vérifie, c'est la valeur
 * OBTENUE au téléphone et au bureau, pas la forme de la chaîne.
 */
function resoudre(css: string, vw: number): number {
  const sansSure = css.replace(/env\([^)]*\)/g, '0px');
  const px = (t: string): number => {
    const e = t.trim();
    // Une somme au premier niveau (hors parenthèses) d'abord.
    let p = 0;
    for (let i = 0; i < e.length; i++) { const c = e[i]; if (c === '(') p++; else if (c === ')') p--; else if (p === 0 && e.startsWith(' + ', i)) return px(e.slice(0, i)) + px(e.slice(i + 3)); }
    if (/^max\(/.test(e)) return Math.max(...decouper(e.slice(4, -1)).map(px));
    if (/^calc\(/.test(e)) return px(e.slice(5, -1));
    if (/^clamp\(/.test(e)) { const [a, v, b] = decouper(e.slice(6, -1)).map(px); return Math.max(a!, Math.min(v!, b!)); }
    const produit = /^\((.+)\)\s\*\s(\d+)$/.exec(e);
    if (produit) {
      const [g, d] = produit[1]!.split(' - ');
      const val = (x: string) => (x.trim() === '100vw' ? vw : Number.parseFloat(x));
      return (val(g!) - val(d!)) * Number(produit[2]);
    }
    if (/^-?[\d.]+px$/.test(e)) return Number.parseFloat(e);
    throw new Error(`valeur non résolue · ${e}`);
  };
  return px(sansSure);
}
function decouper(t: string): string[] {
  const out: string[] = []; let p = 0, debut = 0;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === '(') p++; else if (c === ')') p--; else if (c === ',' && p === 0) { out.push(t.slice(debut, i)); debut = i + 1; } }
  out.push(t.slice(debut));
  return out;
}

describe('Spatial · couches basses de la coquille (rail, orbe, barre d’action)', () => {
  it('au téléphone (320 à 760 px), l’orbe est AU-DESSUS du rail · aucune largeur ne les fait plus se croiser', () => {
    const hautRail = C.railBas + C.railHauteur;
    for (const vw of [320, 360, 390, 430, 760]) {
      const bas = resoudre(basOrbe(), vw);
      expect(bas, `à ${vw} px, l’orbe (bas ${bas} px) descend dans la bande du rail (haut ${hautRail} px) · elle le recouvre`).toBeGreaterThanOrEqual(hautRail);
    }
    expect(ORBE_BAS_TELEPHONE).toBe(90);
  });

  it('au bureau, l’orbe garde sa place de la maquette (22 px du bas)', () => {
    for (const vw of [761, 1024, 1440, 1920]) expect(resoudre(basOrbe(), vw), `à ${vw} px`).toBe(22);
  });

  it('au bureau, le contenu s’arrête avant l’orbe · gouttière à droite, un écart d’au moins 8 px', () => {
    for (const vw of [761, 1024, 1440]) {
      const marge = resoudre(margeDroiteApplication(), vw);
      const bordContenu = vw - marge - C.fenetreMargeDroite;
      const bordOrbe = vw - C.orbeBureauDroite - C.orbeBureau;
      expect(bordOrbe - bordContenu, `à ${vw} px, le contenu (jusqu’à x ${bordContenu}) passe sous l’orbe (dès x ${bordOrbe})`).toBeGreaterThanOrEqual(8);
    }
    expect(MARGE_DROITE_BUREAU).toBe(56);
  });

  it('au téléphone, la marge droite reste celle de la maquette (12 px) · la gouttière ne prend rien à l’écran étroit', () => {
    for (const vw of [320, 390, 760]) expect(resoudre(margeDroiteApplication(), vw), `à ${vw} px`).toBe(C.appMargeTelephone);
  });

  it('la réserve sous le contenu couvre la plus haute couche du téléphone, plus un écart · le dernier élément de la page se dégage', () => {
    expect(HAUT_COUCHES_TELEPHONE).toBe(Math.max(ORBE_BAS_TELEPHONE + C.orbeTelephone, C.ornBas + C.ornHauteur));
    expect(C.reserveMaquette, `réserve ${C.reserveMaquette} px, plus haute couche ${HAUT_COUCHES_TELEPHONE} px`).toBeGreaterThanOrEqual(HAUT_COUCHES_TELEPHONE + C.ecart);
    // La barre d'action est au-dessus du rail, sans le toucher.
    expect(C.ornBas).toBeGreaterThanOrEqual(C.railBas + C.railHauteur);
  });

  it('le fil de Jarvis au téléphone s’arrête au-dessus du rail · son bas = l’écran moins le dégagement du rail', () => {
    const f = hauteurFilTelephone(208.4);
    expect(f.height).toBe(`calc(100svh - ${208 + DEGAGEMENT_RAIL_TELEPHONE}px - env(safe-area-inset-bottom, 0px))`);
    // Le dégagement laisse le rail entier dessous (haut du rail · 80 px du bas).
    expect(DEGAGEMENT_RAIL_TELEPHONE).toBeGreaterThanOrEqual(C.railBas + C.railHauteur);
    expect(f.minHeight).toBe('300px');
    expect(hauteurFilTelephone(-40).height).toContain(`- ${DEGAGEMENT_RAIL_TELEPHONE}px -`);
  });

  it('l’orbe n’est pas posée sur la page Jarvis (son compositeur y est déjà), partout ailleurs oui', () => {
    expect(orbeSurChemin('/jarvis')).toBe(false);
    expect(orbeSurChemin('/jarvis/')).toBe(false);
    expect(orbeSurChemin('/sp/jarvis'), 'le chemin interne (réécriture de l’arbre Spatial) · celui que lit la coquille au banc').toBe(false);
    expect(orbeSurChemin('/jarvis?fil=c1')).toBe(false);
    for (const c of ['/dashboard', '/sp/dashboard', '/sp/jarvis/sources', '/jarvis/sources', '/jarvis/veille', '/adsmap/carte', '/studio/projets/nouveau']) expect(orbeSurChemin(c), c).toBe(true);
  });

  it('la feuille du téléphone est bornée à l’écran visible et défile · son haut reste à 16 px du haut, même sur un iPhone SE', () => {
    const f = feuilleTelephone();
    expect(f.overflowY).toBe('auto');
    const m = /^calc\(100svh - (\d+)px - env\(safe-area-inset-bottom, 0px\)\)$/.exec(f.maxHeight);
    expect(m, `hauteur maximale inattendue · ${f.maxHeight}`).not.toBeNull();
    for (const vh of [548, 664, 740]) {
      const haut = vh - C.sheetBas - Math.min(10_000, vh - Number(m![1]));
      expect(haut, `à ${vh} px de haut, la feuille déborde par le haut`).toBeGreaterThanOrEqual(C.sheetMargeHaut);
    }
  });

  it('au téléphone, la cloche et le profil sont centrés · même marge à gauche et à droite, de 320 à 454 px', () => {
    const p = panneauTelephone();
    for (const vw of [320, 360, 390, 430, 454]) {
      const droite = resoudre(p.right, vw);
      // `.notif{width:min(430px,calc(100vw - 24px))}` · la largeur de la feuille, inchangée.
      const gauche = vw - droite - Math.min(430, vw - C.panneauRetraitLargeur);
      expect([vw, gauche], `à ${vw} px, le panneau est décalé · ${gauche} px à gauche, ${droite} à droite`).toEqual([vw, droite]);
    }
    expect(resoudre(p.right, 390), 'la marge du panneau n’est plus celle de l’application au téléphone').toBe(C.appMargeTelephone);
  });

  it('au téléphone, la cloche et le profil s’arrêtent au-dessus du rail, d’un écart · même sur un iPhone SE', () => {
    const m = /^calc\(100svh - (\d+)px - env\(safe-area-inset-top, 0px\) - env\(safe-area-inset-bottom, 0px\)\)$/.exec(panneauTelephone().maxHeight);
    expect(m, `hauteur maximale inattendue · ${panneauTelephone().maxHeight}`).not.toBeNull();
    for (const vh of [548, 664, 740]) {
      const bas = C.panneauHaut + (vh - Number(m![1]));
      const hautRail = vh - C.railBas - C.railHauteur;
      expect(bas, `à ${vh} px de haut, le panneau descend sous le rail (bas ${bas}, rail ${hautRail})`).toBeLessThanOrEqual(hautRail - C.ecart);
      expect(bas - C.panneauHaut, `à ${vh} px de haut, le panneau n’a plus la place d’une notification`).toBeGreaterThanOrEqual(300);
    }
  });

  it('une feuille ancrée sous son déclencheur · juste dessous, alignée à gauche, jamais plus haute que l’écran', () => {
    expect(ancrageSousDeclencheur({ left: 33, bottom: 77 }, 900)).toEqual({ top: '85px', left: '33px', right: 'auto', bottom: 'auto', maxHeight: '799px', overflowY: 'auto' });
    expect(ancrageSousDeclencheur({ left: 33, bottom: 800 }, 900).maxHeight).toBe('160px');
  });
});
