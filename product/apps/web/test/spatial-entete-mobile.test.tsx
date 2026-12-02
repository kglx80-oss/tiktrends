// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { INDICATION_PALETTE, INDICATION_PALETTE_TELEPHONE, INDICATION_PALETTE_TELEPHONE_MAX_SIGNES, TITRE_EN_TETE_TELEPHONE_PX, entreesRail, entreesRailEspace } from '@tiktrends/core';

/**
 * Spatial · l'en-tête de page au téléphone et le point d'entrée de la palette
 * (banc · groupe G2 ; recette du propriétaire #4, à 390 px en production).
 *
 *  · l'en-tête gaspillait une rangée · titre, sous-titre, puis cloche,
 *    crédits et avatar sur une ligne à eux (`.top{flex-wrap:wrap}`) ;
 *  · la palette ⌘K n'avait AUCUN point d'entrée sans clavier · la feuille
 *    masque « Rechercher » sous 760 px (`.search{display:none}`) ;
 *  · ses entrées faisaient 39 px (`padding:10px 12px`, 13 px de texte) ;
 *  · son indication (« Rechercher une page, un projet, une action… ») était
 *    coupée.
 *
 * Chaque garde lit d'abord la règle FAUTIVE dans la feuille de la maquette
 * (figée · si elle change, la garde le dit), puis le DOM de la vraie coquille
 * montée, téléphone simulé (`matchMedia`). Le bureau et le rendu serveur ne
 * changent pas · gardé aussi.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
let chemin = '/dashboard';
vi.mock('next/navigation', () => ({ usePathname: () => chemin, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(async () => ({ items: [], unread: 0 })), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn(async () => ({ ok: true, projets: [] })) }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn() }));

const { Coquille } = await import('../spatial/coquille/Coquille');
const { EnTete, formatNombre } = await import('../spatial/communs');
type Donnees = Parameters<typeof Coquille>[0]['donnees'];

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
/** Les déclarations d'une règle de la feuille (sélecteur exact), dans l'ordre de la feuille, avec leur position. */
const regles = (selecteur: string) => [...CSS.matchAll(new RegExp(`(?:^|[}\\s])${selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`, 'gm'))].map((m) => ({ decl: m[1]!, index: m.index! }));
/** Les plages `[début, fin[` des blocs `@media (max-width:760px){…}`. */
const blocsMobiles = [...CSS.matchAll(/@media \(max-width:760px\)\{/g)].map((m) => {
  let i = m.index! + m[0].length, prof = 1;
  while (prof > 0 && i < CSS.length) { if (CSS[i] === '{') prof++; else if (CSS[i] === '}') prof--; i++; }
  return [m.index!, i] as const;
});
const enMobile = (index: number) => blocsMobiles.some(([a, b]) => index > a && index < b);
const dansUnMedia = (index: number) => {
  // Une règle hors de tout @media · aucun bloc `@media` ouvert ne la contient.
  for (const m of CSS.matchAll(/@media[^{]*\{/g)) {
    let i = m.index! + m[0].length, prof = 1;
    while (prof > 0 && i < CSS.length) { if (CSS[i] === '{') prof++; else if (CSS[i] === '}') prof--; i++; }
    if (index > m.index! && index < i) return true;
  }
  return false;
};

const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings', '/billing']);
const marque = { id: 'b1', nom: 'Neva' };
const DONNEES: Donnees = {
  entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
  marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }], peutGererMarques: true, admin: false,
  passer: null, railOuvert: false, espaceNom: 'GLX', nonLues: 3, deconnexion: async () => {},
  utilisateur: { nom: 'Alex', initiales: 'AA', email: 'a@x.fr', role: 'Propriétaire' }, credits: { solde: 2400, dotation: 5000, illimite: false },
};

let telephone = true;
const ecouteurs = new Set<() => void>();
window.matchMedia = ((q: string) => ({
  get matches() { return q === '(max-width: 760px)' && telephone; }, media: q,
  addEventListener: (_: string, f: () => void) => ecouteurs.add(f), removeEventListener: (_: string, f: () => void) => ecouteurs.delete(f),
})) as unknown as typeof window.matchMedia;
/** Rotation, fenêtre élargie · le format change sans recharger la page. */
const basculer = (t: boolean) => act(() => { telephone = t; ecouteurs.forEach((f) => f()); });

let racine: Root | null = null;
let hote: HTMLElement;
const monter = (outils: 'complets' | 'credits' = 'complets') => {
  hote = document.createElement('div'); document.body.appendChild(hote);
  act(() => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}><div className="view"><EnTete titre="Bonjour Alex" sous="Mardi 1 décembre · Neva" outils={outils} /></div></Coquille>); });
  return hote;
};
const q = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const clic = async (el: Element | null) => { expect(el, 'élément à cliquer absent').not.toBeNull(); await act(async () => { (el as HTMLElement).click(); }); };
/** Le nom accessible d'un bouton · `aria-label`, sinon son texte. */
const nom = (el: Element) => el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '';
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; chemin = '/dashboard'; delete document.body.dataset.sec; });

