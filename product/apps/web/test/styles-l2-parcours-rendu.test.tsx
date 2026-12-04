// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

/**
 * L2 · la page du projet (`ParcoursImage`) RENDUE quand le style CHOISI ne
 * peut plus partir · retiré du catalogue, changé de version, ou recette en
 * pub entière. La préparation payante est fermée AVANT le clic, la raison est
 * dite, et la sortie gratuite (« Reprendre la version actuelle », « Laisser
 * choisir ») écrit le brief par une proposition manuelle appliquée · aucun
 * appel de compilation.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const m = vi.hoisted(() => ({ lire: vi.fn(), compiler: vi.fn(), retenir: vi.fn(), devis: vi.fn(), lancer: vi.fn(), controler: vi.fn(), annuler: vi.fn(), trancher: vi.fn(), refresh: vi.fn(), accepter: vi.fn(), rejeter: vi.fn(), creer: vi.fn(), appliquer: vi.fn() }));
vi.mock('../app/actions/studios/image', () => ({
  lireParcoursImage: m.lire, compilerConsigneImage: m.compiler, retenirConsigneImage: m.retenir, demanderDevisImage: m.devis,
  approuverEtLancerImage: m.lancer, controlerMediaImage: m.controler,
}));
vi.mock('../app/actions/studios/execution', () => ({ annulerJob: m.annuler, accepterMedia: m.accepter, rejeterMedia: m.rejeter }));
vi.mock('../app/actions/studios/produit', () => ({ trancherComposants: m.trancher }));
vi.mock('../app/actions/studios/propositions', () => ({ creerPropositionManuelle: m.creer, appliquerProposition: m.appliquer }));
vi.mock('next/navigation', () => ({ usePathname: () => '/studio/projets/p1/produit', useRouter: () => ({ refresh: m.refresh, push: () => {} }) }));

import { disponibiliteImage, etatStyleDuBrief, type BriefCanonique } from '@tiktrends/core';
import type { VueParcoursImage } from '../lib/studios/image/parcours';
import { stylesPublics } from '../lib/studios/styles';
import { ParcoursImage } from '../spatial/vues/projet/ParcoursImage';
import { avecSpatial, CTX_TEST } from './spatial/fournisseur';

const TOUT = { peutGenerer: true, peutProposer: true, briefPresent: true, preparationOk: true, releasePubliee: true, fournisseurTexte: true, plafondAtteint: false, fournisseurImage: true };
const LISTE = stylesPublics();
/** L'état que le SERVEUR met dans la vue · la vraie règle sur la vraie liste publique. */
const etat = (styleRef?: { id: string; version: string }) => etatStyleDuBrief(styleRef ? ({ styleRef } as Pick<BriefCanonique, 'styleRef'>) : null, LISTE);
function vue(o: Partial<VueParcoursImage> = {}): VueParcoursImage {
  return {
    projet: { id: 'p1' }, version: { id: 'v3', n: 3 },
    modes: [{ mode: 'faithful_composite', libelle: 'Produit fidèle', pret: false }, { mode: 'generative_scene', libelle: 'Mise en scène générée', pret: true }],
    format: { largeur: 1080, hauteur: 1350, libelle: 'Portrait · 4:5', depuisBrief: false },
    disponibilite: disponibiliteImage(TOUT), coutCompilationUsd: 0.14, prix: { credits: 40, usdMicros: 80_000 },
    enAttente: null, retenue: null, devis: null, jobs: [], composantsObligatoires: ['lunettes'], peutRelire: true,
    controleVision: { disponible: true, borneParImageUsdMicros: 147_024 },
    pubEntiere: { prix: { credits: 50, usdMicros: 49_000 }, motif: 'prix catalogue', libelleMoteur: 'GPT Image 2', borneControleParImageUsdMicros: 1, copie: { headline: 'Titre', subhead: null, benefits: [], cta: 'Go' }, raisonSansCopie: null, ecartes: [], formatServi: null },
    ...o,
  };
}

const montes: Array<{ racine: Root; d: HTMLDivElement }> = [];
afterEach(() => { for (const x of montes.splice(0)) { act(() => x.racine.unmount()); x.d.remove(); } vi.clearAllMocks(); });
function rendre(v: VueParcoursImage) {
  const d = document.createElement('div');
  document.body.appendChild(d);
  const racine = createRoot(d);
  act(() => { racine.render(avecSpatial(<ParcoursImage projectId="p1" versionId="v3" initial={v} />, CTX_TEST)); });
  montes.push({ racine, d });
  return d;
}
const txt = (d: ParentNode, sel: string) => (d.querySelector(sel)?.textContent ?? '').replace(/\s+/g, ' ').trim();
const ferme = (b: HTMLButtonElement | null) => !!b && (b.disabled || b.getAttribute('aria-disabled') === 'true');

