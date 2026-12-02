// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { contenuVide, largeurMinFrise, type ContenuVersion, type CouloirSpatial, type DocumentStudio, type NoeudSpatial, type PlanStudio } from '@tiktrends/core';
import { parite, squelette, type CorrectifParite } from './spatial/parite';

/**
 * Spatial · rubrique D2 « projet, éditeur, vidéo » · gardes au RENDU.
 *
 *  1. Parité de structure · chaque écran, rendu avec un jeu de props aux
 *     MÊMES nombres d'éléments que le fragment de la maquette, reproduit son
 *     squelette (`docs/spatial/reference/{projet,editeur,video}.html`).
 *  2. La garde voit un écart · une classe retirée la fait tomber.
 *  3. Argent · une action payante n'appelle RIEN au premier clic : elle ouvre
 *     sa confirmation avec le coût annoncé, l'appel ne part qu'au second clic.
 *  4. Comportements · onglets, repli des perdants, édition d'un calque puis
 *     enregistrement par le patch du noyau.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const nav = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/studio/projets/p1', useRouter: () => nav }));
const actions = vi.hoisted(() => ({
  proposerPatch: vi.fn(async () => ({ ok: true, statut: 'proposee', projectId: 'p1', proposition: {}, runId: null })),
  proposerBrief: vi.fn(), creerPropositionManuelle: vi.fn(), appliquerProposition: vi.fn(), rejeterProposition: vi.fn(),
  listerPropositions: vi.fn(), inspecterProposition: vi.fn(),
  chatThreadAction: vi.fn(async () => ({ thread: undefined })),
  exporterBrief: vi.fn(),
  creerVariante: vi.fn(), iterer: vi.fn(), relireApprentissage: vi.fn(),
  enregistrerDocument: vi.fn(async () => ({ ok: true, version: { id: 'v4', n: 4 }, inchange: false })),
  relireDocumentEditeur: vi.fn(), listerVersionsDocument: vi.fn(), restaurerVersionDocument: vi.fn(), apercuVersionDocument: vi.fn(),
  appliquerOperationVideo: vi.fn(), planifierStoryboard: vi.fn(), compilerConsignePlan: vi.fn(), retenirConsignePlan: vi.fn(),
  demanderDevisKeyframe: vi.fn(), approuverEtLancerKeyframe: vi.fn(async () => ({ ok: true, job: {}, deja: false })),
  demanderDevisClip: vi.fn(), approuverEtLancerClip: vi.fn(), assemblerVideoFinale: vi.fn(),
}));
vi.mock('../app/actions/studios/propositions', () => actions);
vi.mock('../app/actions/jarvis-chat', () => actions);
vi.mock('../app/actions/studios/sources', () => actions);
vi.mock('../app/actions/studios/variantes', () => actions);
vi.mock('../app/actions/studios/tests', () => actions);
vi.mock('../app/actions/studios/projets', () => actions);
vi.mock('../app/actions/studios/video', () => actions);
vi.mock('../lib/studios/editeur/actions', () => actions);

const { FournisseurSpatial } = await import('../spatial/coquille/contexte');
const { Projet } = await import('../spatial/vues/projet/Projet');
const { Editeur } = await import('../spatial/vues/projet/Editeur');
const { Video } = await import('../spatial/vues/projet/Video');
type CtxSpatial = import('../spatial/coquille/contexte').CtxSpatial;
type PropsProjet = import('../spatial/vues/projet/types').PropsProjet;
type PropsEditeur = import('../spatial/vues/projet/Editeur').PropsEditeur;
type VueVideo = import('../lib/studios/video/lecture').VueVideo;

const CTX: CtxSpatial = {
  utilisateur: { nom: 'Kevin Guilbaux', initiales: 'KG', email: 'k@x.fr', role: 'Propriétaire' },
  credits: { solde: 1240, dotation: 2000, illimite: false },
  nonLues: 4, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
};
// React 19 hisse en tête du rendu serveur un `<link rel="preload" as="image">` par image · ce n'est pas du DOM de la vue.
const rendre = (n: React.ReactNode, ctx: CtxSpatial = CTX) => renderToStaticMarkup(<FournisseurSpatial value={ctx}>{n}</FournisseurSpatial>).replace(/^(<link [^>]*>)+/, '');

/* ───────────────────────────── Jeux de props ───────────────────────────── */

const IMG = '/api/studios/media/0000';
const n = (x: Partial<NoeudSpatial> & Pick<NoeudSpatial, 'id' | 'etiquette'>): NoeudSpatial => ({
  classe: '', apercu: null, titre: null, texte: null, phrase: null, barres: [], pied: null, pastille: null, lien: null, perdant: false, ...x,
});