describe('Spatial · en-tête au téléphone · ce que la maquette fait (la cause)', () => {
  it('la feuille passe les outils à la ligne (`.top{flex-wrap:wrap}`) et masque la recherche sous 760 px', () => {
    expect(regles('.top').some((r) => /(^|;)flex-wrap:wrap/.test(r.decl)), '`.top{flex-wrap:wrap}` a disparu · relire G2').toBe(true);
    expect(regles('.search').some((r) => r.decl === 'display:none' && enMobile(r.index)), 'la recherche n’est plus masquée au téléphone · le correctif est peut-être inutile').toBe(true);
  });

  it('le titre de 25 px prévu au téléphone est masqué par une règle posée plus loin, sans media (32,5 px)', () => {
    const mobile = regles('.top h1').find((r) => r.decl === `font-size:${TITRE_EN_TETE_TELEPHONE_PX}px` && enMobile(r.index));
    const plusLoin = regles('.top h1').find((r) => r.decl === 'font-size:32.5px' && !dansUnMedia(r.index));
    expect(mobile, 'la règle mobile `.top h1{font-size:25px}` a changé · relire TITRE_EN_TETE_TELEPHONE_PX').toBeDefined();
    expect(plusLoin && plusLoin.index > mobile!.index, 'la règle de 32,5 px ne masque plus celle du téléphone').toBe(true);
  });

  it('une entrée de la palette fait 39 px · 10 px de marge haute et basse, 13 px de texte', () => {
    expect(regles('.pal .res a')[0]?.decl, '`.pal .res a` a changé · relire la cible des entrées').toContain('padding:10px 12px');
    expect(regles('.pal input')[0]?.decl, 'le champ de la palette a changé · remesurer l’indication').toContain('font:500 16.5px var(--sf)');
  });
});

