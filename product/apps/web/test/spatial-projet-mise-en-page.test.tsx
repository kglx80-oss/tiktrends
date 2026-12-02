// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { BRIEF_BASE, COTE_BRIEF_BASE, COULOIR_MIN, NOEUD_MIN_PILE, PANNEAU_JARVIS, TEXTE_JOURNAL_MIN, baseFlexPlateau, largeurFrise, type CouloirSpatial, type NoeudSpatial } from '@tiktrends/core';

/**
 * Fiche projet · la mise en page en bureau ET au téléphone · gardes au RENDU
 * (recette du propriétaire, points 7, 9, 11 · relevé dans `mise-en-page.ts`).
 *
 *  · Canvas · le plateau et le panneau Jarvis forment une rangée souple (le
 *    panneau passe dessous plutôt que de rogner « Mesure ») ; les couloirs se
 *    partagent la largeur en FRISE, ou s'empilent en PILE quand le plateau
 *    mesuré est trop étroit (téléphone) · aucun couloir hors cadre.
 *  · Brief · le brief prend la colonne large, références et fiche marque
 *    l'étroite · plus la grille à trois tiers (brief dans 344 px à 1440).
 *  · Activité · la phrase d'une ligne garde sa largeur, le lien passe dessous
 *    (« Dupliqué en « … » » dans 90 px à 390, avant).
 *
 * jsdom ne calcule pas la mise en page · on lit ce qui la DÉCIDE dans le HTML
 * rendu (styles en ligne), et la largeur du plateau est donnée par un
 * `ResizeObserver` simulé, comme le navigateur la donnerait.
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

let racine: Root | null = null;
let hote: HTMLDivElement;
afterEach(() => { if (racine) act(() => racine!.unmount()); racine = null; document.body.innerHTML = ''; vi.unstubAllGlobals(); });

/** Monte la fiche avec un plateau dont la boîte de contenu mesure `largeur` px (ce que le navigateur donnerait). */
async function monterA(largeur: number) {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: ResizeObserverCallback) {}
    observe() { this.cb([{ contentRect: { width: largeur } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
    unobserve() {}
    disconnect() {}
  });
  hote = document.createElement('div'); document.body.appendChild(hote);
  await act(async () => { racine = createRoot(hote); racine.render(avecSpatial(<Projet {...props()} />)); });
}

/* ───────────────────────────── Canvas ───────────────────────────── */

describe('Canvas · aucun couloir hors cadre, ni sous le panneau Jarvis', () => {
  it('le plateau et le panneau forment une rangée souple · le panneau passe dessous dès qu’il retirerait la frise', () => {
    const d = doc(html());
    const ws = style(d.querySelector('.ws'));
    expect(ws.display, '`.ws` en grille fixe 1fr | 300 px · « Mesure » coupée sous le panneau à 1440').toBe('flex');
    expect(ws['flex-wrap']).toBe('wrap');
    expect(style(d.querySelector('.ws > .board')).flex, 'le plateau ne réclame pas la frise entière').toBe(`999 1 ${baseFlexPlateau(5)}px`);
    expect(style(d.querySelector('.ws > aside.jpanel')).flex, 'le panneau n’a pas sa base de 300 px').toBe(`1 1 ${PANNEAU_JARVIS}px`);
  });

  it('rendu serveur (non mesuré) · la frise · cinq couloirs fluides, jamais sous `COULOIR_MIN`', () => {
    const lanes = style(doc(html()).querySelector('.lanes'));
    expect(lanes['grid-template-columns'], 'couloirs fixes de 200 px (min-width 1140)').toBe(`repeat(5, minmax(${COULOIR_MIN}px, 1fr))`);
    expect(lanes['min-width']).toBe(`${largeurFrise(5)}px`);
    const copie = [...doc(html()).querySelectorAll('.node > a.pill')].find((a) => a.textContent === 'Ouvrir la copie');
    expect(style(copie)['white-space'], 'une pastille insécable fixe la largeur minimale du couloir').toBe('normal');
  });

  it('plateau mesuré à 298 px (iPhone 13) · pile · un couloir par rangée, la flèche rognée, « Ouvrir la copie » dans le cadre', async () => {
    await monterA(298);
    const lanes = hote.querySelector('.lanes')!;
    expect(style(lanes)['grid-template-columns'], 'au téléphone, les couloirs restent côte à côte · un seul visible').toBe('minmax(0, 1fr)');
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

  it('plateau mesuré à 1030 px (1440, panneau dessous) · la frise, comme au rendu serveur', async () => {
    await monterA(1030);
    const lanes = style(hote.querySelector('.lanes'));
    expect(lanes['grid-template-columns']).toBe(`repeat(5, minmax(${COULOIR_MIN}px, 1fr))`);
    expect(style(hote.querySelector('.lane'))['overflow-x']).toBeUndefined();
  });

  it('plateau mesuré juste sous la frise · pile (le seuil est celui du noyau)', async () => {
    await monterA(largeurFrise(5) - 1);
    expect(style(hote.querySelector('.lanes'))['grid-template-columns'], 'la frise tenue sous le seuil du noyau · un couloir rogné').toBe('minmax(0, 1fr)');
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