/** Les cinq couloirs aux mêmes nœuds (et mêmes parties) que le fragment. */
const COULOIRS_MAQUETTE: CouloirSpatial[] = [
  { cle: 'contexte', titre: 'Contexte', noeuds: [
    n({ id: 'brief:v3', etiquette: 'BRIEF', titre: 'Brief · version 3', texte: 'Objectif lu au brief.' }),
    n({ id: 'marque', etiquette: 'FICHE MARQUE', titre: 'Marque · 72 %', texte: 'Ton lu en fiche' }),
    n({ id: 'reference:s1', etiquette: 'RÉFÉRENCE VEILLE', titre: 'Source', apercu: { src: IMG, bandeau: ' ', classe: '' } }),
    n({ id: 'produit', etiquette: 'ASSET', titre: 'Produit', texte: '3 faits' }),
  ] },
  { cle: 'hypothese', titre: 'Hypothèse', noeuds: [
    n({ id: 'hypothese:v3', etiquette: 'HYPOTHÈSE', classe: 'sel', titre: 'Hypothèse · version 3', phrase: 'Si l’accroche pose une question, alors la rétention monte.', pastille: { classe: 'c', libelle: 'Rétention' } }),
    n({ id: 'direction:v3', etiquette: 'DIRECTION CRÉATIVE', titre: 'Direction', texte: 'Intention de style', pastille: { classe: 'g', libelle: 'Retenue' } }),
  ] },
  { cle: 'creations', titre: 'Créations', noeuds: [
    n({ id: 'creation:a', etiquette: 'CRÉATION', titre: 'A', apercu: { src: IMG, bandeau: '', classe: '' }, perdant: true }),
    n({ id: 'creation:b', etiquette: 'CRÉATION', classe: 'wn', titre: 'B', apercu: { src: IMG, bandeau: '', classe: 'won' }, pastille: { classe: 'g', libelle: 'Gagnant' } }),
    n({ id: 'creation:c', etiquette: 'CRÉATION', titre: 'C', apercu: { src: IMG, bandeau: '', classe: '' }, perdant: true }),
  ] },
  { cle: 'mesure', titre: 'Mesure', noeuds: [
    n({ id: 'resultat:b', etiquette: 'RÉSULTAT', titre: 'Lot 1', barres: [['A', 70, false], ['B', 90, true], ['C', 80, false]].map(([l, p, g]) => ({ libelle: l as string, part: p as number, valeur: `${p} %`, gagnant: g as boolean })), pied: 'Mesure importée' }),
    n({ id: 'apprentissage:b', etiquette: 'APPRENTISSAGE', titre: 'Apprentissage', texte: 'Phrase de lecture', pastille: { classe: 'w', libelle: 'À valider' } }),
  ] },
  { cle: 'iteration', titre: 'Itération', noeuds: [
    n({ id: 'iteration:v3', etiquette: 'ITÉRATION', classe: 'sel', titre: 'Itération', apercu: { src: IMG, bandeau: 'x', classe: 'v' }, phrase: 'Version itérée', lien: { href: '/studio/projets/p1?version=v3', libelle: 'Ouvrir', forme: 'bouton' } }),
    n({ id: 'iteration:v2', etiquette: 'ITÉRATION', titre: 'Itération', lien: { href: '/studio/projets/p1?version=v2', libelle: 'Ouvrir cette version', forme: 'pastille' } }),
    n({ id: 'note', etiquette: 'NOTE', texte: 'Une note' }),
  ] },
];

const ACTIONS = [
  { cle: 'directions', libelle: 'Proposer des directions visuelles', genre: 'proposition' as const, cible: { chemin: '/brief/styleIntent', nombre: 1 } },
  { cle: 'accroches', libelle: 'Proposer 3 accroches', genre: 'proposition' as const, cible: { chemin: '/brief/texts', nombre: 3 } },
  { cle: 'preparer', libelle: 'Préparer la création', genre: 'preparation' as const, cible: null },
].map((a) => ({ ...a, etat: 'actif' as const, raison: null, effet: `Effet de ${a.libelle}` }));

function propsProjet(o: Partial<PropsProjet> = {}): PropsProjet {
  return {
    projet: { id: 'p1', titre: 'Titre du projet', sousTitre: 'Marque · Publicité · V3', kind: 'ads' },
    pastille: { classe: 'c', libelle: 'Enregistré · version 3', icone: 'check' },
    exporterHref: '/studio/projets/p1/export',
    generer: { href: '/studio/projets/p1/produit', libelle: 'Préparer l’image…', raison: null },
    couloirs: COULOIRS_MAQUETTE,
    aideCanvas: '13 nœuds · la lignée réelle du projet',
    jarvis: {
      projectId: 'p1', marque: 'Marque', sousTitre: 'Dans ce projet · fiche Marque 72 %', message: 'Dernière réponse de Jarvis.',
      fil: null, erreurFil: null,
      suggestion: { id: 'pr1', libelle: 'Brief', texte: 'Textes · « Accroche plus courte »', apercu: { src: IMG, bandeau: '' } },
      actions: ACTIONS, mentionCout: 'Appel texte payant · 0,02 $ au plus, imputé au plafond de dépense.', mentionConversation: 'Aucun crédit débité pour la conversation.',
      versionCourante: { id: 'v3', n: 3 }, preparerHref: '/studio/projets/p1/produit', conversationOuverte: true,
    },
    brief: {
      projectId: 'p1', versionId: 'v3', versionN: 3, ancienne: false, titreBrief: 'Brief · version 3', etatBrief: 'ok',
      champs: [{ libelle: 'Objectif', valeurs: ['Clics'], options: true }, { libelle: 'Cible', valeurs: ['Parents'], options: false }],
      references: [], produit: null, veilleHref: '/veille', fiche: { score: 72, texte: 'Ton complice', href: '/brands/b1' },
      manques: [], versions: [{ id: 'v3', n: 3, date: '27/10/2026', raison: null, courante: true, vue: true, href: '/studio/projets/p1' }],
      atelier: [{ segment: 'textes', libelle: 'Textes', href: '/studio/projets/p1/textes', mention: null }],
      exportBrief: { autorise: true, possible: true }, propositions: { initial: null, versionCourante: { id: 'v3', n: 3 } },
    },
    creations: {
      projectId: 'p1', versionCouranteId: 'v3', lots: [], messageVide: 'Aucun lot.', editeurHref: '/studio/projets/p1/image', preparerHref: null, videoHref: null,
      variantes: [], erreurVariantes: null, relecture: { disponible: false, mention: null, raison: null, coutMaxUsd: null }, taches: [], erreurTaches: null,
      peutProposer: true, adsmap: { acces: true, protocoleMarque: null, offres: [], pages: [] }, relire: false,
    },
    ...o,
  };
}

/** Le document de la maquette · fond, produit verrouillé, accroche (choisie), badge. */
const DOC: DocumentStudio = {
  width: 1080, height: 1350, colorSpace: 'sRGB', fonts: { sans: { family: 'Liberation Sans', assetId: null } },
  layers: {
    fond: { id: 'fond', kind: 'image', name: 'Fond', visible: true, locked: false, x: 0, y: 0, width: 1080, height: 1350, rotationDeg: 0, opacity: 1, z: 0, assetId: 'a-fond', sourceWidth: 1080, sourceHeight: 1350, mask: null },
    produit: { id: 'produit', kind: 'image', name: 'Produit', visible: true, locked: true, x: 200, y: 300, width: 600, height: 600, rotationDeg: 0, opacity: 1, z: 1, assetId: 'a-prod', sourceWidth: 600, sourceHeight: 600, mask: null },
    accroche: { id: 'accroche', kind: 'text', name: 'Accroche', visible: true, locked: false, x: 60, y: 1100, width: 960, height: 200, rotationDeg: 0, opacity: 1, z: 2, text: 'Une accroche réelle', fontId: 'sans', fontSizePx: 64, color: '#ffffff', align: 'center', lineHeight: 1.2 },
    badge: { id: 'badge', kind: 'shape', name: 'Badge', visible: true, locked: false, x: 800, y: 60, width: 200, height: 200, rotationDeg: 0, opacity: 1, z: 3, shape: 'ellipse', fill: '#ffffff' },
  },
};