describe('Spatial · en-tête au téléphone · le rendu', () => {
  it('les outils restent sur la ligne du titre · grille titre | outils, sous-titre dessous sur toute la largeur, titre à 25 px', () => {
    monter();
    const entete = q('header.top')!;
    expect(entete.style.display, 'l’en-tête reste la boîte flexible de la maquette (`flex-wrap:wrap`) · les outils redescendent sur une rangée à eux').toBe('grid');
    expect(entete.style.gridTemplateColumns, 'la colonne du titre ne rétrécit pas · un titre long pousse les outils hors de la vue').toBe('minmax(0, 1fr) auto');
    expect(q('header.top > .ttl')!.style.display, 'la boîte du titre reste · le sous-titre est coincé dans la colonne étroite du titre').toBe('contents');
    const h1 = q('header.top h1')!, outils = q('header.top > .tools')!, sous = q('header.top small')!;
    expect([h1.style.gridRow, outils.style.gridRow], 'titre et outils ne sont pas sur la même ligne').toEqual(['1', '1']);
    expect([h1.style.gridColumn, outils.style.gridColumn]).toEqual(['1', '2']);
    expect([sous.style.gridRow, sous.style.gridColumn], 'le sous-titre ne passe pas dessous, sur toute la largeur').toEqual(['2', '1 / -1']);
    expect(h1.style.fontSize, 'le titre garde 32,5 px · il ne laisse pas de place aux outils').toBe(`${TITRE_EN_TETE_TELEPHONE_PX}px`);
    expect(h1.getAttribute('style'), 'un titre d’un seul long mot (« Apprentissages ») se coupe au milieu sans trait d’union').toMatch(/(^|;)\s*hyphens:\s*auto/);
  });

  it('« Rechercher » est visible, nommé, rond de 44 px, et ouvre la palette', async () => {
    monter();
    const srch = q('#srch')!;
    expect(srch, 'bouton de recherche absent de l’en-tête').not.toBeNull();
    expect(srch.style.display, 'la recherche reste masquée par `.search{display:none}` · aucun point d’entrée de la palette au téléphone').toBe('grid');
    expect(nom(srch), 'le bouton de recherche n’a pas de nom accessible').toBe('Rechercher');
    expect([srch.style.minWidth, srch.style.minHeight], 'la recherche n’est pas une cible de 44 px (ou garde le `min-width:210px` de la feuille)').toEqual(['44px', '44px']);
    expect(srch.style.borderRadius, 'la recherche n’est pas un rond comme la cloche').toBe('50%');
    expect(srch.querySelector('svg use')?.getAttribute('href'), 'icône de recherche absente (jeu partagé)').toBe('#i-search');
    expect(srch.querySelector('kbd'), 'une touche clavier promise au téléphone').toBeNull();
    await clic(srch);
    expect(q('#pal'), 'le bouton n’ouvre pas la palette').not.toBeNull();
    expect(document.activeElement?.id, 'le focus n’est pas dans le champ de la palette').toBe('palin');
  });

  it('sous le zoom de la Veille (0,9), « Rechercher » reçoit 49 px · 44 à l’écran, comme la cloche', async () => {
    chemin = '/veille';
    monter();
    await act(async () => { await Promise.resolve(); });
    expect(document.body.dataset.sec).toBe('veille');
    const srch = q('#srch')!;
    expect(srch.style.minHeight, 'la recherche fait 39,6 px à l’écran dans la Veille (44 × 0,9)').toBe('49px');
    expect(srch.style.minWidth).toBe('49px');
    expect(q('#bell')!.style.minHeight).toBe('49px');
  });

  it('les outils de la ligne · recherche, cloche, avatar · les crédits passent dans le menu profil (même pastille, lien vers les forfaits)', async () => {
    monter();
    expect([...document.querySelectorAll('header.top > .tools > [id]')].map((e) => e.id), 'outils de l’en-tête au téléphone').toEqual(['srch', 'bell', 'me']);
    expect(q('header.top #credit'), 'les crédits restent sur la ligne du titre · elle déborde').toBeNull();
    await clic(q('#me'));
    const credit = q<HTMLAnchorElement>('#memenu #credit');
    expect(credit, 'les crédits ne sont plus atteignables au téléphone · ni en-tête, ni menu profil').not.toBeNull();
    expect(credit!.getAttribute('href')).toBe('/billing');
    expect(credit!.textContent, 'la pastille du menu n’affiche pas le solde').toContain(formatNombre(2400));
    expect(credit!.style.minHeight, 'la pastille du menu n’est pas une cible de 44 px').toBe('44px');
  });

  it('la variante courte (Jarvis) garde crédits et avatar sur la ligne du titre', () => {
    monter('credits');
    expect(q('header.top')!.style.display).toBe('grid');
    expect(q('header.top > .tools')!.style.gridRow).toBe('1');
    expect(q('header.top #credit'), 'la variante courte perd ses crédits').not.toBeNull();
    expect(q('header.top #srch')).toBeNull();
  });

  it('la palette · entrées de 44 px, indication courte qui tient à 320 px, nom du champ inchangé', async () => {
    monter();
    await clic(q('#srch'));
    const champ = q<HTMLInputElement>('#palin')!;
    expect(champ.placeholder, 'l’indication de la maquette est coupée au téléphone').toBe(INDICATION_PALETTE_TELEPHONE);
    expect(champ.placeholder.length, 'l’indication dépasse la place mesurée à 320 px').toBeLessThanOrEqual(INDICATION_PALETTE_TELEPHONE_MAX_SIGNES);
    expect(champ.getAttribute('aria-label')).toBe('Rechercher');
    const entrees = [...document.querySelectorAll<HTMLElement>('#palres a')];
    expect(entrees.length, 'la palette n’a aucune entrée').toBeGreaterThan(0);
    for (const a of entrees) expect(a.style.minHeight, `entrée « ${a.textContent} » sous 44 px`).toBe('44px');
  });
});