describe('L2 · page du projet · un style choisi qui a changé de version', () => {
  it('la préparation est fermée avec la raison, et les deux sorties gratuites sont offertes', () => {
    const d = rendre(vue({ style: etat({ id: 'bold', version: '0.1.0' }) }));
    expect(txt(d, '[data-champ="motif-style"]')).toContain('« Aplat pop » a changé depuis ton choix (version 0.1.0 → 1.0.0)');
    expect(txt(d, '[data-champ="motif-style"]')).toContain('« Reprendre la version actuelle » ou « Laisser choisir »');
    expect([...d.querySelectorAll<HTMLElement>('[data-sortie-style]')].map((b) => `${b.dataset.sortieStyle}:${b.textContent}`)).toEqual(['reprendre:Reprendre la version actuelle', 'laisser:Laisser choisir']);
    expect(ferme(d.querySelector('[data-bouton="compiler"]')), 'la préparation payante reste ouverte').toBe(true);
    expect(txt(d, '[data-zone="parcours-image"]')).toContain('Gratuit · aucun appel IA');
  });

  it('« Reprendre la version actuelle » écrit le brief par une proposition manuelle appliquée · aucune compilation, la page se relit', async () => {
    m.creer.mockResolvedValue({ ok: true, statut: 'proposee', projectId: 'p1', proposition: { id: 'prop1' }, runId: null });
    m.appliquer.mockResolvedValue({ ok: true });
    m.lire.mockResolvedValue({ ok: true, vue: vue({ version: { id: 'v4', n: 4 }, style: etat({ id: 'bold', version: '1.0.0' }) }) });
    const d = rendre(vue({ style: etat({ id: 'bold', version: '0.1.0' }) }));
    await act(async () => { d.querySelector<HTMLButtonElement>('[data-sortie-style="reprendre"]')!.click(); });
    expect(m.creer).toHaveBeenCalledWith({
      projectId: 'p1', baseVersionId: 'v3', cible: 'brief', allowedPaths: ['/brief'], explication: 'Reprendre la version actuelle · style du projet, sans appel IA',
      changes: [{ op: 'replace', path: '/brief/styleRef', newValue: { id: 'bold', version: '1.0.0' }, reason: 'Style du catalogue choisi · Aplat pop' }],
    });
    expect(m.appliquer).toHaveBeenCalledWith({ projectId: 'p1', baseVersionId: 'v3', proposalId: 'prop1' });
    expect(m.compiler).not.toHaveBeenCalled();
    expect(m.lire).toHaveBeenCalled();
    expect(d.querySelector('[data-zone="style-bloque"]'), 'le blocage reste affiché après la sortie').toBeNull();
    expect(txt(d, '[data-retour="ok"]')).toContain('Style repris à sa version actuelle');
  });
});

describe('L2 · page du projet · style retiré, ou recette en pub entière', () => {
  it('retiré du catalogue · seule « Laisser choisir », qui retire la référence', async () => {
    m.creer.mockResolvedValue({ ok: true, statut: 'proposee', projectId: 'p1', proposition: { id: 'prop2' }, runId: null });
    m.appliquer.mockResolvedValue({ ok: true });
    m.lire.mockResolvedValue({ ok: true, vue: vue({ style: etat() }) });
    const d = rendre(vue({ style: etat({ id: 'maison', version: '1.0.0' }) }));
    expect([...d.querySelectorAll<HTMLElement>('[data-sortie-style]')].map((b) => b.dataset.sortieStyle)).toEqual(['laisser']);
    await act(async () => { d.querySelector<HTMLButtonElement>('[data-sortie-style="laisser"]')!.click(); });
    expect(m.creer.mock.calls[0]![0].changes).toEqual([{ op: 'remove', path: '/brief/styleRef', newValue: null, reason: 'Style du catalogue retiré · laisser choisir' }]);
    expect(m.compiler).not.toHaveBeenCalled();
  });

  it('une recette choisie · rien en calques ; en pub entière, préparation fermée et « Laisser choisir » offert', () => {
    const d = rendre(vue({ style: etat({ id: 'clay_playful', version: '1.0.0' }) }));
    expect(d.querySelector('[data-zone="style-bloque"]')).toBeNull();
    expect(ferme(d.querySelector('[data-bouton="compiler"]'))).toBe(false);
    act(() => { d.querySelector<HTMLButtonElement>('[data-typographie="entiere"]')!.click(); });
    expect(txt(d, '[data-champ="motif-style"]')).toContain('« Décor modelé ludique » ne part pas en pub entière');
    expect([...d.querySelectorAll<HTMLElement>('[data-sortie-style]')].map((b) => b.dataset.sortieStyle)).toEqual(['laisser']);
    expect(ferme(d.querySelector('[data-bouton="compiler"]'))).toBe(true);
  });

  it('sans style choisi, ou style valide en calques · aucun blocage', () => {
    for (const s of [etat(), etat({ id: 'bold', version: '1.0.0' }), undefined]) {
      const d = rendre(vue(s ? { style: s } : {}));
      expect(d.querySelector('[data-zone="style-bloque"]')).toBeNull();
    }
  });

  it('sans droit de modifier le brief · les sorties sont fermées et c’est dit', () => {
    const d = rendre(vue({ style: etat({ id: 'bold', version: '0.1.0' }), peutRelire: false }));
    expect(ferme(d.querySelector('[data-sortie-style="reprendre"]'))).toBe(true);
    expect(txt(d, '[data-zone="style-bloque"]')).toContain('Tes droits ne permettent pas de modifier le brief');
  });
});
