// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { contenuVideo } from '../../../packages/core/test/studios-fixtures';
import { BRIEF_BASE, CADRE_PLATEAU, COTE_BRIEF_BASE, COULOIR_MIN, ECART_COULOIRS, ECART_PLATEAU, MARGE_DEFILEMENT, NOEUD_MIN_PILE, deriverCanvas, PANNEAU_JARVIS, TEXTE_JOURNAL_MIN, largeurFrise, type CouloirSpatial, type NoeudSpatial } from '@tiktrends/core';

/**
 * Fiche projet · la mise en page en bureau ET au téléphone · gardes au RENDU
 * (recette du propriétaire, points 7, 9, 11 · relevé dans `mise-en-page.ts`).
 *
 *  · Canvas · le panneau Jarvis passe sous le plateau quand cela rend la
 *    frise possible (1440, 1920) · à côté sinon (1280, comme la maquette) ;
 *    les couloirs se partagent la largeur en FRISE, ou s'empilent en PILE
 *    quand le plateau mesuré est trop étroit · aucun couloir hors cadre. La
 *    mesure suit l'élément VIVANT · le plateau n'existe que sur l'onglet
 *    Canvas (arrivée par Activité, aller-retour par Brief).
 *  · Brief · le brief prend la colonne large, références et fiche marque
 *    l'étroite · plus la grille à trois tiers (brief dans 344 px à 1440).
 *  · Activité · la phrase d'une ligne garde sa largeur, le lien passe dessous
 *    (« Dupliqué en « … » » dans 90 px à 390, avant).
 *
 * jsdom ne calcule pas la mise en page · on lit ce qui la DÉCIDE dans le HTML
 * rendu (styles en ligne), et les largeurs sont celles d'une mise en page
 * simulée (`ecran`) · `clientWidth` (lu au montage) et un `ResizeObserver`
 * qui ne répond qu'à l'image suivante (`image()`), 0 pour un élément détaché,
 * comme le navigateur.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({ usePathname: () => '/studio/projets/p1', useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
const m = vi.hoisted(() => ({
  proposerPatch: vi.fn(), proposerBrief: vi.fn(), creerPropositionManuelle: vi.fn(), appliquerProposition: vi.fn(), rejeterProposition: vi.fn(),
  listerPropositions: vi.fn(), inspecterProposition: vi.fn(), chatThreadAction: vi.fn(async () => ({ thread: undefined })), exporterBrief: vi.fn(),
  creerVariante: vi.fn(), iterer: vi.fn(), relireApprentissage: vi.fn(),
  commenterProjet: vi.fn(), lireActiviteProjet: vi.fn(), modifierCommentaire: vi.fn(), resoudreCommentaire: vi.fn(),
}));
vi.mock('../app/actions/studios/propositions', () => m);
vi.mock('../app/actions/jarvis-chat', () => m);
vi.mock('../app/actions/studios/sources', () => m);
vi.mock('../app/actions/studios/variantes', () => m);
vi.mock('../app/actions/studios/tests', () => m);
vi.mock('../app/actions/studios/projets', () => m);
vi.mock('../app/actions/studios/activite', () => m);
vi.mock('../app/actions/studios/canvas', () => ({ enregistrerDispositionCanvas: vi.fn(), reinitialiserDispositionCanvas: vi.fn(), lireCanvasProjet: vi.fn() }));

const { Projet } = await import('../spatial/vues/projet/Projet');
const { avecSpatial } = await import('./spatial/fournisseur');
type PropsProjet = import('../spatial/vues/projet/types').PropsProjet;

/* ───────────────────────────── Jeu de props ───────────────────────────── */

