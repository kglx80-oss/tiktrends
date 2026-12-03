// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · les tables d'argent se LISENT au téléphone · elles
 * défilent de côté au lieu de rogner leurs cellules (mesure au banc, iPhone 13 ·
 * « Derniers appels » montrait « 0,… $ », « Marge par opération » 17 cellules
 * rognées, la console « Tous les espaces » 12). Chaque table porte une largeur
 * minimale MESURÉE (`LARGEUR_MIN_TABLE_TELEPHONE`, tableau dans `outils.ts`) ;
 * chacune vit en PLEINE largeur (jamais dans une demi-tuile `.agrid2`) et sa
 * largeur tient dans cette zone (866 px à 1280). Un vrai nom long de modèle
 * (Kling) passe à la ligne au lieu de se rogner. On rend les vues et on lit
 * le DOM et le style.
 */

vi.mock('next/navigation', () => ({ usePathname: () => '/admin', useRouter: () => ({ push: () => {}, refresh: () => {} }), redirect: () => {} }));
vi.mock('../app/actions/reconciliation-depense', () => ({ reconcilierDepenseAction: async () => ({ statut: 'initial', message: '' }) }));
vi.mock('../app/actions/platform', () => ({ updatePlanConfigAction: async () => {} }));
vi.mock('../app/actions/beta', () => ({ grantTestPackAction: async () => {}, revokeTrialAction: async () => {} }));

import { LARGEUR_MIN_TABLE_TELEPHONE } from '@tiktrends/core';
import { Couts } from '../spatial/vues/admin/Couts';
import { Console } from '../spatial/vues/admin/Console';
import { avecSpatial } from './spatial/fournisseur';
import { BANDEAU, propsCouts } from './spatial/props-admin';

/** Zone pleine largeur du bureau à 1280 (menu déplié) · une table hors `.agrid2` y vit. */
const ZONE_PLEINE = 866;
const MODELE_LONG = 'fal-ai/kling-video/v2.1/standard/image-to-video';

const doc = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
const rendre = (n: React.ReactElement) => doc(renderToStaticMarkup(avecSpatial(n)));

const couts = rendre(<Couts {...propsCouts()} parPoste={[{ poste: 'studio:image', montant: '0,080 $', appels: '1 appel', part: 50 }]} appels={[{ id: 'a', quand: '2 déc.', fournisseur: 'fal', modele: MODELE_LONG, poste: 'studio:image', jetons: 'n.c.', cout: '0,080 $' }]} />);
const consoleVue = rendre(<Console
  bandeau={BANDEAU} message={null}
  deploiement={{ etat: { libelle: 'ok', c: 'g' }, resume: 'r', cases: [] }}
  plateforme={{ kpis: [], repartition: [], tarifs: [], espaces: [{ id: 'w1', nom: 'GLX', formule: 'Core', membres: 2, credits: '300', actif: false, creeLe: '2 déc.' }] }}
  essais={{ espaces: [{ id: 'w1', nom: 'GLX' }], creditsDefaut: 300, joursDefaut: 14, lignes: [{ id: 'w1', nom: 'GLX', type: 'beta', formule: 'Core', credits: '300', essai: { texte: '5 j restants', c: 'g' }, coupable: true }] }}
  espace={{ nom: 'GLX', kpis: [], roles: [], membres: [], tickets: [] }}
/>);

const CAS = [
  { vue: couts, table: 'operations', cle: 'operationsCouts' },
  { vue: couts, table: 'postes', cle: 'postesCouts' },
  { vue: couts, table: 'appels', cle: 'appelsCouts' },
  { vue: consoleVue, table: 'espaces', cle: 'espacesConsole' },
  { vue: consoleVue, table: 'essais', cle: 'essaisConsole' },
] as const;

describe('Tour de contrôle · les tables d’argent défilent au téléphone, sans rogner', () => {
  for (const c of CAS) {
    it(`${c.table} · défile à partir de ${LARGEUR_MIN_TABLE_TELEPHONE[c.cle]} px, et tient dans sa zone au bureau`, () => {
      const t = c.vue.querySelector<HTMLElement>(`.atable[data-table="${c.table}"]`);
      expect(t, `table « ${c.table} » absente`).not.toBeNull();
      expect(t!.style.overflowX, `« ${c.table} » ne défile pas · ses cellules se rognent au téléphone`).toBe('auto');
      const min = /minmax\((\d+)px, 1fr\)/.exec(t!.style.gridTemplateColumns);
      expect(min, `« ${c.table} » sans largeur minimale`).not.toBeNull();
      expect(Number(min![1])).toBe(LARGEUR_MIN_TABLE_TELEPHONE[c.cle]);
      // La zone se lit dans le rendu · une table posée dans une demi-tuile (`.agrid2`) n'a plus la pleine largeur.
      expect(t!.closest('.agrid2'), `« ${c.table} » posée en demi-tuile · sa largeur minimale ferait défiler le bureau`).toBeNull();
      expect(Number(min![1]), `« ${c.table} » défilerait au bureau (zone pleine ${ZONE_PLEINE} px)`).toBeLessThanOrEqual(ZONE_PLEINE);
      // Les lignes gardent leurs propres colonnes · une ligne sans colonnes s'empilerait en une cellule.
      for (const l of t!.querySelectorAll<HTMLElement>('.atr')) expect(l.style.gridTemplateColumns, `la ligne de « ${c.table} » perd ses colonnes`).not.toBe('');
    });
  }

  it('Derniers appels · un vrai nom long de modèle (Kling) passe à la ligne, il ne se rogne pas', () => {
    const t = couts.querySelector<HTMLElement>('.atable[data-table="appels"]')!;
    const cellule = [...t.querySelectorAll<HTMLElement>('.atr:not(.ath) > span')].find((s) => s.textContent === MODELE_LONG);
    expect(cellule, 'le nom de modèle n’est pas rendu en entier').toBeDefined();
    expect(cellule!.style.whiteSpace, `« ${MODELE_LONG} » rogné · 168 px de texte pour 146 px de colonne à 760`).toBe('normal');
    expect(cellule!.style.overflowWrap, 'un nom sans espace ne passe à la ligne qu’avec overflow-wrap').toBe('anywhere');
  });
});