function propsEditeur(o: Partial<PropsEditeur> = {}): PropsEditeur {
  return {
    projet: { id: 'p1', titre: 'Titre du projet', marque: 'Marque' }, version: { id: 'v3', n: 3 }, contenu: { ...contenuVide(), document: DOC },
    document: DOC, formatPropose: { format: '4:5', depuisBrief: false, texte: null }, produit: null, medias: [], apercus: { 'a-fond': IMG, 'a-prod': IMG },
    peutEnregistrer: true, couleursMarque: ['#c4e6ef', '#f4b6c8'], exporterHref: '/studio/projets/p1/export', variantesHref: '/studio/projets/p1#variantes',
    selectionInitiale: 'accroche', ...o,
  };
}

const plan = (shotId: string, i: number): PlanStudio => ({
  shotId, purpose: `Fonction ${i}`, subject: `Sujet ${i}`, action: `Action ${i}`, framing: '', camera: 'fixe', lighting: '', environment: '', referenceIds: [],
  narration: `Narration ${i}`, onScreenText: [`Texte ${i}`], speechMode: 'voiceover', estimatedDurationMs: 3000 + i * 500,
});
const OUI = { disponible: true, raison: '' };

function vueVideo(nbPlans: number): VueVideo {
  const ids = Array.from({ length: nbPlans }, (_, i) => `s${i + 1}`);
  const contenu: ContenuVersion = { ...contenuVide(), shots: { order: ids, byId: Object.fromEntries(ids.map((id, i) => [id, plan(id, i + 1)])) } };
  let debut = 0;
  const segments = ids.map((id, i) => { const d = contenu.shots.byId[id]!.estimatedDurationMs; const s = { shotId: id, rang: i + 1, debutMs: debut, dureeMs: d, estimee: true }; debut += d; return s; });
  return {
    projet: { id: 'p1', titre: 'Projet vidéo' }, version: { id: 'v3', n: 3 }, contenu, briefPresent: true, sansTexte: false,
    format: { largeur: 1080, hauteur: 1920, libelle: '9:16', depuisBrief: true }, segments, dureeTotaleMs: debut,
    keyframes: Object.fromEntries(ids.map((id) => [id, { etat: 'valide' as const, media: { assetId: `k-${id}`, url: IMG }, retenue: { runId: 'r', instruction: 'Consigne', interdits: [], composants: [], compileeLe: '', verdict: { ok: true } } as never, enAttente: null, devis: null }])),
    clips: {}, mediasValides: [], musiques: [],
    disponibilite: { storyboard: OUI, montage: OUI, consigne: OUI, devis: OUI, lancement: OUI, animation: OUI },
    coutTexteUsd: 0.02, prix: { credits: 4, usdMicros: 40_000 }, prixClip: { credits: 40, usdMicros: 400_000, dureeS: 5 },
    videoFinale: { possible: true, raison: '', nonInclus: [], dureeMs: debut, derniere: { assetId: 'f1', url: '/api/studios/media/f1', dureeMs: debut, creeLe: '2026-10-27T10:00:00Z' } },
    jobs: [],
  };
}

/* ───────────────────────────── 1 · Parité ───────────────────────────── */

// La vignette de la référence de Veille porte, dans la maquette, une image
// d'exemple (blob) avec un filtre décoratif · ici, la vraie vignette de la
// source, sans filtre. Seul l'intérieur de son `.ph` est retiré des deux côtés.
const IGNORER_PROJET = ['.lane:first-child > div:nth-of-type(3) .ph'];
/**
 * Écarts DÉCLARÉS au CSS de la maquette (recette du propriétaire, point 11 · relevé `mise-en-page.ts`) · la frise de cinq
 * couloirs de 200 px à côté du panneau demande 1488 px de `.ws`, aucun écran ne les a. Le plateau et le panneau deviennent une
 * rangée souple (le panneau passe dessous s'il retirerait la frise), les couloirs se partagent la largeur sans descendre
 * sous `COULOIR_MIN`. Au téléphone (pile), le couloir porte en plus ses colonnes, sa coupe et sa marge · mesuré, pas rendu serveur.
 */
const CORRECTIFS_PROJET: CorrectifParite[] = [
  { selecteur: '.ws', style: ['display', 'flex-wrap', 'align-items', 'gap'], motif: 'R11 · « Mesure » coupée sous le panneau Jarvis à 1440' },
  { selecteur: '.ws > .board', style: ['flex', 'min-width'], motif: 'R11 · « Itération » et « Ouvrir la copie » hors cadre à 1440' },
  { selecteur: '.ws > aside.jpanel', style: ['flex', 'min-width'], motif: 'R11 · le panneau passe sous le plateau plutôt que de le rogner' },
  { selecteur: '.lanes', style: ['grid-template-columns', 'min-width'], motif: 'R11 · cinq couloirs fluides au lieu de 5 × 200 px fixes' },
  { selecteur: '.node > span.pill, .node > a.pill', style: ['white-space'], motif: 'R11 · « Ouvrir le projet source » (179 px, insécable) fixait la largeur minimale d’un couloir' },
];

