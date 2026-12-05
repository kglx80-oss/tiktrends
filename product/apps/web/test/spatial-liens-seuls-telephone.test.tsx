// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CIBLE_TACTILE_PX, ZOOM_VUE_SECTION } from '@tiktrends/core';

/**
 * Les liens SEULS du parcours téléphone complet (main 95506420, banc, 390 × 844
 * et 360 × 780) · ni dans une phrase (la coquille étend ceux-là), ni bouton ·
 *  · `/admin/intelligence` · le site de chaque concurrent · 53 à 69 × 17,4 ;
 *  · `/console` · « Support » 45 × 17,4, le titre d'un ticket 189 × 34,8 (deux lignes) ;
 *  · `/veille/formats/[f]` · « Tous les formats » 111 × 17 à l'écran (zoom 0,9).
 *
 * On MONTE les vraies vues, téléphone simulé (`matchMedia`), et on lit la
 * boîte que chaque lien reçoit · sa hauteur À L'ÉCRAN (ligne mesurée au banc
 * + rembourrage, sous le zoom de la vue) atteint 44 px, et la marge négative
 * égale garde la mise en page. Au bureau · le style de la maquette, inchangé.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('../app/actions/platform', () => ({ updatePlanConfigAction: async () => {} }));
vi.mock('../app/actions/beta', () => ({ grantTestPackAction: async () => {}, revokeTrialAction: async () => {} }));

const { Intelligence } = await import('../spatial/vues/admin/Intelligence');
const { Console } = await import('../spatial/vues/admin/Console');
const { PageFormat } = await import('../spatial/vues/formats/PageFormat');
const { avecSpatial } = await import('./spatial/fournisseur');
const { BANDEAU } = await import('./spatial/props-admin');

let telephone = true;
window.matchMedia = ((q: string) => ({ matches: q === '(max-width: 760px)' && telephone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
let racine: Root | null = null;
let hote: HTMLElement;
const monter = async (n: ReactNode) => {
  hote = document.createElement('div'); document.body.appendChild(hote);
  await act(async () => { racine = createRoot(hote); racine.render(avecSpatial(n)); });
  return hote;
};
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; });
/**
 * La VRAIE feuille de la maquette, chargée dans le document · la marge que la
 * feuille donne au lien et le rognage de ses ancêtres (`.atr>span{overflow:hidden}`)
 * se lisent dans le style calculé (relecture de #1193 · une somme de styles en
 * ligne ne voyait ni l'un ni l'autre).
 */
const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
let feuille: HTMLStyleElement;
beforeAll(() => { feuille = document.createElement('style'); feuille.textContent = CSS; document.head.appendChild(feuille); });
afterAll(() => feuille.remove());
const ROGNE = /^(hidden|clip)$/;
/** Les ancêtres PROCHES du lien (jusqu'à sa tuile, exclue · elle est loin du lien) qui rognent ce qui déborde. */
const rogneurs = (a: HTMLElement) => {
  const out: string[] = [];
  for (let e = a.parentElement; e && !e.classList.contains('tile'); e = e.parentElement) {
    const c = getComputedStyle(e);
    if ([c.overflow, c.overflowX, c.overflowY].some((o) => ROGNE.test(o))) out.push(`${e.tagName.toLowerCase()}${e.className ? `.${e.className}` : ''} (overflow ${c.overflow || c.overflowY})`);
  }
  return out;
};
const px = (v: string) => Number.parseFloat(v) || 0;

const CONCURRENTS = [
  { key: 'atria', name: 'Atria', tag: 'Analyse', url: 'https://atria.com', pricing: 'x', strengths: [], weaknesses: [], us: 'x' },
  { key: 'foreplay', name: 'Foreplay', tag: 'Veille', url: 'https://foreplay.co', pricing: 'x', strengths: [], weaknesses: [], us: 'x' },
] as unknown as Parameters<typeof Intelligence>[0]['concurrents'];
const intelligence = <Intelligence bandeau={BANDEAU} capacites={[]} ecarts={[]} avantages={[]} pile={[]} concurrents={CONCURRENTS} survie={null} bilan={null} perf={null} />;
const consoleVue = (
  <Console bandeau={BANDEAU} message={null} deploiement={{ etat: { libelle: 'ok', c: 'g' }, resume: 'r', cases: [] }}
    plateforme={{ kpis: [], repartition: [], tarifs: [], espaces: [] }} essais={{ espaces: [], creditsDefaut: 300, joursDefaut: 14, lignes: [] }}
    espace={{ nom: 'GLX', kpis: [], roles: [], membres: [], tickets: [{ id: 't1', titre: 'L’export CSV ne prend pas les filtres', statut: 'Ouvert', auteur: 'Marine', le: '2 déc.' }] }} />
);
const format = <PageFormat sousNav={[{ href: '/veille/formats', libelle: 'Formats' }]} cle="avap" image={null} marque={null} pastille={null} tuiles={[]} nouveauProjet="/studio/projets/nouveau?type=ads" meilleurExemple={null} exemples={[]} formatClassement={null} />;

