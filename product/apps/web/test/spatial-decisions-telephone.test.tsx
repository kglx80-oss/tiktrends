// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MESURE_DECISIONS_TELEPHONE, sousNavResultats } from '@tiktrends/core';

/**
 * « À décider » au téléphone · relevé n° 2, G-D. Sur `main` 6cb383ab, la ligne
 * d'une décision reprenait la grille `.tl .ev` de la maquette
 * (`auto minmax(0,1fr) auto`) sans règle téléphone · la pastille et les trois
 * gestes gardaient leur largeur, le titre s'écrivait un mot par ligne
 * (« Valider / le / verdict / de B2 / v1 »). Mesures · `MESURE_DECISIONS_TELEPHONE`
 * (`decisions-telephone`, noyau), relues ci-dessous.
 *
 * On MONTE l'écran, téléphone simulé (`matchMedia`), et on lit le style de
 * chaque ligne · une seule colonne, la pastille à sa largeur, les gestes sous
 * le titre. Au bureau et au rendu serveur, la grille de la maquette, intacte.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('next/navigation', () => ({ usePathname: () => '/adsmap', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../app/actions/adsmap-decisions', () => ({ resolveDecisionAction: vi.fn(), refreshDecisionsAction: vi.fn() }));

import { FournisseurSpatial, type CtxSpatial } from '../spatial/coquille/contexte';
import { Decisions } from '../spatial/vues/resultats/Decisions';

const CTX: CtxSpatial = {
  utilisateur: { nom: 'K', initiales: 'K', email: 'k@x.fr', role: 'Propriétaire' },
  credits: { solde: 10, dotation: 10, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
};
const ID = '0b7c6f1e-1d2a-4c3b-9e8f-112233445566';
const ecran = (
  <FournisseurSpatial value={CTX}>
    <Decisions sousNav={sousNavResultats({ admin: true })} sous="s" resume="2 décisions" ecartees={0} erreur={null} decisions={[
      { id: 'd1', type: 'review_learning', titre: 'Valider le verdict de B2 v1', action: 'Relire la fiche', priorite: 2, enJeu: 168, adId: ID },
      { id: 'd2', type: 'coverage_gap', titre: 'Angle jamais testé : « nous contre eux »', action: '', priorite: 4, enJeu: null, adId: null },
    ]} />
  </FournisseurSpatial>
);

let telephone = true;
window.matchMedia = ((q: string) => ({ matches: q === '(max-width: 760px)' && telephone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
let racine: Root | null = null;
let hote: HTMLElement;
const monter = () => { hote = document.createElement('div'); document.body.appendChild(hote); act(() => { racine = createRoot(hote); racine.render(ecran); }); return hote; };
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; });

const lignes = (h: ParentNode) => [...h.querySelectorAll<HTMLElement>('.tl > .ev')];
const pistes = (v: string) => v.trim().split(/\s+(?![^(]*\))/).filter(Boolean);

describe('« À décider » · la cause, dans la feuille de la maquette', () => {
  it('`.tl .ev` est une grille à trois colonnes, et aucune règle téléphone ne la replie', () => {
    const css = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
    expect(css, '`.tl .ev` a changé dans la feuille · relire `decisions-telephone`').toContain('.tl .ev{display:grid;grid-template-columns:auto minmax(0,1fr) auto;');
    // Les seules règles de la feuille sur `.tl .ev` · la grille et le filet de la première ligne, hors de toute media.
    const regles = css.match(/[^{}]*\.tl \.ev[^{}]*\{/g)!.map((r) => r.trim());
    expect(regles, 'une règle de la feuille touche désormais `.tl .ev` (téléphone ?) · le correctif en ligne est peut-être en trop').toEqual(['.tl .ev{', '.tl .ev:first-child{']);
  });
});

describe('« À décider » · la mesure du banc, écrite dans le noyau', () => {
  it('avant · colonne du titre à 0 px (un mot par ligne) ; après · le titre sur une ligne, à 390 et 360', () => {
    for (const [ecran, m] of Object.entries(MESURE_DECISIONS_TELEPHONE)) {
      expect(m.avant.colonneTitre, `${ecran} · la mesure d’avant ne montre plus le défaut`).toBe(0);
      expect(Math.min(...m.avant.lignesTitre), `${ecran} · avant, un mot par ligne`).toBeGreaterThan(1);
      expect(m.apres.colonneTitre, `${ecran} · après, la colonne du titre reste vide`).toBeGreaterThan(200);
      expect(m.apres.lignesTitre, `${ecran} · après, un titre court tient sur une ligne`).toEqual([1, 1]);
    }
  });
});

describe('« À décider » au téléphone · une décision par bloc empilé', () => {
  it('chaque ligne n’a qu’UNE colonne · le titre prend toute la largeur au lieu des ≈ 45 px laissés par la pastille et les gestes', () => {
    const ls = lignes(monter());
    expect(ls.length).toBe(2);
    for (const l of ls) {
      const p = pistes(l.style.gridTemplateColumns);
      expect(p, 'la ligne garde plusieurs colonnes · le titre se partage encore la largeur').toEqual(['minmax(0, 1fr)']);
      expect(l.style.alignItems, 'l’alignement en haut de la ligne a disparu').toBe('start');
    }
  });

  it('la pastille garde sa largeur de texte, les gestes passent sous le titre, alignés sur lui', () => {
    for (const l of lignes(monter())) {
      const [pastille, , gestes] = [...l.children] as HTMLElement[];
      expect(pastille!.className).toMatch(/^pill/);
      expect(pastille!.style.justifySelf, 'la pastille s’étire sur toute la ligne').toBe('start');
      expect(gestes!.style.justifyContent, 'les gestes restent poussés à droite, loin du titre').toBe('flex-start');
      expect(gestes!.style.flexWrap).toBe('wrap');
    }
  });
});

describe('« À décider » au bureau · la grille de la maquette, intacte', () => {
  it('monté au bureau · aucune colonne posée, pastille sans style, gestes à droite', () => {
    telephone = false;
    for (const l of lignes(monter())) {
      expect(l.style.gridTemplateColumns, 'le bureau reçoit la colonne du téléphone').toBe('');
      const [pastille, , gestes] = [...l.children] as HTMLElement[];
      expect(pastille!.getAttribute('style'), 'la pastille reçoit un style au bureau').toBeNull();
      expect(gestes!.style.justifyContent).toBe('flex-end');
    }
  });

  it('rendu serveur · identique au bureau (la parité avec la maquette tient)', () => {
    const d = document.createElement('div');
    d.innerHTML = renderToStaticMarkup(ecran);
    for (const l of lignes(d)) {
      expect(l.getAttribute('style')).toBe('align-items:start');
      expect(l.firstElementChild!.getAttribute('style')).toBeNull();
    }
  });
});