describe('Spatial · D2 · parité de structure avec la maquette', () => {
  it('« projet » (onglet Canvas) reproduit la maquette · en-tête, couloirs, nœuds, panneau Jarvis', () => {
    const p = parite(rendre(<Projet {...propsProjet()} />), 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET });
    expect(p.rendu).toEqual(p.reference);
  });

  it('« éditeur » reproduit la maquette · calques, format, inspecteur de l’accroche', () => {
    const html = rendre(<Editeur {...propsEditeur()} />);
    // La composition de la maquette (une image d'exemple et un bandeau) est remplacée par le document réel à calques.
    const studio = parite(html, 'editeur', { selecteur: '.studio', ignorer: ['#art'] });
    expect(studio.rendu).toEqual(studio.reference);
    const entete = parite(html, 'editeur', { selecteur: 'header.top' });
    expect(entete.rendu).toEqual(entete.reference);
  });

  it('« vidéo » reproduit la maquette · lecteur, plans et gestes (3 lignes), montage (4 scènes)', () => {
    // La maquette montre 3 variantes ET 4 scènes · ici les deux sont des PLANS réels, chaque bloc est comparé
    // avec le nombre de la maquette. Le lecteur lit la vraie vidéo finale (`video`) au lieu d'une image d'exemple.
    const a = rendre(<Video vue={vueVideo(3)} marque="Marque" variantesHref="/studio/projets/p1#variantes" />);
    const haut = parite(sansRaisonsFermees(a), 'video', { selecteur: '.vstudio', ignorer: ['.vplayer .ph'] });
    expect(haut.rendu).toEqual(haut.reference);
    const entete = parite(a, 'video', { selecteur: 'header.top' });
    expect(entete.rendu).toEqual(entete.reference);
    const b = rendre(<Video vue={vueVideo(4)} marque="Marque" variantesHref="/studio/projets/p1#variantes" />);
    const montage = parite(b, 'video', { selecteur: 'section.tile.sec' });
    expect(sansFriseDefilante(montage.rendu)).toEqual(montage.reference);
  });
});

/**
 * Lot 11 V5 (PC E12) · seul ajout HORS maquette dans les couloirs · le CADRE
 * d'un groupe de lot (`[data-groupe-lot]`, calculé par `grouperCouloirs`),
 * enfant direct d'un `.lane`, autour de nœuds `.node` · un lot de test porte en
 * tête un seul `[data-groupe-entete]`. On retire l'en-tête et on remplace le
 * cadre par ses nœuds · et SEULEMENT si chaque cadre n'a pas d'autre enfant ·
 * sinon le HTML est rendu tel quel et la parité tombe.
 */
function sansCadresLot(html: string, attendus: number): string {
  const t = document.createElement('template');
  t.innerHTML = html;
  const cadres = [...t.content.querySelectorAll('[data-groupe-lot]')];
  if (cadres.length !== attendus) return html;
  for (const c of cadres) {
    if (!c.parentElement?.classList.contains('lane')) return html;
    const enfants = [...c.children];
    const entete = enfants.filter((e) => e.hasAttribute('data-groupe-entete'));
    if (entete.length > 1 || (entete[0] && enfants[0] !== entete[0])) return html;
    if (enfants.some((e) => !e.hasAttribute('data-groupe-entete') && !e.classList.contains('node'))) return html;
  }
  for (const c of cadres) {
    c.querySelector(':scope > [data-groupe-entete]')?.remove();
    c.replaceWith(...[...c.children]);
  }
  return t.innerHTML;
}

const AVEC_CADRES: CouloirSpatial[] = COULOIRS_MAQUETTE.map((c) => (
  c.cle === 'creations' ? { ...c, groupes: [{ id: 'lot:j1', nature: 'production' as const, etiquette: 'LOT', titre: 'Lot 1 · version 3', texte: '3 créations', lien: null, membres: c.noeuds.map((x) => x.id) }] }
    : c.cle === 'mesure' ? { ...c, groupes: [{ id: 'lot-test:b4', nature: 'test' as const, etiquette: 'LOT DE TEST', titre: 'Lot de test n° 4', texte: 'Analysé · Non concluante', lien: { href: '/adsmap/lots/b4', libelle: 'Ouvrir le lot de test' }, membres: c.noeuds.map((x) => x.id) }] }
      : c));

describe('Lot 11 · cadres des groupes de lot · écart à la maquette déclaré et gardé', () => {
  it('les cadres retirés, les couloirs sont ceux de la maquette · deux cadres, un seul en-tête (lot de test), lien vers la fiche du lot', () => {
    const html = rendre(<Projet {...propsProjet({ couloirs: AVEC_CADRES })} />);
    expect(html.match(/data-groupe-lot=/g)).toHaveLength(2);
    expect(html).toContain('data-groupe-lot="lot-test:b4"');
    expect(html).toMatch(/data-groupe-entete=""[^]*Lot de test n° 4[^]*href="\/adsmap\/lots\/b4"/);
    expect(html).toContain('aria-label="Lot 1 · version 3 · 3 nœuds"');
    // Chaque cadre CONTIENT ses nœuds (enfants directs), dans l'ordre du couloir.
    const t = document.createElement('template');
    t.innerHTML = html;
    const membres = (id: string) => [...t.content.querySelectorAll(`[data-groupe-lot="${id}"] > .node`)].map((e) => e.getAttribute('data-noeud'));
    expect(membres('lot:j1')).toEqual(['creation:a', 'creation:b', 'creation:c']);
    expect(membres('lot-test:b4')).toEqual(['resultat:b', 'apprentissage:b']);
    const p = parite(sansCadresLot(html, 2), 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET });
    expect(p.rendu).toEqual(p.reference);
  });

  it('la garde voit un ajout de plus dans un cadre · la parité tombe', () => {
    const html = rendre(<Projet {...propsProjet({ couloirs: AVEC_CADRES })} />).replace('data-groupe-lot="lot:j1"', 'data-groupe-lot="lot:j1"><i class="x"></i');
    const p = parite(sansCadresLot(html, 2), 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET });
    expect(p.rendu).not.toEqual(p.reference);
  });
});

/**
 * Passe design de l'atelier vidéo · seul ajout HORS maquette dans « Produire le plan » · la liste des raisons
 * des leviers fermés (`ul[data-raisons-fermees]`), écrite juste SOUS la grille des leviers. La maquette n'a aucun
 * levier fermé ; dans le levier, l'opacité de `.vlev:disabled` (feuille intouchable) ramènerait la raison à
 * 2,8:1 en sombre et 2,0:1 en clair. On retire cette liste · et seulement elle, une seule, juste après `.vlevs`.
 */
function sansRaisonsFermees(html: string): string {
  const t = document.createElement('template');
  t.innerHTML = html;
  const listes = t.content.querySelectorAll('ul[data-raisons-fermees]');
  if (listes.length !== 1 || !listes[0]!.previousElementSibling?.classList.contains('vlevs')) return html;
  listes[0]!.remove();
  return t.innerHTML;
}