const n = (x: Partial<NoeudSpatial> & Pick<NoeudSpatial, 'id' | 'etiquette'>): NoeudSpatial => ({
  classe: '', apercu: null, titre: null, texte: null, phrase: null, barres: [], pied: null, pastille: null, lien: null, perdant: false, ...x,
});
const COULOIRS: CouloirSpatial[] = [
  { cle: 'contexte', titre: 'Contexte', noeuds: [n({ id: 'marque', etiquette: 'FICHE MARQUE', titre: 'Neva · 72 %' }), n({ id: 'brief:v3', etiquette: 'BRIEF', titre: 'Brief · version 3' })] },
  { cle: 'hypothese', titre: 'Hypothèse', noeuds: [] },
  { cle: 'creations', titre: 'Créations', noeuds: [n({ id: 'creation:a', etiquette: 'CRÉATION', titre: 'A' })] },
  { cle: 'mesure', titre: 'Mesure', noeuds: [n({ id: 'resultat:1', etiquette: 'RÉSULTAT', titre: 'Lot #1' })] },
  { cle: 'iteration', titre: 'Itération', noeuds: [n({ id: 'projet-copie:p2', etiquette: 'COPIE', titre: 'Copie de Titre', lien: { href: '/studio/projets/p2', libelle: 'Ouvrir la copie', forme: 'pastille' } })] },
];
const LISTE = { ok: true, projectId: 'p1', versionCourante: { id: 'v3', n: 3 }, propositions: [], peutProposer: true,
  jarvis: { disponible: false, motif: null, raison: 'Indisponible', coutMaxUsd: 0, mentionCout: '' },
  cibles: [{ cible: 'brief', libelle: 'Brief', champs: [] }] } as never;

function props(o: Partial<PropsProjet> = {}): PropsProjet {
  return {
    projet: { id: 'p1', titre: 'Titre du projet', sousTitre: 'Neva · Publicité · V3', kind: 'ads' },
    pastille: { classe: 'c', libelle: 'Enregistré · version 3', icone: 'check' },
    exporterHref: null,
    generer: { href: null, libelle: 'Préparer l’image…', raison: null },
    couloirs: COULOIRS,
    aideCanvas: '5 nœuds · la lignée réelle du projet',
    jarvis: {
      projectId: 'p1', marque: 'Neva', sousTitre: 'Dans ce projet', message: 'Bonjour.', fil: { conversationId: 'c1', tours: [] }, erreurFil: null,
      suggestion: null, actions: [], mentionCout: '', mentionConversation: '', versionCourante: { id: 'v3', n: 3 }, preparerHref: null, conversationOuverte: false,
    },
    brief: {
      projectId: 'p1', versionId: 'v3', versionN: 3, ancienne: false, titreBrief: 'Brief · version 3', etatBrief: 'ok',
      champs: [{ libelle: 'But', valeurs: ['Faire découvrir le sérum aux femmes de 30 à 45 ans qui reprennent une routine à la rentrée'], options: false }],
      references: [{ id: 's1', titre: 'Pub Meta 1', detail: 'Veille', apercu: null, href: '/veille/1', libelleLien: 'Voir la source' }],
      produit: null, veilleHref: null, fiche: { score: 72, texte: 'Ton complice', href: '/brands/b1' }, manques: [],
      versions: [{ id: 'v3', n: 3, date: '27/10/2026', raison: null, courante: true, vue: true, href: '/studio/projets/p1' }],
      atelier: [], exportBrief: { autorise: true, possible: true }, propositions: { initial: LISTE, versionCourante: { id: 'v3', n: 3 } },
    },
    creations: {
      projectId: 'p1', versionCouranteId: 'v3', messageVide: 'Aucun lot.', editeurHref: null, preparerHref: null, videoHref: null, lots: [], variantes: [],
      erreurVariantes: null, relecture: { disponible: false, mention: '', raison: null, coutMaxUsd: 0 }, taches: [], erreurTaches: null,
      peutProposer: false, adsmap: { acces: false, protocoleMarque: null, offres: [], pages: [] }, relire: false,
    },
    activite: {
      projectId: 'p1',
      journal: { ok: true, tronque: false, journal: { type: null, page: 1, pages: 1, total: 2, tous: 2, filtres: [], entrees: [
        { id: 'e1', type: 'projet', phrase: 'Dupliqué en « Copie de Titre du projet »', detail: 'Depuis la version 3', le: '2026-12-01T10:00:00.000Z', quand: '01/12/2026 · 10:00', acteur: 'Toi', versionN: 3, lien: { href: '/studio/projets/p2', libelle: 'Ouvrir la copie' } },
        { id: 'e2', type: 'versions', phrase: 'Version 3 enregistrée', detail: null, le: '2026-12-01T09:00:00.000Z', quand: '01/12/2026 · 09:00', acteur: 'Toi', versionN: 3, lien: null },
      ] } },
      commentaires: { ok: true, liste: { commentaires: [], cibles: [], peutCommenter: false, mentionnables: [] } },
    },
    ...o,
  } as PropsProjet;
}

