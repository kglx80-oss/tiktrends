import { describe, expect, it } from 'vitest';
import {
  BANDE_RAIL_BAS, CHROMES_PAYSAGE_BANC, CHROME_PAYSAGE_MEDIAN, COUCHES_BASSES as C, EXCEPTIONS_PAYSAGE, MEDIA_ECRAN_COURT, MESURES_PAYSAGE, PART_CONTENU_MIN, SEUIL_HAUTEUR_COURTE,
  couchesCourtes, ecranCourt, fermerAuFocusSortant, fermerDansPanneau, idDeclencheurPanneau, partContenu,
} from '../src';

/**
 * Spatial · l'écran COURT (`hauteur-courte`) · la règle pure et le tableau mesuré.
 *
 *  1. le seuil se DÉRIVE de la mesure (chrome médian + bande du rail, 60 %) ·
 *     il n'est écrit nulle part en dur ;
 *  2. la règle · paysage ET largeur du téléphone ET hauteur sous le seuil ·
 *     le portrait (390, 360, iPhone SE barres affichées) et le bureau n'y
 *     tombent jamais, les paysages mesurés toujours ;
 *  3. le tableau mesuré au banc · AVANT (main), la lecture du premier écran
 *     est sous 60 % sur chaque écran mesuré en paysage ; APRÈS (ce lot), elle
 *     est au-dessus, partout.
 */

describe('écran court · le seuil vient de la mesure', () => {
  it('la médiane des 88 chromes relevés au banc, recalculée ici · 173 px', () => {
    const valeurs = Object.entries(CHROMES_PAYSAGE_BANC).flatMap(([v, n]) => Array(n).fill(Number(v)) as number[]).sort((a, b) => a - b);
    expect(valeurs.length, 'les 88 écrans Spatial du relevé').toBe(88);
    const mediane = (valeurs[43]! + valeurs[44]!) / 2;
    expect(mediane).toBe(173);
    expect(CHROME_PAYSAGE_MEDIAN, 'le module doit dériver sa médiane du tableau').toBe(mediane);
  });

  it('(chrome médian + bande du rail) ÷ 0,4, à la dizaine supérieure', () => {
    expect(BANDE_RAIL_BAS).toBe(C.railBas + C.railHauteur);
    const brut = (CHROME_PAYSAGE_MEDIAN + BANDE_RAIL_BAS) / (1 - PART_CONTENU_MIN);
    expect(SEUIL_HAUTEUR_COURTE).toBeGreaterThanOrEqual(brut);
    expect(SEUIL_HAUTEUR_COURTE - brut).toBeLessThan(10);
    // À ce seuil, la mise en page du téléphone laisse juste ~60 % à l'écran médian · en dessous, moins.
    expect(partContenu({ hauteur: SEUIL_HAUTEUR_COURTE, chrome: CHROME_PAYSAGE_MEDIAN, couche: SEUIL_HAUTEUR_COURTE - BANDE_RAIL_BAS })).toBeGreaterThanOrEqual(PART_CONTENU_MIN);
    expect(partContenu({ hauteur: 375, chrome: CHROME_PAYSAGE_MEDIAN, couche: 375 - BANDE_RAIL_BAS })).toBeLessThan(PART_CONTENU_MIN);
  });

  it('la requête média dit la même chose que la règle', () => {
    expect(MEDIA_ECRAN_COURT).toBe(`(max-width: 760px) and (min-aspect-ratio: 3/2) and (max-height: ${SEUIL_HAUTEUR_COURTE}px)`);
  });
});

describe('écran court · qui y tombe', () => {
  const courts = [[667, 375], [740, 360], [568, 320], [640, 360], [732, 412]] as const;
  // 360 × 270 · un portrait de 360 × 640 clavier ouvert (fenêtre redimensionnée) ; 700 × 500 · bureau étroit (1,4).
  const intacts = [[390, 844], [360, 740], [375, 548], [320, 568], [360, 270], [700, 500], [1440, 900], [1280, 800], [1280, 600], [844, 390], [760, 760]] as const;
  for (const [largeur, hauteur] of courts) it(`${largeur} × ${hauteur} (paysage) · court`, () => expect(ecranCourt({ largeur, hauteur })).toBe(true));
  for (const [largeur, hauteur] of intacts) it(`${largeur} × ${hauteur} · inchangé`, () => expect(ecranCourt({ largeur, hauteur })).toBe(false));
});

