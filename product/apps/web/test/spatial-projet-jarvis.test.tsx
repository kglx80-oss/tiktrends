// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CIBLE_TACTILE_MIN, COUCHES_BASSES, MENTION_COUT_MESSAGE_CONCEPT, actionsConceptResolues } from '@tiktrends/core';

/**
 * Spatial · fiche projet · le panneau Jarvis du projet, MONTÉ · les gardes du
 * concept V5 (`ActionsConcept`, `ConceptHote`, retirés avec la fiche V5),
 * portées sur `PanneauJarvis`. Les actions viennent de la MÊME règle du noyau
 * que la page (`actionsConceptResolues`).
 *
 *  A · ads · directions et accroches actives, scénario absent ; vidéo · le
 *      scénario est montré ; « Préparer la création » n'est actif que pour
 *      une image et mène au produit, sans appel ni coût.
 *  B · sans brief, les propositions sont grisées et la raison parle du brief.
 *  C · seul un bouton TYPÉ dépense · « directions » = UN `proposerPatch` borné
 *      à `/brief/styleIntent`, sur la version courante ; le TEXTE LIBRE du fil
 *      ne passe que par `/api/jarvis/chat`, jamais par `proposerPatch`.
 *  D · une réponse perdue ne promet ni absence de création ni absence de débit.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

const nav = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/studio/projets/p1', useRouter: () => nav }));
const a = vi.hoisted(() => ({
  proposerPatch: vi.fn(async (_e: { cible: string; allowedPaths: string[]; demande: string; baseVersionId: string }) => ({ ok: true, statut: 'proposee', projectId: 'p1', proposition: {}, runId: null })),
  chatThreadAction: vi.fn(async () => ({ thread: undefined })),
}));
vi.mock('../app/actions/studios/propositions', () => ({ proposerPatch: a.proposerPatch }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: a.chatThreadAction }));

const { PanneauJarvis } = await import('../spatial/vues/projet/PanneauJarvis');
const { avecSpatial } = await import('./spatial/fournisseur');
type PropsJarvisProjet = import('../spatial/vues/projet/types').PropsJarvisProjet;

function props(o: { kind?: string; briefPret?: boolean; generationImageActive?: boolean } = {}): PropsJarvisProjet {
  const actions = actionsConceptResolues({
    kind: o.kind ?? 'ads', peutProposer: true, briefPret: o.briefPret ?? true, jarvisDisponible: true, jarvisRaison: '',
    generationImageActive: o.generationImageActive ?? false, ancienneVersion: false,
  });
  return {
    projectId: 'p1', marque: 'Neva', sousTitre: 'Dans ce projet', message: 'Bonjour.', fil: { conversationId: 'c1', tours: [] }, erreurFil: null, suggestion: null,
    actions: actions.map((x) => ({ cle: x.def.key, libelle: x.def.label, etat: x.etat, raison: x.raison, effet: x.def.effet, genre: x.def.genre, cible: x.def.cibleBrief ?? null })),
    mentionCout: 'Appel texte payant · 0,13 $ au plus, imputé au plafond de dépense.', mentionConversation: MENTION_COUT_MESSAGE_CONCEPT,
    versionCourante: { id: 'v3', n: 3 }, preparerHref: '/studio/projets/p1/produit', conversationOuverte: true,
  };
}

let root: Root;
let hote: HTMLDivElement;
beforeEach(() => { a.proposerPatch.mockClear(); nav.push.mockClear(); hote = document.createElement('div'); document.body.appendChild(hote); root = createRoot(hote); });
afterEach(() => { act(() => root.unmount()); hote.remove(); vi.unstubAllGlobals(); });
const monter = async (p: PropsJarvisProjet) => { await act(async () => { root.render(avecSpatial(<PanneauJarvis {...p} ouvrirBrief={() => {}} />)); }); };
const puce = (t: string) => [...hote.querySelectorAll<HTMLButtonElement>('button.chip')].find((b) => b.textContent === t);
/** Une puce fermée reste focalisable · `aria-disabled`, jamais `disabled` (sa raison est écrite dessous). */
const fermee = (b: HTMLButtonElement | undefined) => [b!.disabled, b!.getAttribute('aria-disabled') === 'true'];
const bouton = (t: string) => [...hote.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.endsWith(t));
const cliquer = async (b: HTMLElement | undefined) => { expect(b, 'bouton introuvable').toBeTruthy(); await act(async () => { b!.click(); }); };

describe('A · visibilité et activité des actions typées', () => {
  it('ads · directions et accroches ACTIVES, scénario absent, préparer inactif avec sa raison', async () => {
    await monter(props());
    expect(fermee(puce('Proposer des directions visuelles'))).toEqual([false, false]);
    expect(fermee(puce('Proposer 3 accroches'))).toEqual([false, false]);
    expect(puce('Écrire le scénario')).toBeUndefined();
    expect(fermee(puce('Préparer la création'))).toEqual([false, true]);
    expect(hote.innerHTML).not.toContain('—');
  });
  it('vidéo · le scénario est montré et actif', async () => {
    await monter(props({ kind: 'video' }));
    expect(fermee(puce('Écrire le scénario'))).toEqual([false, false]);
  });
  it('image et génération active · « Préparer la création » mène au produit, sans appel ni coût', async () => {
    await monter(props({ kind: 'image', generationImageActive: true }));
    await cliquer(puce('Préparer la création'));
    expect(nav.push).toHaveBeenCalledWith('/studio/projets/p1/produit');
    expect(hote.querySelector('[data-confirmation]')).toBeNull();
    expect(a.proposerPatch).not.toHaveBeenCalled();
  });
});