/**
 * Planche v4 · G3 · seul ajout HORS maquette dans le montage · la frise défile
 * dans son cadre au téléphone (`.vtl` · `styleTableDefilante(largeurMinFrise)`)
 * et ses cinq pistes ne s'élargissent pas au texte de la voix (`minWidth: 0`).
 * On retire ces propriétés de style · et seulement si elles sont TOUTES là.
 */
function sansFriseDefilante(rendu: string[]): string[] {
  const vtl = rendu.filter((l) => l.trim() === 'div.vtl[style:grid-template-columns,overflow-x]').length;
  const pistes = rendu.filter((l) => /^\s*div(\.vticks)?\[style:min-width\]$/.test(l)).length;
  if (vtl !== 1 || pistes !== 5) return rendu;
  return rendu.map((l) => l.replace('div.vtl[style:grid-template-columns,overflow-x]', 'div.vtl').replace(/^(\s*div(\.vticks)?)\[style:min-width\]$/, '$1'));
}

/**
 * Lot 5 ter (PC E35) · seul ajout HORS maquette dans le panneau Jarvis ·
 * « Créer l'itération » (`[data-gestes-projet]`) sous la dernière réponse,
 * quand elle désigne sûrement une variante gagnante. La maquette n'a pas ce
 * geste · on le retire · et seulement lui, un seul, juste après le message.
 */
function sansGesteProjet(html: string): string {
  const t = document.createElement('template');
  t.innerHTML = html;
  const g = t.content.querySelectorAll('aside.jpanel [data-gestes-projet]');
  const avant = g[0]?.previousElementSibling;
  if (g.length !== 1 || avant?.tagName !== 'P' || avant.parentElement?.tagName !== 'ASIDE') return html;
  g[0]!.remove();
  return t.innerHTML;
}
const REP_E35 = '55555555-5555-4555-8555-555555555555';
const AD_E35 = '22222222-2222-4222-8222-222222222222';
const avecGesteProjet = (): PropsProjet => {
  const base = propsProjet();
  return propsProjet({ jarvis: {
    ...base.jarvis, projectId: '66666666-6666-4666-8666-666666666666', message: 'Décline l’image 1 du lot 1 en testant un autre format.',
    fil: { conversationId: 'c1', tours: [{ id: REP_E35, role: 'assistant', texte: 'Décline l’image 1 du lot 1 en testant un autre format.' }] },
    iteration: { candidats: [{ adId: AD_E35, varianteId: 'va', libelle: 'Image 1 du lot 1' }], autres: ['Image 2 du lot 1'] },
  } });
};

describe('Spatial · D2 · lot 5 ter · le geste du panneau Jarvis est le seul écart, étroitement déclaré', () => {
  it('avec le geste · la parité tient une fois LUI SEUL retiré', () => {
    const html = rendre(<Projet {...avecGesteProjet()} />);
    expect(html).toContain('data-gestes-projet');
    const p = parite(sansGesteProjet(html), 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET });
    expect(p.rendu).toEqual(p.reference);
  });
  it('l’écart déclaré ne couvre rien d’autre · deux gestes, ou un geste ailleurs, font tomber la parité', () => {
    const html = rendre(<Projet {...avecGesteProjet()} />);
    const ref = parite(html, 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET }).reference;
    const bloc = /<div data-gestes-projet[^]*?<\/small><\/div>/.exec(html)![0];
    expect(squelette(sansGesteProjet(html.replace(bloc, bloc + bloc)), { ignorer: IGNORER_PROJET }), 'deux gestes').not.toEqual(ref);
    expect(squelette(sansGesteProjet(html.replace(bloc, '').replace('<div class="kc">', `${bloc}<div class="kc">`)), { ignorer: IGNORER_PROJET }), 'un geste hors de sa place').not.toEqual(ref);
  });
});

/* ───────────────────────────── 2 · La garde voit un écart ───────────────────────────── */

describe('Spatial · D2 · la garde de parité tombe sur un écart', () => {
  it('une classe retirée (couloirs, calques, pistes) la fait tomber', () => {
    const projet = rendre(<Projet {...propsProjet()} />);
    expect(squelette(projet.replace('class="lanes"', 'class="x"'), { ignorer: IGNORER_PROJET })).not.toEqual(parite(projet, 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET }).reference);
    const ed = rendre(<Editeur {...propsEditeur()} />);
    expect(squelette(ed.replace('class="tile layers"', 'class="tile"'), { selecteur: '.studio', ignorer: ['#art'] })).not.toEqual(parite(ed, 'editeur', { selecteur: '.studio', ignorer: ['#art'] }).reference);
    const vi4 = rendre(<Video vue={vueVideo(4)} marque="M" variantesHref="/x" />);
    expect(squelette(vi4.replace('class="vtl"', 'class="v"'), { selecteur: 'section.tile.sec' })).not.toEqual(parite(vi4, 'video', { selecteur: 'section.tile.sec' }).reference);
    // L'écart déclaré (la liste des raisons des leviers fermés) ne couvre rien d'autre · deux listes, ou une liste
    // ailleurs que sous la grille des leviers, font tomber la parité.
    const vi3 = rendre(<Video vue={vueVideo(3)} marque="M" variantesHref="/x" />);
    const haut = (html: string) => squelette(sansRaisonsFermees(html), { selecteur: '.vstudio', ignorer: ['.vplayer .ph'] });
    const refHaut = parite(vi3, 'video', { selecteur: '.vstudio', ignorer: ['.vplayer .ph'] }).reference;
    expect(haut(vi3), 'la liste déclarée n’est pas retirée').toEqual(refHaut);
    const liste = /<ul data-raisons-fermees[^]*?<\/ul>/.exec(vi3)![0];
    expect(haut(vi3.replace(liste, liste + liste)), 'deux listes passent la parité').not.toEqual(refHaut);
    expect(haut(vi3.replace(liste, '').replace('<div class="vlevs">', liste + '<div class="vlevs">')), 'une liste hors de sa place passe la parité').not.toEqual(refHaut);
  });

  it('un nœud de moins dans un couloir la fait tomber', () => {
    const moins = COULOIRS_MAQUETTE.map((c) => (c.cle === 'mesure' ? { ...c, noeuds: c.noeuds.slice(0, 1) } : c));
    const p = parite(rendre(<Projet {...propsProjet({ couloirs: moins })} />), 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET });
    expect(p.rendu).not.toEqual(p.reference);
  });
});

