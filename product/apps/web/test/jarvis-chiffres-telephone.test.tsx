// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { encartKpiJarvis } from '@tiktrends/core';

/**
 * Jarvis au téléphone · les chiffres clés (banc local · groupe G7) · « Chiffres
 * clés » Meta en quatre tuiles « n.c. » d'une rangée chacune (684 px de haut à
 * 390 pour quatre valeurs absentes).
 *
 * Cause · la feuille de la maquette (figée) passe `.grid4` à une colonne sous
 * 760 px. Correctif en ligne · deux colonnes au téléphone, comme la feuille le
 * fait déjà sous 1100 px. On MONTE l'écran, téléphone simulé (`matchMedia`),
 * et on lit la grille rendue · le bureau et le rendu serveur ne changent pas.
 *
 * L'ordre, lui, se défend déjà · la feuille passe la colonne des archives
 * APRÈS le fil sous 1000 px (`.jarch{order:2}`) · la conversation d'abord.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({ usePathname: () => '/jarvis', useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn(), clearChatAction: vi.fn(), onboardingThreadAction: vi.fn(), clearOnboardingAction: vi.fn() }));
vi.mock('../app/actions/jarvis-conversations', () => ({ creerConversationAction: vi.fn(), renommerConversationAction: vi.fn() }));
vi.mock('../app/actions/adsmap-draft', () => ({ draftConceptAction: vi.fn() }));

const { Jarvis } = await import('../spatial/vues/jarvis/Jarvis');
const { FournisseurSpatial } = await import('../spatial/coquille/contexte');

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
/** Le contenu des blocs `@media (max-width:<n>px){…}` de la feuille. */
const blocs = (n: number) => [...CSS.matchAll(new RegExp(`@media \\(max-width:${n}px\\)\\{`, 'g'))].map((m) => {
  let i = m.index! + m[0].length, prof = 1;
  while (prof > 0 && i < CSS.length) { if (CSS[i] === '{') prof++; else if (CSS[i] === '}') prof--; i++; }
  return CSS.slice(m.index! + m[0].length, i - 1);
}).join('\n');
/** La valeur de `grid-template-columns` donnée à `.grid4` dans un bloc (sélecteur groupé compris). */
const colonnesGrid4 = (bloc: string) => [...bloc.matchAll(/([^{}]*)\{([^}]*)\}/g)].filter((m) => m[1]!.split(',').map((s) => s.trim()).includes('.grid4')).map((m) => /grid-template-columns:([^;}]*)/.exec(m[2]!)?.[1]).filter(Boolean);

let telephone = true;
window.matchMedia = ((q: string) => ({
  get matches() { return q === '(max-width: 760px)' && telephone; }, media: q,
  addEventListener: () => {}, removeEventListener: () => {},
})) as unknown as typeof window.matchMedia;

const T0 = '2026-12-01T10:00:00.000Z';
const CTX = { utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Propriétaire' }, credits: { solde: 10, dotation: 20, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {} };
/** Les deux états de l'encart · vide (quatre « n.c. ») et une source lue (la plus longue valeur plausible). */
const VIDE = encartKpiJarvis(null);
const SOURCE = encartKpiJarvis({ plateforme: 'Meta Ads', periode: '30 derniers jours', kpis: [
  { cle: 'depense', libelle: 'Dépense', valeur: '1\u202f234\u202f567 €', variation: '+12 %' }, { cle: 'cpa', libelle: 'CPA', valeur: '12,34 €', variation: null },
  { cle: 'roas', libelle: 'ROAS', valeur: '3,21', variation: null }, { cle: 'valeur', libelle: 'Valeur d’achat', valeur: '4\u202f567\u202f890 €', variation: null },
] });
const ecran = (kpi: typeof VIDE) => (
  <FournisseurSpatial value={CTX as never}>
    <Jarvis marque={{ id: 'b1', nom: 'Maison Solène' }} conversations={[]} iterations={null} measuredAds={0} kpi={kpi} cout="Coût annoncé." maintenant={T0} />
  </FournisseurSpatial>
);

let el: HTMLDivElement | null = null; let root: Root | null = null;
async function monter(kpi = VIDE) {
  el = document.createElement('div'); document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root!.render(ecran(kpi)); });
  return el.querySelector('.grid4') as HTMLElement;
}
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; telephone = true; });

describe('Jarvis au téléphone · les chiffres clés tiennent sur deux colonnes (G7)', () => {
  it('la cause est toujours dans la feuille · une colonne sous 760 px, deux sous 1100 px', () => {
    expect(colonnesGrid4(blocs(760)), '.grid4 n’est plus à une colonne au téléphone · relire la cause').toEqual(['1fr']);
    expect(colonnesGrid4(blocs(1100)), 'la tablette n’est plus à deux colonnes · le téléphone s’alignait sur elle').toEqual(['repeat(2,minmax(0,1fr))']);
    expect(CSS, 'l’ordre « la conversation d’abord » a disparu de la feuille').toMatch(/@media \(max-width:1000px\)\{\.jws\{grid-template-columns:1fr\}\.jarch\{max-height:300px;order:2\}\}/);
  });

  for (const [etat, kpi] of [['vide', VIDE], ['source lue', SOURCE]] as const) {
    it(`au téléphone · quatre tuiles en deux colonnes, une valeur longue passe à la ligne (${etat})`, async () => {
      const grille = await monter(kpi);
      expect(grille.querySelectorAll(':scope > .kfig').length).toBe(4);
      expect(grille.style.gridTemplateColumns, 'les chiffres clés restent sur une colonne au téléphone · une rangée par tuile').toBe('repeat(2,minmax(0,1fr))');
      // Demi-tuile de 108 px à 360 · « 1 234 567 € » en mesure 114 (banc) · la tuile rogne (`.tile{overflow:hidden}`).
      for (const v of grille.querySelectorAll<HTMLElement>('.kfig .v')) expect(v.style.overflowWrap, `« ${v.textContent} » serait rognée dans sa demi-tuile`).toBe('anywhere');
    });

    it(`au bureau et au rendu serveur · la feuille décide seule (${etat})`, async () => {
      telephone = false;
      const grille = await monter(kpi);
      expect(grille.getAttribute('style'), 'le bureau reçoit un style de téléphone').toBeNull();
      for (const v of grille.querySelectorAll('.kfig .v')) expect(v.getAttribute('style'), 'une valeur du bureau reçoit un style de téléphone').toBeNull();
      const serveur = document.createElement('div');
      serveur.innerHTML = renderToStaticMarkup(ecran(kpi));
      expect(serveur.querySelector('.grid4')!.getAttribute('style'), 'le rendu serveur (qui vaut bureau) reçoit un style de téléphone').toBeNull();
    });
  }
});