describe('B · gating honnête', () => {
  it('sans brief · directions et accroches grisées, la raison parle du brief', async () => {
    await monter(props({ briefPret: false }));
    expect(fermee(puce('Proposer des directions visuelles'))).toEqual([false, true]);
    expect(fermee(puce('Proposer 3 accroches'))).toEqual([false, true]);
    expect(hote.textContent).toMatch(/brief/i);
  });
});

describe('C · seul un bouton TYPÉ dépense, jamais le texte libre', () => {
  it('« directions » · le prix avant, puis UN proposerPatch borné à /brief/styleIntent sur la version courante', async () => {
    await monter(props());
    await cliquer(puce('Proposer des directions visuelles'));
    expect(hote.querySelector('[data-confirmation] [data-cout]')?.textContent).toMatch(/payant/i);
    expect(a.proposerPatch).not.toHaveBeenCalled();
    await cliquer(bouton('Lancer la demande'));
    expect(a.proposerPatch).toHaveBeenCalledTimes(1);
    const e = a.proposerPatch.mock.calls[0]![0];
    expect(e.cible).toBe('brief');
    expect(e.allowedPaths).toEqual(['/brief/styleIntent']);
    expect(e.baseVersionId).toBe('v3');
    expect(e.demande).toMatch(/intention de style/i);
  });

  it('le TEXTE LIBRE du fil n’appelle jamais proposerPatch · seulement /api/jarvis/chat ; le coût du message est dit, jamais « gratuit »', async () => {
    const fetchSpy = vi.fn(async (_url?: string) => ({ ok: false, body: null, json: async () => ({ error: 'x' }) } as unknown as Response));
    vi.stubGlobal('fetch', fetchSpy);
    await monter(props());
    await cliquer(puce('Écrire à Jarvis'));
    expect(hote.querySelector('[data-cout-message]')?.textContent).toContain('plafond IA');
    expect(hote.querySelector('[data-cout-message]')?.textContent).not.toContain('gratuit');
    const ta = hote.querySelector('[data-fil="projet"] textarea') as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!;
    act(() => { setter.call(ta, 'Je veux quelque chose de punchy'); ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await cliquer(bouton('Envoyer'));
    expect(fetchSpy).toHaveBeenCalled();
    expect(fetchSpy.mock.calls[0]![0]).toBe('/api/jarvis/chat');
    expect(a.proposerPatch, 'le texte libre ne doit JAMAIS proposer ni dépenser').not.toHaveBeenCalled();
  });
});

describe('D · réponse perdue', () => {
  it('une réponse perdue ne promet ni absence de création ni absence de débit', async () => {
    a.proposerPatch.mockRejectedValueOnce(new Error('network'));
    await monter(props());
    await cliquer(puce('Proposer des directions visuelles'));
    await cliquer(bouton('Lancer la demande'));
    expect(hote.querySelector('[role="alert"]')?.textContent).toContain('La réponse a été interrompue · le résultat de la demande est inconnu. Recharge la page avant toute nouvelle demande.');
    expect(hote.querySelector('[role="alert"]')?.textContent?.toLowerCase()).not.toMatch(/aucun débit|rien n’a été créé/);
    expect(a.proposerPatch).toHaveBeenCalledTimes(1);
  });
});

/**
 * E · la question tient sa hauteur · la feuille donne à `.me` (l'avatar de
 * l'en-tête) `height:38px`, un cadre et un fond · la même classe posait la
 * question du fil (`.msg.me`) dans une boîte de 38 px. Mesuré au banc (main
 * f670c259, Playwright, question de 4 à 6 lignes) · bulle de 145 px dans une
 * boîte de 38 à 390 px, la réponse recouverte sur 98 px (118 à 360, 40 à 667
 * et au bureau). La correction est celle de la bulle `.jm.me`
 * (`STYLE_QUESTION_JARVIS`).
 */
describe('E · la question du fil ne recouvre plus la réponse', () => {
  const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
  const LONGUE = 'Propose-moi trois accroches pour la nouvelle routine du soir, avec un ton plus doux que la dernière fois, et garde la promesse en avant.';
  const ouvrirFil = async () => {
    await monter({ ...props(), fil: { conversationId: 'c1', tours: [{ id: 't1', role: 'user', texte: LONGUE }, { id: 't2', role: 'assistant', texte: 'Voici trois accroches.' }, { id: 't3', role: 'user', texte: 'Plus court ?' }] } });
    await cliquer(puce('Écrire à Jarvis'));
  };

  it('la feuille donne 38 px de haut, un cadre et un fond à `.me` (la cause)', () => {
    expect(/(?:^|\})\.me\{width:38px;height:38px;[^}]*background:[^;}]+;border:1px solid/m.test(CSS), 'la règle `.me` (avatar) a changé · relire `STYLE_QUESTION_JARVIS`').toBe(true);
  });

  it('chaque question du fil neutralise la hauteur, le cadre et le fond de l’avatar · la réponse n’est plus recouverte', async () => {
    await ouvrirFil();
    const questions = [...hote.querySelectorAll<HTMLElement>('[data-fil="projet"] .msg.me')];
    expect(questions.map((q) => q.textContent), 'les questions du fil ne sont pas rendues').toEqual([LONGUE, 'Plus court ?']);
    for (const q of questions) {
      expect(q.style.height, 'la question garde la hauteur de l’avatar (38 px) · sa bulle déborde et recouvre la réponse').toBe('auto');
      expect([q.style.borderWidth || q.style.border, q.style.background], 'la question garde le cadre et le fond de l’avatar autour de sa bulle').toEqual(['0px', 'none']);
    }
    const reponse = hote.querySelector<HTMLElement>('[data-fil="projet"] .msg:not(.me)')!;
    expect(reponse.getAttribute('style'), 'la réponse de Jarvis reçoit le style de la question').toBeNull();
  });
});