/**
 * Ce que le banc a mesuré À L'ÉCRAN, avant correctif · le lien (repéré par son
 * texte), sa hauteur sur UNE ligne et le zoom de sa vue. Le titre d'un ticket,
 * relevé sur deux lignes (34,8), fait 18,85 sur une seule · on garde le cas le plus court.
 */
const RELEVE: ReadonlyArray<{ vue: ReactNode; ecran: string; texte: string; ligne: number; zoom: number }> = [
  { vue: intelligence, ecran: '/admin/intelligence', texte: 'atria.com', ligne: 17.4, zoom: 1 },
  { vue: intelligence, ecran: '/admin/intelligence', texte: 'foreplay.co', ligne: 17.4, zoom: 1 },
  { vue: consoleVue, ecran: '/console', texte: 'Support', ligne: 17.4, zoom: 1 },
  { vue: consoleVue, ecran: '/console', texte: 'L’export CSV ne prend pas les filtres', ligne: 18.85, zoom: 1 },
  { vue: format, ecran: '/veille/formats/[format]', texte: 'Tous les formats', ligne: 17, zoom: ZOOM_VUE_SECTION.veille! },
];
const lien = (h: HTMLElement, texte: string) => [...h.querySelectorAll<HTMLAnchorElement>('a[href]')].find((a) => a.textContent?.trim() === texte);

describe('Liens seuls au téléphone · 44 px à l’écran, la mise en page ne bouge pas', () => {
  for (const r of RELEVE) {
    it(`${r.ecran} · « ${r.texte} » (${r.ligne} px à l’écran au banc)`, async () => {
      const a = lien(await monter(r.vue), r.texte);
      expect(a, `« ${r.texte} » introuvable`).toBeDefined();
      const v = px(a!.style.paddingTop);
      // La ligne mesurée à l'écran, ramenée en px CSS, plus deux rembourrages · puis remise sous le zoom de la vue.
      const ecran = (r.ligne / r.zoom + 2 * v) * r.zoom;
      expect(ecran, `« ${r.texte} » · ${ecran.toFixed(1)} px de haut à l’écran, sous la cible`).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
      expect([a!.style.paddingBottom, a!.style.marginTop], `« ${r.texte} » · la zone pousserait la mise en page vers le bas`).toEqual([`${v}px`, `-${v}px`]);
      expect(a!.style.position, 'sans `relative`, un voisin peint après passe devant la zone').toBe('relative');
      expect(rogneurs(a!), `« ${r.texte} » · un ancêtre proche rogne la zone étendue · la cible réelle reste sous 44 px`).toEqual([]);
    });
  }

  it('la marge du bas que la FEUILLE donne au lien est gardée · rembourrage + marge en ligne = marge de la feuille (« Tous les formats » · 14 px)', async () => {
    for (const r of RELEVE) {
      telephone = false;
      const base = px(getComputedStyle(lien(await monter(r.vue), r.texte)!).marginBottom);
      act(() => racine?.unmount()); racine = null; hote.remove();
      telephone = true;
      const a = lien(await monter(r.vue), r.texte)!;
      const v = px(a.style.paddingBottom);
      expect(v + px(a.style.marginBottom), `« ${r.texte} » · la suite remonte de ${base - v - px(a.style.marginBottom)} px (marge de la feuille ${base} px écrasée)`).toBe(base);
      act(() => racine?.unmount()); racine = null; hote.remove();
    }
    expect(px(/\.back2\{[^}]*margin-bottom:(\d+)px/.exec(CSS)?.[1] ?? '0'), '`.back2{margin-bottom}` a changé · relire `MARGE_BAS_RETOUR_PX`').toBe(14);
  });

  it('« Tous les formats » garde son icône alignée (inline-flex), les autres deviennent des blocs en ligne', async () => {
    expect(lien(await monter(format), 'Tous les formats')!.style.display, 'l’icône de retour décroche de son texte').toBe('inline-flex');
    act(() => racine?.unmount()); hote.remove();
    expect(lien(await monter(intelligence), 'atria.com')!.style.display).toBe('inline-block');
  });
});

describe('Liens seuls au bureau · rien ne change', () => {
  it('ni rembourrage, ni marge, ni affichage posés · le style de la maquette seul', async () => {
    telephone = false;
    for (const r of RELEVE) {
      const a = lien(await monter(r.vue), r.texte)!;
      expect([a.style.paddingTop, a.style.marginTop, a.style.display, a.style.position], `« ${r.texte} » reçoit un style au bureau`).toEqual(['', '', '', '']);
      act(() => racine?.unmount()); racine = null; hote.remove();
    }
  });
});