/* ───────────────────────────── 3 · Argent · prix avant le clic ───────────────────────────── */

let racine: Root | null = null;
let hote: HTMLDivElement;
beforeEach(() => { hote = document.createElement('div'); document.body.appendChild(hote); vi.clearAllMocks(); });
afterEach(() => { act(() => racine?.unmount()); racine = null; hote.remove(); });
const monter = (n: React.ReactNode) => { act(() => { racine = createRoot(hote); racine.render(<FournisseurSpatial value={CTX}>{n}</FournisseurSpatial>); }); };
const bouton = (texte: string) => [...hote.querySelectorAll('button')].find((b) => b.textContent?.trim() === texte) as HTMLButtonElement | undefined;
const cliquer = async (b: Element | null | undefined) => { expect(b, 'bouton introuvable').toBeTruthy(); await act(async () => { (b as HTMLElement).click(); }); };

describe('Spatial · D2 · une action payante annonce son prix AVANT tout appel', () => {
  it('« Proposer 3 accroches » · le 1er clic ouvre la confirmation (coût, 3 appels), rien n’est appelé · le 2e lance 3 demandes bornées', async () => {
    monter(<Projet {...propsProjet()} />);
    await cliquer(bouton('Proposer 3 accroches'));
    expect(actions.proposerPatch).not.toHaveBeenCalled();
    const conf = hote.querySelector('[data-confirmation="accroches"]');
    expect(conf?.textContent).toContain('0,02 $ au plus');
    expect(conf?.textContent).toContain('3 appels');
    await cliquer(bouton('Lancer la demande'));
    expect(actions.proposerPatch).toHaveBeenCalledTimes(3);
    expect(actions.proposerPatch.mock.calls.every((c) => (c as unknown as [{ allowedPaths: string[] }])[0].allowedPaths[0] === '/brief/texts')).toBe(true);
  });

  it('vidéo · « Lancer l’image clé » ne lance rien au 1er clic · le prix du devis est dit, l’approbation part au 2e', async () => {
    const v = vueVideo(3);
    v.keyframes.s1 = { ...v.keyframes.s1!, devis: { id: 'q1', inputHash: 'h', credits: 4, usdMicros: 40_000, expiresAt: '2026-10-27T11:00:00Z' } };
    monter(<Video vue={v} marque="M" variantesHref="/x" />);
    await cliquer(hote.querySelector('[data-vlev="lancer"]'));
    expect(actions.approuverEtLancerKeyframe).not.toHaveBeenCalled();
    expect(hote.querySelector('[data-geste="lancer"]')?.textContent).toContain('4 crédits');
    await cliquer(bouton('Approuver et lancer · 4 crédits'));
    expect(actions.approuverEtLancerKeyframe).toHaveBeenCalledTimes(1);
    expect((actions.approuverEtLancerKeyframe.mock.calls[0] as unknown as [{ quoteId: string; creditsAnnonces: number }])[0]).toMatchObject({ quoteId: 'q1', creditsAnnonces: 4 });
  });
});

/* ───────────────────────────── 4 · Comportements ───────────────────────────── */

describe('Spatial · D2 · comportements', () => {
  it('les onglets · « Brief & références » montre le brief réel, « Créations » l’état vide honnête', async () => {
    monter(<Projet {...propsProjet()} />);
    expect(hote.querySelector('.lanes')).toBeTruthy();
    await cliquer(bouton('Brief & références'));
    expect(hote.querySelector('.lanes')).toBeNull();
    expect(hote.querySelector('dl.kv2')?.textContent).toContain('Parents');
    await cliquer(bouton('Créations'));
    expect(hote.textContent).toContain('Aucun lot.');
  });

  it('« Replier les perdants » masque les créations battues, garde la gagnante', async () => {
    monter(<Projet {...propsProjet()} />);
    expect(hote.querySelectorAll('[data-noeud^="creation:"]').length).toBe(3);
    await cliquer(bouton('Replier les perdants'));
    expect([...hote.querySelectorAll('[data-noeud^="creation:"]')].map((e) => e.getAttribute('data-noeud'))).toEqual(['creation:b']);
  });

  it('éditeur · modifier l’accroche puis enregistrer envoie le patch du noyau sur la version de base', async () => {
    monter(<Editeur {...propsEditeur()} />);
    const ta = hote.querySelector('#stext') as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(ta, 'Nouvelle accroche'); ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => { ta.focus(); ta.blur(); });
    expect(hote.querySelector('[data-calque="accroche"]')?.textContent).toBe('Nouvelle accroche');
    expect(hote.querySelector('#scount')?.textContent).toBe('17 caractères');
    await cliquer(bouton('Enregistrer'));
    expect(actions.enregistrerDocument).toHaveBeenCalledTimes(1);
    const e = (actions.enregistrerDocument.mock.calls[0] as unknown as [{ baseVersionId: string; changes: Array<{ path: string; newValue: unknown }> }])[0];
    expect(e.baseVersionId).toBe('v3');
    expect(e.changes).toEqual([expect.objectContaining({ path: '/document/layers/accroche/text', newValue: 'Nouvelle accroche' })]);
  });

  it('éditeur · un calque verrouillé ne se modifie pas · le produit garde son cadenas', () => {
    const html = rendre(<Editeur {...propsEditeur({ selectionInitiale: 'produit' })} />);
    expect(html).toContain('Le produit est verrouillé');
    expect(html).not.toContain('id="stext"');
  });

  it('vidéo · la barre flottante (`#orn`) dit les plans RÉELLEMENT animés et mène aux variantes', async () => {
    const orn = document.createElement('div');
    orn.id = 'orn'; orn.hidden = true; document.body.appendChild(orn);
    const v = vueVideo(3);
    v.clips = { s1: { etat: 'valide', media: { assetId: 'c1', url: IMG }, keyframePrete: true, devis: null }, s2: { etat: 'obsolete', media: null, keyframePrete: true, devis: null } };
    monter(<Video vue={v} marque="M" variantesHref="/studio/projets/p1#variantes" />);
    await act(async () => { await Promise.resolve(); });
    expect(orn.hidden).toBe(false);
    expect(orn.querySelector('[data-orn-video]')?.textContent).toBe('1 / 3 plans animés');
    expect([...orn.querySelectorAll('a')].map((x) => x.getAttribute('href'))).toEqual(['/studio/projets/p1', '/studio/projets/p1#variantes']);
    act(() => racine?.unmount()); racine = null;
    expect(orn.hidden).toBe(true);
    orn.remove();
  });

  it('vidéo · sans vidéo finale, le lecteur dit l’état réel au lieu d’un rendu simulé', () => {
    const v = vueVideo(2);
    v.videoFinale = { ...v.videoFinale, derniere: null };
    v.jobs = [{ id: 'j1', operation: 'keyframe:s1', etat: 'running', libelleEtat: 'En cours', message: '', raisonEchec: null, qualite: 'pending', libelleQualite: '', creditsReserves: 4, creeLe: '2026-10-27T10:00:00Z' }];
    const html = rendre(<Video vue={v} marque="M" variantesHref="/x" />);
    expect(html).toContain('class="vrend"');
    expect(html).toContain('En cours');
    expect(html).not.toContain('class="vpbtn"');
  });
});