/* ───────────────────────────── Montage ───────────────────────────── */

const html = (o: Partial<PropsProjet> = {}) => renderToStaticMarkup(avecSpatial(<Projet {...props(o)} />)).replace(/^(<link [^>]*>)+/, '');
const doc = (h: string) => { const t = document.createElement('template'); t.innerHTML = h; return t.content; };
/** Le style en ligne d'un élément, en paires `propriété → valeur` (lecture du HTML, pas du navigateur). */
const style = (el: Element | null | undefined) => Object.fromEntries((el?.getAttribute('style') ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
/** Une règle de la feuille de la maquette, en paires `propriété → valeur`. */
const regle = (sel: string) => {
  const debut = CSS.split('\n').find((l) => l.startsWith(`${sel}{`)) ?? '';
  const corps = debut.slice(sel.length + 1, debut.indexOf('}'));
  return Object.fromEntries(corps.split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
};

let racine: Root | null = null;
let hote: HTMLDivElement;

/**
 * La mise en page simulée · `.ws` mesure `ws` px ; le plateau prend la rangée entière quand l'écran pose le panneau dessous
 * (style en ligne sur `.ws`), sinon il le laisse à côté (la feuille · `ECART_PLATEAU` + `PANNEAU_JARVIS`) · moins son cadre.
 * Un élément détaché mesure 0, comme dans le navigateur.
 */
const ecran = { ws: 1064 };
function contenu(el: Element): number {
  if (!el.isConnected) return 0;
  if (el.classList.contains('ws')) return ecran.ws;
  if (el.classList.contains('board')) {
    const ws = el.closest('.ws') as HTMLElement | null;
    const dessous = !!ws?.style.gridTemplateColumns;
    return (dessous ? ecran.ws : ecran.ws - ECART_PLATEAU - PANNEAU_JARVIS) - CADRE_PLATEAU;
  }
  return 0;
}
/** Les observateurs vivants · `image()` leur livre la mesure, comme le navigateur à l'image suivante. */
const observes = new Set<{ cb: ResizeObserverCallback; el: Element }>();
function image() {
  act(() => { for (const o of [...observes]) o.cb([{ contentRect: { width: contenu(o.el) } } as ResizeObserverEntry], {} as ResizeObserver); });
}

afterEach(() => { if (racine) act(() => racine!.unmount()); racine = null; document.body.innerHTML = ''; vi.unstubAllGlobals(); vi.restoreAllMocks(); observes.clear(); });

/** Monte la fiche dans un écran dont `.ws` mesure `ws` px. */
async function monter(ws: number, o: Partial<PropsProjet> = {}) {
  ecran.ws = ws;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return contenu(this); });
  vi.stubGlobal('ResizeObserver', class {
    private mes = new Set<{ cb: ResizeObserverCallback; el: Element }>();
    constructor(private cb: ResizeObserverCallback) {}
    observe(el: Element) { const o = { cb: this.cb, el }; this.mes.add(o); observes.add(o); }
    unobserve() {}
    disconnect() { for (const o of this.mes) observes.delete(o); this.mes.clear(); }
  });
  hote = document.createElement('div'); document.body.appendChild(hote);
  await act(async () => { racine = createRoot(hote); racine.render(avecSpatial(<Projet {...props(o)} />)); });
}
const onglet = (cle: string) => act(() => { (hote.querySelector(`[data-ptab="${cle}"]`) as HTMLButtonElement).click(); });
const lu = () => ({
  panneau: hote.querySelector('.ws')?.getAttribute('data-panneau-jarvis'),
  colonnesWs: style(hote.querySelector('.ws'))['grid-template-columns'],
  couloirs: style(hote.querySelector('.lanes'))['grid-template-columns'],
});
const FRISE = `repeat(5, minmax(${COULOIR_MIN}px, 1fr))`;
const PILE = 'minmax(0, 1fr)';

/* ───────────────────────────── Canvas ───────────────────────────── */

describe('Canvas · aucun couloir hors cadre, ni sous le panneau Jarvis', () => {
  it('les constantes du noyau sont celles de la feuille · écart et panneau de `.ws`, cadre du plateau', () => {
    const ws = regle('.ws');
    expect(ws.gap, '`ECART_PLATEAU` n’est pas l’écart réel de `.ws`').toBe(`${ECART_PLATEAU}px`);
    expect(ws['grid-template-columns'], '`PANNEAU_JARVIS` n’est pas la colonne réelle du panneau').toBe(`minmax(0,1fr) ${PANNEAU_JARVIS}px`);
    const board = regle('.board');
    expect(board.padding).toBe('16px');
    expect(board.border).toMatch(/^1px /);
    expect(CADRE_PLATEAU, '`CADRE_PLATEAU` n’est pas le cadre réel du plateau').toBe(2 * (16 + 1));
    expect(regle('.lanes').gap, '`ECART_COULOIRS` n’est pas l’écart réel des couloirs').toBe(`${ECART_COULOIRS}px`);
  });

  it('rendu serveur (non mesuré) · la maquette · panneau à côté par la feuille, cinq couloirs fluides, jamais sous `COULOIR_MIN`', () => {
    const d = doc(html());
    expect(d.querySelector('.ws')!.getAttribute('style'), 'la grille de `.ws` réécrite avant toute mesure').toBeNull();
    expect(d.querySelector('.ws')!.getAttribute('data-panneau-jarvis')).toBe('cote');
    const lanes = style(d.querySelector('.lanes'));
    expect(lanes['grid-template-columns'], 'couloirs fixes de 200 px (min-width 1140)').toBe(FRISE);
    expect(lanes['min-width']).toBe(`${largeurFrise(5)}px`);
    const copie = [...d.querySelectorAll('.node > a.pill')].find((a) => a.textContent === 'Ouvrir la copie');
    expect(style(copie)['white-space'], 'une pastille insécable fixe la largeur minimale du couloir').toBe('normal');
  });

  it('à 1440 (`.ws` 1064) · le panneau passe dessous, ce qui rend la frise possible · lu au montage, sans attendre une image', async () => {
    await monter(1064);
    expect(lu(), 'à 1440, la frise rognée par le panneau à côté (ou la pile)').toEqual({ panneau: 'dessous', colonnesWs: PILE, couloirs: FRISE });
    expect(style(hote.querySelector('.lane'))['overflow-x']).toBeUndefined();
  });

  it('à 1920 (`.ws` 1124) · même chose', async () => {
    await monter(1124);
    expect(lu()).toEqual({ panneau: 'dessous', colonnesWs: PILE, couloirs: FRISE });
  });

  it('à 1280 (`.ws` 904) · pile de toute façon · le panneau reste À CÔTÉ, comme la maquette', async () => {
    await monter(904);
    expect(lu(), 'le panneau passé dessous sans rendre la frise possible').toEqual({ panneau: 'cote', colonnesWs: undefined, couloirs: PILE });
  });

  it('au téléphone (`.ws` 332) · pile · un couloir par rangée, la flèche rognée, « Ouvrir la copie » dans le cadre', async () => {
    await monter(332);
    expect(lu().couloirs, 'au téléphone, les couloirs restent côte à côte · un seul visible').toBe(PILE);
    const lanes = hote.querySelector('.lanes')!;
    expect(style(lanes)['min-width']).toBe('0px');
    const couloirs = [...lanes.querySelectorAll(':scope > .lane')];
    expect(couloirs).toHaveLength(5);
    for (const c of couloirs) {
      expect(style(c)['overflow-x'], 'la flèche `.lane::after` sort du plateau et le fait défiler de côté').toBe('clip');
      expect(style(c)['grid-template-columns']).toBe(`repeat(auto-fill, minmax(min(100%, ${NOEUD_MIN_PILE}px), 1fr))`);
      expect(style(c.querySelector('.lh'))['grid-column'], 'le titre du couloir partage sa rangée avec un nœud').toBe('1 / -1');
    }
    const copie = [...hote.querySelectorAll('a')].find((a) => a.textContent === 'Ouvrir la copie');
    expect(copie?.closest('.lane .node'), '« Ouvrir la copie » n’est plus dans un nœud du couloir Itération').toBeTruthy();
  });

  it('juste sous le seuil de la frise · pile (le seuil est celui du noyau)', async () => {
    await monter(largeurFrise(5) + CADRE_PLATEAU - 1);
    expect(lu().couloirs, 'la frise tenue sous le seuil du noyau · un couloir rogné').toBe(PILE);
  });

  it('arrivée par Activité (lien de commentaire), puis Canvas · le plateau né après le montage est mesuré · pile au téléphone', async () => {
    await monter(332, { ongletInitial: 'activite' });
    expect(hote.querySelector('.board')).toBeNull();
    onglet('canvas');
    expect(lu().couloirs, 'le plateau né sur Canvas n’est jamais mesuré · la frise de 986 px au téléphone').toBe(PILE);
    image();
    expect(lu().couloirs).toBe(PILE);
  });

  it('Canvas → Brief → Canvas à 1440 · la frise tient, rien n’observe un plateau détaché', async () => {
    await monter(1064);
    image();
    onglet('brief');
    onglet('canvas');
    image();
    expect(lu(), 'la mesure figée sur l’ancien plateau détaché (0) · pile à 1440').toEqual({ panneau: 'dessous', colonnesWs: PILE, couloirs: FRISE });
    const suivis = [...observes].map((o) => o.el);
    expect(suivis.every((el) => el.isConnected), 'un observateur reste branché sur un élément détaché').toBe(true);
    expect(suivis.map((el) => el.className).sort()).toEqual(['board', 'ws']);
  });

  it('au seuil · la barre de défilement que le panneau fait paraître (16 px) ne le fait pas remonter · aucun clignotement', async () => {
    const seuil = largeurFrise(5) + CADRE_PLATEAU;
    await monter(seuil);
    expect(lu().panneau).toBe('dessous');
    const vus: Array<string | null | undefined> = [];
    for (const ws of [seuil - 16, seuil, seuil - 16, seuil, seuil - MARGE_DEFILEMENT]) { ecran.ws = ws; image(); vus.push(lu().panneau); }
    expect(vus, 'le panneau remonte dès que la barre de défilement paraît · il redescend quand elle part · sans fin').toEqual(['dessous', 'dessous', 'dessous', 'dessous', 'dessous']);
    ecran.ws = seuil - MARGE_DEFILEMENT - 1; image();
    expect(lu().panneau, 'au-delà de la marge, le panneau revient à côté').toBe('cote');
  });

  it('une largeur nulle livrée pour le plateau branché (caché, en transition) n’est pas retenue · la frise tient', async () => {
    await monter(1064);
    expect(lu().couloirs).toBe(FRISE);
    act(() => { for (const o of [...observes]) o.cb([{ contentRect: { width: 0 } } as ResizeObserverEntry], {} as ResizeObserver); });
    expect(lu(), 'une mesure à 0 retenue · pile à 1440').toEqual({ panneau: 'dessous', colonnesWs: PILE, couloirs: FRISE });
  });

  it('disposition libre à 1440 · aucun couloir à rendre possible · le panneau reste à côté, le canvas libre garde sa place', async () => {
    const modele = deriverCanvas(contenuVideo());
    await monter(1064, { dispositionInitiale: 'libre', libre: { ok: true, canvas: { projectId: 'p1', version: { id: 'v3', n: 3, courante: true }, modele, apercus: {}, disposition: { positions: {} }, rev: 1 } } } as Partial<PropsProjet>);
    expect(hote.querySelector('.lanes'), 'le canvas libre n’est pas affiché').toBeNull();
    expect(lu().panneau, 'le panneau quitte le côté sans gain en disposition libre').toBe('cote');
    expect(lu().colonnesWs).toBeUndefined();
  });

  it('la fenêtre change · 1440 → 1280 → 1440 · le panneau revient à côté puis repasse dessous', async () => {
    await monter(1064);
    ecran.ws = 904; image();
    expect(lu()).toEqual({ panneau: 'cote', colonnesWs: undefined, couloirs: PILE });
    ecran.ws = 1064; image();
    expect(lu()).toEqual({ panneau: 'dessous', colonnesWs: PILE, couloirs: FRISE });
  });
});

/* ───────────────────────────── Brief ───────────────────────────── */

describe('Brief & références · le brief en colonne large, références et fiche en colonne étroite', () => {
  it('le brief n’est plus un tiers de rangée · ses valeurs ont la place, les tuiles voisines ne s’étirent pas à sa hauteur', () => {
    const d = doc(html({ ongletInitial: 'brief' }));
    const brief = d.querySelector('dl.kv2')!.closest('section.tile')!;
    expect(brief.parentElement!.matches('.grid3'), 'brief serré dans une grille à trois tiers (344 px à 1440)').toBe(false);
    const rangee = brief.parentElement!;
    expect(style(rangee).display).toBe('flex');
    expect(style(rangee)['flex-wrap']).toBe('wrap');
    expect(style(rangee)['align-items'], 'les tuiles voisines s’étirent à la hauteur du brief').toBe('flex-start');
    expect(style(brief).flex).toBe(`2 1 ${BRIEF_BASE}px`);
    const cote = brief.nextElementSibling!;
    expect(style(cote).flex).toBe(`1 1 ${COTE_BRIEF_BASE}px`);
    expect([...cote.querySelectorAll(':scope > section.tile .lbl')].map((x) => x.textContent), 'références et fiche marque ne partagent plus la colonne étroite').toEqual(['Références', 'Fiche marque']);
  });
});

/* ───────────────────────────── Activité ───────────────────────────── */

describe('Activité · la phrase d’une ligne du journal garde sa largeur, le lien passe dessous', () => {
  it('« Dupliqué en « … » » · ligne souple, phrase à `TEXTE_JOURNAL_MIN` de base, « Ouvrir la copie » poussé à droite', () => {
    const d = doc(html({ ongletInitial: 'activite' }));
    const ligne = [...d.querySelectorAll('[data-entrees-journal] .ev')].find((e) => e.textContent!.includes('Dupliqué en'))!;
    expect(style(ligne).display, 'grille fixe auto | 1fr | auto · la phrase écrasée à 90 px à 390').toBe('flex');
    expect(style(ligne)['flex-wrap']).toBe('wrap');
    const phrase = ligne.querySelector('[data-phrase]')!.parentElement!;
    expect(style(phrase).flex, 'la phrase cède sa largeur au lien').toBe(`1 1 ${TEXTE_JOURNAL_MIN}px`);
    const lien = ligne.querySelector('a')!;
    expect(lien.textContent).toBe('Ouvrir la copie');
    expect(style(lien)['margin-left']).toBe('auto');
    expect(style(lien)['min-height'], 'la cible tactile de 44 px est perdue').toBe('44px');
  });
  it('une ligne sans lien n’a plus de cellule vide', () => {
    const d = doc(html({ ongletInitial: 'activite' }));
    const ligne = [...d.querySelectorAll('[data-entrees-journal] .ev')].find((e) => e.textContent!.includes('Version 3 enregistrée'))!;
    expect(ligne.children).toHaveLength(2);
  });
});