describe('écran court · le tableau mesuré au banc', () => {
  it('au moins 6 écrans par taille de paysage (667 × 375 et 740 × 360)', () => {
    for (const [l, h] of [[667, 375], [740, 360]]) {
      expect(MESURES_PAYSAGE.filter((m) => m.largeur === l && m.hauteur === h).length, `${l} × ${h}`).toBeGreaterThanOrEqual(6);
    }
  });
  for (const m of MESURES_PAYSAGE) {
    it(`${m.ecran} · ${m.largeur} × ${m.hauteur} · avant sous 60 %, après au-dessus`, () => {
      expect(ecranCourt(m), 'la taille mesurée doit être un écran court').toBe(true);
      const avant = partContenu({ hauteur: m.hauteur, ...m.avant });
      const apres = partContenu({ hauteur: m.hauteur, ...m.apres });
      expect(avant, `main · ${(avant * 100).toFixed(1)} % (le défaut mesuré)`).toBeLessThan(PART_CONTENU_MIN);
      expect(apres, `après · ${(apres * 100).toFixed(1)} % de l’écran pour lire`).toBeGreaterThanOrEqual(PART_CONTENU_MIN);
    });
  }
});

describe('écran court · les exceptions déclarées · elles gagnent, sans passer', () => {
  for (const m of EXCEPTIONS_PAYSAGE) {
    it(`${m.ecran} · ${m.largeur} × ${m.hauteur} · ${m.raison}`, () => {
      expect(ecranCourt(m)).toBe(true);
      const avant = partContenu({ hauteur: m.hauteur, ...m.avant });
      const apres = partContenu({ hauteur: m.hauteur, ...m.apres });
      expect(apres, 'la lecture doit au moins tripler').toBeGreaterThanOrEqual(3 * avant);
      expect(apres, `l’exception est résorbée (${(apres * 100).toFixed(1)} %) · range-la dans MESURES_PAYSAGE`).toBeLessThan(PART_CONTENU_MIN);
    });
  }
});

describe('écran court · les couches', () => {
  it('le rail en colonne, l’orbe et la barre d’action à 14 px du bas, la gouttière de l’orbe seulement si elle est posée', () => {
    const a = couchesCourtes(true), b = couchesCourtes(false);
    expect(a.rail.display).toBe('grid');
    expect(a.rail.gridAutoRows, 'des rangées à leur hauteur · les entrées ne rétrécissent jamais').toBe('max-content');
    expect(a.orbe.bottom).toBe(`calc(${C.railBas}px + env(safe-area-inset-bottom, 0px))`);
    expect(a.barreAction.bottom).toBe(a.orbe.bottom);
    expect('paddingRight' in a.app).toBe(true);
    expect('paddingRight' in b.app).toBe(false);
  });
});

describe('écran court · fermer un panneau qui couvre son déclencheur', () => {
  it('le bouton « Fermer » · écran court ET panneau de l’en-tête (cloche, profil), jamais ailleurs', () => {
    expect(fermerDansPanneau({ court: true, panneau: 'notifs' })).toBe(true);
    expect(fermerDansPanneau({ court: true, panneau: 'profil' })).toBe(true);
    for (const panneau of ['marques', 'modules', 'jarvis', 'raccourcis', null]) expect(fermerDansPanneau({ court: true, panneau }), String(panneau)).toBe(false);
    expect(fermerDansPanneau({ court: false, panneau: 'notifs' })).toBe(false);
  });
  it('le focus sortant · ferme vers une cible hors du panneau, jamais vers rien ni dedans, jamais hors écran court', () => {
    expect(fermerAuFocusSortant({ court: true, panneau: 'notifs', cibleHorsPanneau: true })).toBe(true);
    expect(fermerAuFocusSortant({ court: true, panneau: 'notifs', cibleHorsPanneau: false })).toBe(false);
    expect(fermerAuFocusSortant({ court: true, panneau: 'profil', cibleHorsPanneau: null })).toBe(false);
    expect(fermerAuFocusSortant({ court: false, panneau: 'profil', cibleHorsPanneau: true })).toBe(false);
  });
});

describe('écran court · le déclencheur d’un panneau, par son id (iOS Safari ne focalise pas un bouton touché)', () => {
  it('cloche → #bell, profil → #me, rien ailleurs', () => {
    expect([idDeclencheurPanneau('notifs'), idDeclencheurPanneau('profil'), idDeclencheurPanneau('marques'), idDeclencheurPanneau(null)]).toEqual(['bell', 'me', null, null]);
  });
});