describe('Spatial · atelier Vidéo au téléphone (planche v4 · G2 · G3)', () => {
  const lire = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d; };

  it('G3 · la frise du montage défile dans son cadre, une largeur par scène, sans s’élargir au texte de la voix', () => {
    const d = lire(rendre(<Video vue={vueVideo(3)} marque="M" variantesHref="/x" />));
    const frise = d.querySelector('.vtl') as HTMLElement;
    expect(frise.style.overflowX, 'la frise ne défile pas · la 3e scène et 0:15 sortent du cadre, rognés').toBe('auto');
    // La largeur suit la part de la scène la plus courte (noyau `largeurMinFrise`), lue ici sur les scènes rendues.
    const parts = [...frise.querySelectorAll('.vtr:first-child b')].map((b) => ({ flex: Number.parseFloat((b as HTMLElement).style.flex) }));
    expect(parts).toHaveLength(3);
    const min = largeurMinFrise(parts);
    expect(min).toBeGreaterThan(294);
    expect(frise.style.gridTemplateColumns).toBe(`minmax(${min}px, 1fr)`);
    const pistes = [...frise.querySelectorAll(':scope > .vtr > div')] as HTMLElement[];
    expect(pistes).toHaveLength(5);
    for (const p of pistes) expect(p.style.minWidth, 'une piste s’élargit au texte entier de la voix').toBe('0px');
  });

  it('G2 · au téléphone, les boutons de l’aperçu passent AU-DESSUS du lecteur, hors des barres flottantes', () => {
    const avant = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q === '(max-width: 760px)', media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    try {
      monter(<Video vue={vueVideo(3)} marque="M" variantesHref="/x" />);
      const colonne = hote.querySelector('.vstudio > div')!;
      const enfants = [...colonne.children];
      const actions = colonne.querySelector('[data-actions-apercu]')!;
      expect(actions.getAttribute('data-actions-apercu')).toBe('haut');
      expect(enfants.indexOf(actions), 'les boutons de l’aperçu restent sous le lecteur · masqués par les barres').toBeLessThan(enfants.indexOf(colonne.querySelector('.vplayer')!));
      expect(colonne.querySelectorAll('[data-actions-apercu]')).toHaveLength(1);
      expect(actions.textContent).toContain('MP4');
      expect(actions.textContent).toContain('Tester les variantes');
    } finally { window.matchMedia = avant; }
  });

  it('G2 (planche finale) · au téléphone, aucune barre flottante posée sur la navigation · « Projet » et « Tester les variantes » restent au-dessus du lecteur', async () => {
    const avant = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q === '(max-width: 760px)', media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    const orn = document.createElement('div');
    orn.id = 'orn'; orn.hidden = true; document.body.appendChild(orn);
    try {
      monter(<Video vue={vueVideo(3)} marque="M" variantesHref="/studio/projets/p1#variantes" />);
      await act(async () => { await Promise.resolve(); });
      expect(orn.hidden, 'la barre flottante s’affiche · posée sur la barre de navigation mobile').toBe(true);
      expect(orn.childElementCount).toBe(0);
      const actions = hote.querySelector('[data-actions-apercu="haut"]')!;
      expect([...actions.querySelectorAll('a:not([download])')].map((x) => [x.textContent, x.getAttribute('href')]), 'un geste de la barre flottante n’a plus d’équivalent à l’écran').toEqual([
        ['Projet', '/studio/projets/p1'], ['Tester les variantes', '/studio/projets/p1#variantes'],
      ]);
    } finally { window.matchMedia = avant; orn.remove(); }
  });

  it('G2 · à l’ordinateur (et au rendu serveur), l’ordre de la maquette · lecteur, puis ses boutons', () => {
    const d = lire(rendre(<Video vue={vueVideo(3)} marque="M" variantesHref="/x" />));
    const colonne = d.querySelector('.vstudio > div')!;
    const enfants = [...colonne.children];
    expect(enfants.indexOf(colonne.querySelector('[data-actions-apercu="bas"]')!)).toBeGreaterThan(enfants.indexOf(colonne.querySelector('.vplayer')!));
  });
});

