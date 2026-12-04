// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { BriefCanonique, ChangementPatch } from '@tiktrends/core';
import type { CyclePropositionsBrief } from '../lib/studios/propositions/use-propositions-brief';
import { stylesPublics, CATALOGUE_STYLES, RECETTES_STYLE_PACK } from '../lib/studios/styles';
import { AD_DIRECTIONS } from '../lib/studios/directions';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * L2 · l'étape Direction RENDUE · les cartes du catalogue de l'agence
 * (libellé et repère de mode), la carte « Laisser choisir », le style proposé
 * pour l'angle mis en avant, la sélection, l'écriture de `brief.styleRef` ·
 * et AUCUN texte de style dans le HTML. La liste vient du VRAI module serveur
 * (`stylesPublics`), passée en propriété comme le fait la page.
 */

const h = vi.hoisted(() => ({ creer: vi.fn(), appliquer: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/studio/projets/nouveau', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../app/actions/studios/propositions', () => ({ creerPropositionManuelle: h.creer, appliquerProposition: h.appliquer, inspecterProposition: vi.fn() }));

const { FournisseurSpatial } = await import('../spatial/coquille/contexte');
const { Direction } = await import('../spatial/vues/studios/assistant/Direction');
type CtxSpatial = import('../spatial/coquille/contexte').CtxSpatial;
type EnregistrementDirection = import('../spatial/vues/studios/assistant/Direction').EnregistrementDirection;
const CTX: CtxSpatial = {
  utilisateur: { nom: 'Kevin', initiales: 'KG', email: 'k@x.fr', role: 'Propriétaire' },
  credits: { solde: 100, dotation: 200, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
};

const LISTE = stylesPublics();
const brief: BriefCanonique = { objective: 'Créer', audience: '', hypothesisId: null, testedVariable: '', facts: [], invariants: [], variables: [], references: [], composition: '', styleIntent: 'Doux', texts: [], formats: ['4:5'], exclusions: [], angle: 'Depuis que j’utilise ces lunettes, je cours la nuit' };

let root: Root; let el: HTMLDivElement;
beforeEach(() => {
  vi.clearAllMocks();
  el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
  h.creer.mockResolvedValue({ ok: true, statut: 'proposee', proposition: { id: 'prop1' } });
  h.appliquer.mockResolvedValue({ ok: true });
});
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; });
const rendre = async (n: ReactNode) => { await act(async () => { root.render(<FournisseurSpatial value={CTX}>{n}</FournisseurSpatial>); }); await act(async () => { await Promise.resolve(); }); };
const clic = async (sel: string) => {
  const e = el.querySelector<HTMLElement>(sel);
  expect(e, sel).toBeTruthy();
  await act(async () => { e!.click(); }); await act(async () => { await Promise.resolve(); });
};

function cycle(changements: Array<{ c: ChangementPatch; explication: string }> = [], peutProposer = true): CyclePropositionsBrief {
  return {
    liste: { ok: true, projectId: 'p', versionCourante: { id: 'v', n: 1 }, propositions: [], jarvis: { disponible: false, motif: null, raison: 'indisponible', coutMaxUsd: 0, mentionCout: '' }, peutProposer, cibles: [] },
    version: { id: 'v', n: 1 }, occupe: null, retour: null, recharger: async () => {}, demanderJarvis: async () => {}, adopter: async () => {}, rejeter: async () => {},
    ecrireManuel: async (c, explication) => { changements.push({ c, explication }); },
  } as CyclePropositionsBrief;
}

const cartes = () => [...el.querySelectorAll<HTMLElement>('[data-zone="styles-catalogue"] [role="radio"]')];
const coche = () => cartes().filter((c) => c.getAttribute('aria-checked') === 'true').map((c) => c.dataset.style);

/** Tout le texte secret · fragments des 22 styles, indications des 14 directions, descriptions des 8 recettes. */
const SECRETS: Array<{ nom: string; texte: string }> = [
  ...CATALOGUE_STYLES.flatMap((s) => Object.entries(s.fragments).filter(([, t]) => typeof t === 'string').map(([k, t]) => ({ nom: `${s.id}.${k}`, texte: t as string }))),
  ...AD_DIRECTIONS.map((d) => ({ nom: `${d.key}.hint`, texte: d.hint })),
  ...RECETTES_STYLE_PACK.flatMap((r) => [r.material, r.lighting, r.composition].map((t, i) => ({ nom: `${r.id}.${i}`, texte: t }))),
];
/** Le HTML ne contient aucun texte secret · entier, ou une fenêtre de 24 caractères d'un texte plus long. */
function fuites(html: string): string[] {
  const out: string[] = [];
  for (const { nom, texte } of SECRETS) {
    if (html.includes(texte)) { out.push(nom); continue; }
    for (let i = 0; i + 24 <= texte.length; i++) if (html.includes(texte.slice(i, i + 24))) { out.push(`${nom} (fenêtre)`); break; }
  }
  return out;
}

describe('L2 · étape Direction · les cartes du catalogue', () => {
  it('une carte par style (libellé, repère de mode) et « Laisser choisir », cochée par défaut · aucun texte de style dans le HTML', async () => {
    await rendre(<Direction brief={brief} cycle={cycle()} onApplied={() => {}} styles={{ liste: LISTE, automatique: false }} />);
    expect(SECRETS.length, 'aucun texte secret à chercher').toBeGreaterThan(80);
    expect(cartes()).toHaveLength(LISTE.length + 1);
    expect(cartes()[0]!.dataset.style).toBe('laisser-choisir');
    expect(coche()).toEqual(['laisser-choisir']);
    for (const s of LISTE) expect(el.querySelector(`[data-style="${s.id}"]`)?.textContent, s.id).toContain(s.libelle);
    expect(el.querySelector('[data-style="clay_playful"]')!.textContent).toContain('Texte en calques seulement');
    expect(el.querySelector('[data-style="cinematic"]')!.textContent).toContain('Texte en calques ou pub entière');
    expect(fuites(el.innerHTML), 'texte de style dans le HTML de l’étape').toEqual([]);
  });

  it('le style proposé pour l’angle est en tête, mis en avant « Proposé pour cet angle », une seule fois', async () => {
    await rendre(<Direction brief={brief} cycle={cycle()} onApplied={() => {}} styles={{ liste: LISTE, automatique: false }} />);
    const premier = cartes()[1]!;
    expect(premier.dataset.style).toBe('temoignage');
    expect(premier.querySelector('[data-mention="propose"]')?.textContent).toBe('Proposé pour cet angle');
    expect(el.querySelectorAll('[data-mention="propose"]')).toHaveLength(1);
    expect(el.textContent!.split('Proposé pour cet angle')).toHaveLength(2);
    // Un autre angle propose un autre style.
    await rendre(<Direction brief={{ ...brief, angle: '-20 % sur la paire de rentrée' }} cycle={cycle()} onApplied={() => {}} styles={{ liste: LISTE, automatique: false }} />);
    expect(cartes()[1]!.dataset.style).toBe('promo');
  });

  it('« Laisser choisir » dit l’interrupteur · coupé, rien n’est imposé ; allumé, le style proposé sera retenu', async () => {
    await rendre(<Direction brief={brief} cycle={cycle()} onApplied={() => {}} styles={{ liste: LISTE, automatique: false }} />);
    const coupe = el.querySelector('[data-style="laisser-choisir"]')!.textContent!;
    expect(coupe).toContain('aucun n’est imposé');
    expect(coupe).not.toContain('Témoignage');
    await rendre(<Direction brief={brief} cycle={cycle()} onApplied={() => {}} styles={{ liste: LISTE, automatique: true }} />);
    expect(el.querySelector('[data-style="laisser-choisir"]')!.textContent).toContain('Jarvis retiendra « Témoignage »');
  });

  it('un style déjà choisi est coché à l’ouverture · sans liste (vidéo, texte), la section n’est pas montrée', async () => {
    await rendre(<Direction brief={{ ...brief, styleRef: { id: 'bold', version: '1.0.0' } }} cycle={cycle()} onApplied={() => {}} styles={{ liste: LISTE, automatique: false }} />);
    expect(coche()).toEqual(['bold']);
    await rendre(<Direction brief={brief} cycle={cycle()} onApplied={() => {}} />);
    expect(el.querySelector('[data-zone="styles-catalogue"]')).toBeNull();
  });
});

describe('L2 · étape Direction · le choix s’écrit dans brief.styleRef', () => {
  it('cliquer une carte la coche, seule · « Valider la direction » écrit id et version, jamais le texte · aucun bouton « Proposer ce style »', async () => {
    const ref = createRef<EnregistrementDirection>();
    await rendre(<Direction brief={brief} cycle={cycle()} onApplied={() => {}} enregistrementRef={ref} projectId="p" baseVersionId="v" styles={{ liste: LISTE, automatique: false }} />);
    expect(el.querySelector('[data-bouton="ecrire-style-catalogue"]'), 'bouton mort « Proposer ce style » encore rendu').toBeNull();
    await clic('[data-style="nature"]');
    expect(coche()).toEqual(['nature']);
    await act(async () => { expect(await ref.current!.enregistrer()).toBe(true); });
    const changes = h.creer.mock.calls[0]![0].changes;
    expect(changes).toEqual([{ op: 'add', path: '/brief/styleRef', newValue: { id: 'nature', version: LISTE.find((s) => s.id === 'nature')!.version }, reason: 'Style du catalogue choisi · Nature organique' }]);
    expect(fuites(JSON.stringify(changes))).toEqual([]);
  });

  it('un style changé de version depuis le choix · carte cochée et signalée, rien n’est réécrit sans clic ; le clic reprend la version actuelle', async () => {
    const ref = createRef<EnregistrementDirection>();
    const ancien = { ...brief, styleRef: { id: 'bold', version: '0.1.0' } };
    await rendre(<Direction brief={ancien} cycle={cycle()} onApplied={() => {}} enregistrementRef={ref} projectId="p" baseVersionId="v" styles={{ liste: LISTE, automatique: false }} />);
    expect(coche()).toEqual(['bold']);
    expect(el.querySelector('[data-style="bold"] [data-mention="style-change"]')?.textContent).toContain('Ce style a changé depuis ton choix');
    expect(el.querySelectorAll('[data-mention="style-change"]')).toHaveLength(1);
    // Ouverte puis quittée sans geste · l'étape n'est pas « modifiée », rien n'est écrit.
    expect(ref.current!.peutFermer(), 'l’étape se croit modifiée dès l’ouverture').toBe(true);
    await act(async () => { expect(await ref.current!.enregistrer()).toBe(true); });
    expect(h.creer, 'la nouvelle version a été écrite sans clic').not.toHaveBeenCalled();
    // Le clic sur la carte reprend la version actuelle, et seulement lui.
    await clic('[data-style="bold"]');
    expect(el.querySelector('[data-mention="style-change"]')).toBeNull();
    expect(ref.current!.peutFermer()).toBe(false);
    await act(async () => { expect(await ref.current!.enregistrer()).toBe(true); });
    expect(h.creer.mock.calls[0]![0].changes).toEqual([{ op: 'replace', path: '/brief/styleRef', newValue: { id: 'bold', version: '1.0.0' }, reason: 'Style du catalogue choisi · Aplat pop' }]);
  });

  it('un style retiré du catalogue · aucune carte cochée, c’est dit, rien n’est réécrit sans geste', async () => {
    const ref = createRef<EnregistrementDirection>();
    await rendre(<Direction brief={{ ...brief, styleRef: { id: 'maison', version: '1.0.0' } }} cycle={cycle()} onApplied={() => {}} enregistrementRef={ref} projectId="p" baseVersionId="v" styles={{ liste: LISTE, automatique: false }} />);
    expect(coche()).toEqual([]);
    expect(el.querySelector('[data-mention="style-retire"]')?.textContent).toContain('n’est plus au catalogue');
    expect(ref.current!.peutFermer()).toBe(true);
  });

  it('« Valider la direction » porte le style choisi · revenir à « Laisser choisir » le retire', async () => {
    const ref = createRef<EnregistrementDirection>();
    await rendre(<Direction brief={brief} cycle={cycle()} onApplied={() => {}} enregistrementRef={ref} projectId="p" baseVersionId="v" styles={{ liste: LISTE, automatique: false }} />);
    expect(ref.current!.peutFermer()).toBe(true);
    await clic('[data-style="clay_playful"]');
    expect(ref.current!.peutFermer(), 'un style choisi non validé doit retenir la navigation').toBe(false);
    await act(async () => { expect(await ref.current!.enregistrer()).toBe(true); });
    expect(h.creer).toHaveBeenCalledTimes(1);
    expect(h.creer.mock.calls[0]![0].changes).toEqual([{ op: 'add', path: '/brief/styleRef', newValue: { id: 'clay_playful', version: '1.0.0' }, reason: 'Style du catalogue choisi · Décor modelé ludique' }]);

    vi.clearAllMocks(); h.creer.mockResolvedValue({ ok: true, statut: 'proposee', proposition: { id: 'prop2' } }); h.appliquer.mockResolvedValue({ ok: true });
    await act(async () => root.unmount()); root = createRoot(el);
    const ref2 = createRef<EnregistrementDirection>();
    await rendre(<Direction brief={{ ...brief, styleRef: { id: 'clay_playful', version: '1.0.0' } }} cycle={cycle()} onApplied={() => {}} enregistrementRef={ref2} projectId="p" baseVersionId="v2" styles={{ liste: LISTE, automatique: false }} />);
    await clic('[data-style="laisser-choisir"]');
    await act(async () => { expect(await ref2.current!.enregistrer()).toBe(true); });
    expect(h.creer.mock.calls[0]![0].changes).toEqual([{ op: 'remove', path: '/brief/styleRef', newValue: null, reason: 'Style du catalogue retiré · laisser choisir' }]);
  });

  it('sans droit de proposer · le choix n’est pas écrit, la saisie reste affichée', async () => {
    const ref = createRef<EnregistrementDirection>();
    await rendre(<Direction brief={brief} cycle={cycle([], false)} onApplied={() => {}} enregistrementRef={ref} projectId="p" baseVersionId="v" styles={{ liste: LISTE, automatique: false }} />);
    await clic('[data-style="bold"]');
    await act(async () => { expect(await ref.current!.enregistrer()).toBe(false); });
    expect(h.creer).not.toHaveBeenCalled();
    expect(coche()).toEqual(['bold']);
  });
});
