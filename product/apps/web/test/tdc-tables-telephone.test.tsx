// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * Tour de contrôle · les tables d'argent se LISENT au téléphone · elles
 * défilent de côté au lieu de rogner leurs cellules (mesure au banc, iPhone 13 ·
 * « Derniers appels » montrait « 0,… $ », « Marge par opération » 17 cellules
 * rognées, la console « Tous les espaces » 12). Chaque table porte une largeur
 * minimale MESURÉE (`LARGEUR_MIN_TABLE_TELEPHONE`, tableau dans `outils.ts`) ;
 * aucune ne dépasse sa zone au bureau (866 px pleine largeur, 406 px demi-tuile
 * à 1280) · le bureau ne défile pas de plus. On rend les vues et on lit le style.
 */

vi.mock('next/navigation', () => ({ usePathname: () => '/admin', useRouter: () => ({ push: () => {}, refresh: () => {} }), redirect: () => {} }));
vi.mock('../app/actions/reconciliation-depense', () => ({ reconcilierDepenseAction: async () => ({ statut: 'initial', message: '' }) }));
vi.mock('../app/actions/platform', () => ({ updatePlanConfigAction: async () => {} }));
vi.mock('../app/actions/beta', () => ({ grantTestPackAction: async () => {}, revokeTrialAction: async () => {} }));

import { LARGEUR_MIN_TABLE_TELEPHONE } from '@tiktrends/core';
import { Couts } from '../spatial/vues/admin/Couts';
import { TourDeControle } from '../spatial/vues/admin/TourDeControle';
import { Console } from '../spatial/vues/admin/Console';
import { avecSpatial } from './spatial/fournisseur';
import { BANDEAU, propsCouts, propsTourDeControle } from './spatial/props-admin';

const ZONE_BUREAU = { pleine: 866, demi: 406 } as const;

const doc = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
const rendre = (n: React.ReactElement) => doc(renderToStaticMarkup(avecSpatial(n)));

const couts = rendre(<Couts {...propsCouts()} parPoste={[{ poste: 'studio:image', montant: '0,080 $', appels: '1 appel', part: 50 }]} appels={[{ id: 'a', quand: '2 déc.', fournisseur: 'fal', modele: 'fal-ai/nano-banana/edit', poste: 'studio:image', jetons: 'n.c.', cout: '0,080 $' }]} />);
const tour = rendre(<TourDeControle {...propsTourDeControle()} />);
const consoleVue = rendre(<Console
  bandeau={BANDEAU} message={null}
  deploiement={{ etat: { libelle: 'ok', c: 'g' }, resume: 'r', cases: [] }}
  plateforme={{ kpis: [], repartition: [], tarifs: [], espaces: [{ id: 'w1', nom: 'GLX', formule: 'Core', membres: 2, credits: '300', actif: false, creeLe: '2 déc.' }] }}
  essais={{ espaces: [{ id: 'w1', nom: 'GLX' }], creditsDefaut: 300, joursDefaut: 14, lignes: [{ id: 'w1', nom: 'GLX', type: 'beta', formule: 'Core', credits: '300', essai: { texte: '5 j restants', c: 'g' }, coupable: true }] }}
  espace={{ nom: 'GLX', kpis: [], roles: [], membres: [], tickets: [] }}
/>);

const CAS = [
  { vue: couts, table: 'operations', cle: 'operationsCouts', zone: ZONE_BUREAU.pleine },
  { vue: couts, table: 'postes', cle: 'postesCouts', zone: ZONE_BUREAU.pleine },
  { vue: couts, table: 'appels', cle: 'appelsCouts', zone: ZONE_BUREAU.pleine },
  { vue: consoleVue, table: 'espaces', cle: 'espacesConsole', zone: ZONE_BUREAU.pleine },
  { vue: consoleVue, table: 'essais', cle: 'essaisConsole', zone: ZONE_BUREAU.pleine },
  { vue: tour, table: 'rentabilite-tour', cle: 'rentabiliteTour', zone: ZONE_BUREAU.demi },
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
      expect(Number(min![1]), `« ${c.table} » défilerait au bureau (zone ${c.zone} px)`).toBeLessThanOrEqual(c.zone);
      // Les lignes gardent leurs propres colonnes · une ligne sans colonnes s'empilerait en une cellule.
      for (const l of t!.querySelectorAll<HTMLElement>('.atr')) expect(l.style.gridTemplateColumns).not.toBe('');
    });
  }
});