describe('Spatial · D2 · « Cibler Jarvis » depuis un nœud des couloirs', () => {
  const liste = (peutProposer = true) => ({
    ok: true as const, projectId: 'p1', versionCourante: { id: 'v3', n: 3 }, propositions: [], peutProposer,
    jarvis: { disponible: true, motif: null, raison: '', coutMaxUsd: 0.02, mentionCout: 'Appel texte payant · 0,02 $ au plus.' },
    cibles: [{ cible: 'shot:s1', libelle: 'Plan 1', champs: [] }, { cible: 'brief', libelle: 'Brief', champs: [] }],
  });
  const avecCible = (peutProposer = true) => {
    const base = propsProjet();
    const couloirs = COULOIRS_MAQUETTE.map((c) => ({ ...c, noeuds: c.noeuds.map((x) => (x.id === 'brief:v3' || x.id === 'hypothese:v3' ? { ...x, cible: { cible: 'brief', libelle: 'Brief' } } : x)) }));
    return propsProjet({ couloirs, brief: { ...base.brief, propositions: { initial: liste(peutProposer) as never, versionCourante: { id: 'v3', n: 3 } } } });
  };

  it('le nœud du brief porte « Cibler Jarvis » · le clic ouvre les propositions, cible choisie, focus dans la demande, RIEN d’envoyé', async () => {
    monter(<Projet {...avecCible()} />);
    expect(hote.querySelectorAll('[data-cibler-jarvis]')).toHaveLength(2);
    expect(hote.querySelector('[data-noeud="creation:b"] [data-cibler-jarvis]')).toBeNull();
    await cliquer(hote.querySelector('[data-noeud="hypothese:v3"] [data-cibler-jarvis]'));
    expect(hote.querySelector('#propositions')).not.toBeNull();
    expect((hote.querySelector('#propositions select') as HTMLSelectElement).value).toBe('brief');
    expect([...hote.querySelectorAll('#propositions .seg button')].find((b) => b.textContent === 'Demander à Jarvis')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(hote.querySelector('[data-champ="demande-jarvis"]'));
    expect(hote.querySelector('#propositions')!.textContent).toMatch(/Cible « Brief » choisie.*Rien n’est envoyé/);
    expect(actions.proposerBrief).not.toHaveBeenCalled();
    expect(actions.proposerPatch).not.toHaveBeenCalled();
  });

  it('sans droit de proposer, le ciblage le dit et ne place rien · aucun envoi', async () => {
    monter(<Projet {...avecCible(false)} />);
    await cliquer(hote.querySelector('[data-noeud="brief:v3"] [data-cibler-jarvis]'));
    expect(hote.querySelector('#propositions')!.textContent).toMatch(/ne proposent pas « Brief »/);
    expect(hote.querySelector('[data-champ="demande-jarvis"]')).toBeNull();
    expect(actions.proposerBrief).not.toHaveBeenCalled();
  });

  it('un nœud sans cible (parité, autre version) n’offre pas le geste', () => {
    monter(<Projet {...propsProjet()} />);
    expect(hote.querySelector('[data-cibler-jarvis]')).toBeNull();
  });
});

/* ───────────────────────────── Lot 10 · l'onglet « Activité » ───────────────────────────── */

/**
 * Lot 10 (PC D13, D15) · seul ajout HORS maquette dans l'en-tête de la fiche ·
 * le quatrième onglet « Activité » (`button[data-ptab="activite"]`), offert
 * quand la page a lu l'activité. La maquette n'a que trois onglets · on le
 * retire · et seulement lui, un seul, DERNIER bouton du `.seg` de l'en-tête.
 */
function sansOngletActivite(html: string): string {
  const t = document.createElement('template');
  t.innerHTML = html;
  const b = t.content.querySelectorAll('button[data-ptab="activite"]');
  if (b.length !== 1 || b[0]!.parentElement?.matches('.wshead > .seg') !== true || b[0]!.nextElementSibling !== null) return html;
  b[0]!.remove();
  return t.innerHTML;
}
const ACTIVITE: NonNullable<PropsProjet['activite']> = {
  projectId: 'p1',
  journal: { ok: true, tronque: false, journal: { entrees: [], type: null, page: 1, pages: 1, total: 0, tous: 0, filtres: [] } },
  commentaires: { ok: true, liste: { commentaires: [], cibles: [{ cle: 'version:v3', type: 'version', id: 'v3', libelle: 'Version 3 · courante' }], peutCommenter: true, mentionnables: [] } },
};

describe('Spatial · D2 · lot 10 · l’onglet « Activité » est le seul écart, étroitement déclaré', () => {
  it('avec l’onglet · la parité tient une fois LUI SEUL retiré · sans activité lue, aucun onglet', () => {
    const html = rendre(<Projet {...propsProjet({ activite: ACTIVITE })} />);
    expect(html).toContain('data-ptab="activite"');
    const p = parite(sansOngletActivite(html), 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET });
    expect(p.rendu).toEqual(p.reference);
    expect(rendre(<Projet {...propsProjet()} />)).not.toContain('data-ptab="activite"');
  });
  it('l’écart déclaré ne couvre rien d’autre · deux onglets, ou un onglet hors du sélecteur, font tomber la parité', () => {
    const html = rendre(<Projet {...propsProjet({ activite: ACTIVITE })} />);
    const ref = parite(html, 'projet', { ignorer: IGNORER_PROJET, correctifs: CORRECTIFS_PROJET }).reference;
    const bouton = /<button type="button" data-ptab="activite"[^>]*>Activité<\/button>/.exec(html)![0];
    expect(squelette(sansOngletActivite(html.replace(bouton, bouton + bouton)), { ignorer: IGNORER_PROJET }), 'deux onglets').not.toEqual(ref);
    expect(squelette(sansOngletActivite(html.replace(bouton, '').replace('<div class="btool">', `<div class="btool">${bouton}`)), { ignorer: IGNORER_PROJET }), 'un onglet hors de sa place').not.toEqual(ref);
  });
  it('l’onglet ouvre le journal et les commentaires · rien d’autre ne change de place', async () => {
    const hote = document.createElement('div'); document.body.appendChild(hote);
    const r = createRoot(hote);
    await act(async () => { r.render(<FournisseurSpatial value={CTX}><Projet {...propsProjet({ activite: ACTIVITE })} /></FournisseurSpatial>); });
    await act(async () => { (hote.querySelector('button[data-ptab="activite"]') as HTMLButtonElement).click(); });
    expect(hote.querySelector('[data-journal-projet] [data-resume-journal]')?.textContent).toBe('Aucun événement sur ce projet pour l’instant.');
    expect(hote.querySelector('[data-commentaires-projet] [data-commentaires-vide]')?.textContent).toBe('Aucun commentaire sur ce projet.');
    expect(hote.querySelector('.lanes')).toBeNull();
    act(() => r.unmount()); hote.remove();
  });
});