/**
 * F · au téléphone, le rail ne recouvre plus « Envoyer » · le rail est fixé en
 * bas de l'écran, le fil défile avec la page. Mesuré au banc (main 52aab636,
 * Playwright, conversation liée au projet, champ amené juste au-dessus du rail
 * puis touché) · le navigateur ne fait pas défiler un champ déjà visible, et
 * « Envoyer » restait SOUS le rail · 44 px recouverts sur 44 à 390 × 844,
 * 360 × 740 et 667 × 375, le centre du bouton touchait le rail.
 *
 * RÉSULTAT lu sur le panneau monté · la mise au point du champ amène son bas à
 * `scroll-margin-bottom` du bas de l'écran (le défilement « au plus près ») ;
 * « Envoyer » suit le champ (écart de la grille du fil, 44 px de cible au
 * téléphone) · son bas doit tomber au-dessus du haut du rail.
 */
describe('F · au téléphone, « Envoyer » du fil reste au-dessus du rail', () => {
  const ECRAN = 844;
  let telephone = false;
  const matchMedia = window.matchMedia;
  beforeEach(() => {
    telephone = false;
    window.matchMedia = ((q: string) => ({ matches: telephone && q.includes('760') && !q.includes('aspect-ratio'), // téléphone en PORTRAIT · ce qui est gardé ici (plancher des panneaux compris) ne vaut plus qu'en portrait · le paysage a sa garde, `spatial-hauteur-courte`
    media: q, addEventListener: () => {}, removeEventListener: () => {}, onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  });
  afterEach(() => { window.matchMedia = matchMedia; });

  const ouvrir = async () => {
    await monter({ ...props(), fil: { conversationId: 'c1', tours: [{ id: 't1', role: 'user', texte: 'Trois angles ?' }, { id: 't2', role: 'assistant', texte: 'Voici trois angles.' }] } });
    await cliquer(puce('Écrire à Jarvis'));
    const fil = hote.querySelector<HTMLElement>('[data-fil="projet"]')!;
    const champ = fil.querySelector<HTMLTextAreaElement>('textarea')!;
    return { fil, champ };
  };

  it('la mise au point du champ amène « Envoyer » au-dessus du rail (géométrie résolue sur le rendu)', async () => {
    telephone = true;
    const { fil, champ } = await ouvrir();
    const rangee = champ.nextElementSibling;
    expect(rangee?.querySelector('[data-geste="envoyer"]'), '« Envoyer » ne suit plus le champ · relire la marge (ce qui suit le champ)').toBeTruthy();
    const marge = /^calc\((\d+)px \+ env\(safe-area-inset-bottom, 0px\)\)$/.exec(champ.style.scrollMarginBottom);
    expect(marge, `le champ n’a pas de marge de défilement au téléphone (« ${champ.style.scrollMarginBottom} ») · touché juste au-dessus du rail, il ne défile pas et « Envoyer » reste dessous`).not.toBeNull();
    const ecart = parseFloat(fil.style.gap);
    const basChamp = ECRAN - Number(marge![1]);
    const basEnvoyer = basChamp + ecart + CIBLE_TACTILE_MIN;
    const hautRail = ECRAN - COUCHES_BASSES.railBas - COUCHES_BASSES.railHauteur;
    expect(basEnvoyer, `« Envoyer » finit à ${basEnvoyer} px, le rail commence à ${hautRail} · le rail le recouvre de ${Math.max(0, basEnvoyer - hautRail)} px, ou le touche sans l’écart de ${COUCHES_BASSES.ecart} px`).toBeLessThanOrEqual(hautRail - COUCHES_BASSES.ecart);
  });

  it('au bureau, le champ ne change pas (aucun style)', async () => {
    const { champ } = await ouvrir();
    expect(champ.getAttribute('style'), 'le champ du bureau reçoit la marge du téléphone').toBeNull();
  });
});
