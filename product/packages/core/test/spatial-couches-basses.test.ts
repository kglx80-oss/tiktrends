import { describe, expect, it } from 'vitest';
import { COUCHES_BASSES as C, DEGAGEMENT_RAIL_TELEPHONE, HAUT_COUCHES_TELEPHONE, MARGE_DROITE_BUREAU, ORBE_BAS_TELEPHONE, ancrageSousDeclencheur, bandeauTelephone, basOrbe, feuilleTelephone, hauteurFilTelephone, margeChampAuDessusDuRail, margeDroiteApplication, orbeSurChemin, panneauTelephone, PLANCHER_PANNEAU_TELEPHONE } from '../src';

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
    // Une somme ou une différence au premier niveau (hors parenthèses) d'abord · la dernière, de gauche à droite.
    let p = 0, op = -1;
    for (let i = 0; i < e.length; i++) { const c = e[i]; if (c === '(') p++; else if (c === ')') p--; else if (p === 0 && (e.startsWith(' + ', i) || e.startsWith(' - ', i))) op = i; }
    if (op >= 0) return e[op + 1] === '+' ? px(e.slice(0, op)) + px(e.slice(op + 3)) : px(e.slice(0, op)) - px(e.slice(op + 3));
    if (/^max\(/.test(e)) return Math.max(...decouper(e.slice(4, -1)).map(px));
    if (/^min\(/.test(e)) return Math.min(...decouper(e.slice(4, -1)).map(px));
    if (/^[\d.]+vw$/.test(e)) return (Number.parseFloat(e) * vw) / 100;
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

  it('le champ d’un fil dans la page · sa marge de défilement amène ce qui le suit au-dessus du rail, d’un écart', () => {
    // Le cas mesuré · « Envoyer » (44 px) à 10 px sous le champ.
    const sous = 10 + 44;
    const m = margeChampAuDessusDuRail(sous);
    expect(m.scrollMarginBottom).toBe(`calc(${sous + DEGAGEMENT_RAIL_TELEPHONE}px + env(safe-area-inset-bottom, 0px))`);
    // Résolu à l'écran (zone sûre nulle) · le champ défile jusqu'à `marge` du bas ; ce qui le suit finit au-dessus du rail.
    const marge = Number(/calc\((\d+)px/.exec(m.scrollMarginBottom)![1]);
    for (const ecran of [375, 740, 844]) {
      const basSuite = ecran - marge + sous;
      const hautRail = ecran - C.railBas - C.railHauteur;
      expect(hautRail - basSuite, `écran de ${ecran} px · « Envoyer » finit à ${basSuite}, le rail commence à ${hautRail}`).toBe(C.ecart);
    }
    expect(margeChampAuDessusDuRail(-5).scrollMarginBottom, 'une hauteur négative ne retire rien au dégagement').toContain(`${DEGAGEMENT_RAIL_TELEPHONE}px`);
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

  it('au téléphone, la feuille (« Tous les modules », marques) est centrée · les marges de l’application tant qu’elle remplit la largeur, centrée à 360 px au-delà', () => {
    const f = feuilleTelephone();
    expect([typeof f.right, typeof f.width], 'la feuille du téléphone ne pose ni marge ni largeur · la maquette la laisse à 10 px à gauche, 22 à droite').toEqual(['string', 'string']);
    for (const vw of [320, 360, 375, 384, 390, 414, 430, 568, 667, 760]) {
      const droite = resoudre(f.right, vw);
      const largeur = resoudre(f.width, vw);
      const gauche = vw - droite - largeur;
      expect([vw, gauche], `à ${vw} px, la feuille est décalée · ${gauche} px à gauche, ${droite} à droite`).toEqual([vw, droite]);
      expect(largeur, `à ${vw} px, la feuille dépasse sa largeur de la maquette`).toBeLessThanOrEqual(C.sheetLargeurMax);
      if (vw - 2 * C.appMargeTelephone <= C.sheetLargeurMax) expect(droite, `à ${vw} px, la feuille ne prend pas la marge de l’application au téléphone`).toBe(C.appMargeTelephone);
      else expect(largeur, `à ${vw} px, la feuille n’a plus sa largeur de la maquette`).toBe(C.sheetLargeurMax);
    }
    // Relevé (main f670c259) · la maquette laissait 10 px à gauche et 22 à droite à 390 et 360 px.
    const maquette = (vw: number) => vw - C.sheetDroiteMaquette - Math.min(C.sheetLargeurMax, vw - C.sheetRetraitLargeur);
    expect([maquette(390), maquette(360)], 'la cause relevée a changé · relire le tableau de `feuilleTelephone`').toEqual([10, 10]);
  });

  it('au téléphone, la cloche et le profil prennent la marge de l’application · la cloche centrée jusqu’à 454 px, le profil jusqu’à 384, alignés à droite au-delà', () => {
    const p = panneauTelephone();
    // `.notif{width:min(430px,calc(100vw - 24px))}` et `.memenu{width:min(360px,…)}` · les largeurs de la feuille, inchangées.
    const largeurs = { cloche: (vw: number) => Math.min(430, vw - C.panneauRetraitLargeur), profil: (vw: number) => Math.min(C.profilLargeurMax, vw - C.panneauRetraitLargeur) };
    for (const vw of [320, 360, 384, 390, 430, 454]) {
      const droite = resoudre(p.right, vw);
      expect(droite, `à ${vw} px, la marge droite n’est plus celle de l’application au téléphone`).toBe(C.appMargeTelephone);
      const gaucheCloche = vw - droite - largeurs.cloche(vw);
      expect([vw, gaucheCloche], `à ${vw} px, la cloche est décalée · ${gaucheCloche} px à gauche, ${droite} à droite`).toEqual([vw, droite]);
      const gaucheProfil = vw - droite - largeurs.profil(vw);
      if (vw <= C.profilLargeurMax + C.panneauRetraitLargeur) expect([vw, gaucheProfil], `à ${vw} px, le profil est décalé · ${gaucheProfil} px à gauche`).toEqual([vw, droite]);
      else expect(gaucheProfil, `à ${vw} px, le profil déborde à gauche`).toBeGreaterThan(droite);
    }
  });

  it('au téléphone, le bandeau d’arrivée prend la marge de l’application · centré jusqu’à 424 px, aligné à droite au-delà, sur le bord de la cloche qu’il ouvre', () => {
    const b = bandeauTelephone();
    expect(typeof b.right, 'le bandeau du téléphone ne pose pas de marge · la maquette le laisse à 4 px à gauche, 20 à droite').toBe('string');
    const largeur = (vw: number) => Math.min(C.bandeauLargeurMax, vw - C.panneauRetraitLargeur);
    for (const vw of [320, 360, 390, 414, 424, 430, 568, 667, 760]) {
      const droite = resoudre(b.right, vw);
      expect(droite, `à ${vw} px, la marge droite du bandeau n’est plus celle de l’application au téléphone`).toBe(C.appMargeTelephone);
      expect(droite, `à ${vw} px, le bandeau et la cloche qu’il ouvre ne partagent plus leur bord droit`).toBe(resoudre(panneauTelephone().right, vw));
      const gauche = vw - droite - largeur(vw);
      if (vw - C.panneauRetraitLargeur <= C.bandeauLargeurMax) expect([vw, gauche], `à ${vw} px, le bandeau est décalé · ${gauche} px à gauche, ${droite} à droite`).toEqual([vw, droite]);
      else expect(gauche, `à ${vw} px, le bandeau déborde à gauche`).toBeGreaterThan(droite);
    }
  });

  /** `max(calc(100svh - A - zones), min(P, calc(100vh - B)))` résolu à une hauteur d'écran (zones sûres à 0). */
  const hauteurPanneau = (vh: number) => {
    const m = /^max\(calc\(100svh - (\d+)px - env\(safe-area-inset-top, 0px\) - env\(safe-area-inset-bottom, 0px\)\), min\((\d+)px, calc\(100vh - (\d+)px\)\)\)$/.exec(panneauTelephone().maxHeight);
    expect(m, `hauteur maximale inattendue · ${panneauTelephone().maxHeight}`).not.toBeNull();
    const [a, plancher, b] = [Number(m![1]), Number(m![2]), Number(m![3])];
    return Math.max(vh - a, Math.min(plancher, vh - b));
  };

  it('au téléphone, en portrait, la cloche et le profil s’arrêtent au-dessus du rail, d’un écart · même sur un iPhone SE', () => {
    for (const vh of [548, 664, 740]) {
      const bas = C.panneauHaut + hauteurPanneau(vh);
      const hautRail = vh - C.railBas - C.railHauteur;
      expect(bas, `à ${vh} px de haut, le panneau descend sous le rail (bas ${bas}, rail ${hautRail})`).toBeLessThanOrEqual(hautRail - C.ecart);
      expect(hauteurPanneau(vh) - C.panneauChassis, `à ${vh} px de haut, la liste ne montre plus deux notifications courtes`).toBeGreaterThanOrEqual(2 * C.notifCourte + C.notifEcart + C.notifGroupe);
    }
  });

  it('en paysage (375 et 360 px de haut), la liste ne disparaît plus · jamais moins que la maquette, deux notifications courtes dès que l’écran le permet', () => {
    expect(PLANCHER_PANNEAU_TELEPHONE, 'le plancher n’est plus « deux notifications courtes » sous l’en-tête et les filtres').toBe(C.panneauChassis + C.notifGroupe + 2 * C.notifCourte + C.notifEcart);
    // Relevé de la relecture (Chrome) · sans plancher, 7 px à 667 × 375 et 0 px à 740 × 360 ; la maquette en donnait 72 et 57.
    for (const vh of [320, 360, 375, 414, 480, 500]) {
      const liste = hauteurPanneau(vh) - C.panneauChassis;
      const maquette = vh - C.panneauRetraitMaquette - C.panneauChassis;
      const deuxCourtes = 2 * C.notifCourte + C.notifEcart + C.notifGroupe;
      expect(liste, `à ${vh} px de haut, la liste tombe à ${liste} px · la maquette en laissait ${maquette}`).toBeGreaterThanOrEqual(Math.min(deuxCourtes, maquette));
      expect(C.panneauHaut + hauteurPanneau(vh), `à ${vh} px de haut, le panneau sort de l’écran`).toBeLessThanOrEqual(vh);
    }
    expect(hauteurPanneau(375) - C.panneauChassis, 'à 667 × 375, la liste ne garde pas la place de la maquette').toBe(74);
    expect(hauteurPanneau(360) - C.panneauChassis, 'à 740 × 360, la liste ne garde pas la place de la maquette').toBe(59);
  });

  it('une feuille ancrée sous son déclencheur · juste dessous, alignée à gauche, jamais plus haute que l’écran', () => {
    expect(ancrageSousDeclencheur({ left: 33, bottom: 77 }, 900)).toEqual({ top: '85px', left: '33px', right: 'auto', bottom: 'auto', maxHeight: '799px', overflowY: 'auto' });
    expect(ancrageSousDeclencheur({ left: 33, bottom: 800 }, 900).maxHeight).toBe('160px');
  });
});