describe('Spatial · en-tête · passer du téléphone au bureau (rotation, fenêtre élargie)', () => {
  it('« Rechercher » retrouve son libellé, sa touche et la largeur de la maquette · plus aucun style posé', async () => {
    monter();
    expect(q('#srch')!.style.minWidth, 'téléphone · la coquille pose la cible').toBe('44px');
    await basculer(false);
    const srch = q('#srch')!;
    expect(srch.textContent, 'au bureau, « Rechercher » reste une icône seule').toContain('Rechercher');
    expect(srch.querySelector('kbd'), 'au bureau, la touche ⌘K / Ctrl K n’est plus promise').not.toBeNull();
    expect(srch.getAttribute('aria-label'), 'le nom posé au téléphone reste au bureau').toBeNull();
    expect(srch.getAttribute('style') ?? '', 'un style du téléphone (rond, cible) reste au bureau · le `min-width:210px` de la maquette est masqué').toBe('');
    for (const s of ['header.top', 'header.top > .ttl', 'header.top h1', 'header.top > .tools']) expect(q(s)!.getAttribute('style') ?? '', `${s} garde un style du téléphone`).toBe('');
    expect([...document.querySelectorAll('header.top > .tools > [id]')].map((e) => e.id), 'les crédits ne reviennent pas dans l’en-tête').toEqual(['srch', 'bell', 'credit', 'me']);
  });
});

describe('Spatial · en-tête au bureau · rien ne change', () => {
  it('au bureau · aucun style posé, « Rechercher » en toutes lettres avec sa touche, crédits dans l’en-tête, indication de la maquette', async () => {
    telephone = false;
    monter();
    for (const s of ['header.top', 'header.top > .ttl', 'header.top small', 'header.top h1', 'header.top > .tools', '#srch']) expect(q(s)!.getAttribute('style'), `${s} restylé au bureau`).toBeNull();
    expect(q('#srch')!.textContent).toContain('Rechercher');
    expect(q('#srch kbd'), 'la touche ⌘K / Ctrl K n’est plus promise au bureau').not.toBeNull();
    expect([...document.querySelectorAll('header.top > .tools > [id]')].map((e) => e.id)).toEqual(['srch', 'bell', 'credit', 'me']);
    await clic(q('#me'));
    expect(q('#memenu [data-credits-profil]'), 'le menu profil du bureau change').toBeNull();
    await clic(q('#srch'));
    expect(q<HTMLInputElement>('#palin')!.placeholder).toBe(INDICATION_PALETTE);
    for (const a of document.querySelectorAll<HTMLElement>('#palres a')) expect(a.style.minHeight, 'entrée de palette restylée au bureau').toBe('');
  });

  it('le rendu serveur (qui vaut bureau) est celui de la maquette · aucun style sur l’en-tête', () => {
    const html = renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view"><EnTete titre="Bonjour Alex" /></div></Coquille>);
    expect(html).toContain('<header class="top"><div class="ttl"><h1>Bonjour Alex</h1></div><div class="tools"><button class="search" type="button" id="srch"');
    expect(html).toMatch(/id="credit"/);
  });
});
