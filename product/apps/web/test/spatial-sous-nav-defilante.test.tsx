// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { FONDU_BORD_PX, entreesRail, entreesRailEspace } from '@tiktrends/core';

/**
 * Spatial · la sous-navigation au téléphone tient sur UNE rangée qui défile.
 *
 * Relevé du banc (iPhone 13, 114 écrans) · 54 écrans à 3 rangées d'onglets ou
 * plus ; 12 rangées sur les 21 écrans Admin (en-tête + sous-navigation = 135 à
 * 141 % du premier écran). La cause est dans la feuille figée · `.seg` porte
 * `flex-wrap:wrap`, que `.subnav` (prévue pour défiler) ne redéfinit pas.
 *
 * La garde lit le style CALCULÉ (feuille de la maquette chargée dans le
 * document + style en ligne de la coquille), sur la vraie coquille montée et
 * la vraie `SousNav` de l'Admin · c'est ce que le navigateur appliquera.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/paiement', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn() }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn() }));

const { Coquille } = await import('../spatial/coquille/Coquille');
const { SousNav } = await import('../spatial/communs');
const { SOUS_NAV_ADMIN, OUTILS_ADMIN } = await import('../spatial/vues/admin/sous-nav');
type Donnees = Parameters<typeof Coquille>[0]['donnees'];

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');

const ouverts = new Set(['/studio/projets', '/adsmap', '/settings']);
const marque = { id: 'b1', nom: 'Neva' };
const DONNEES: Donnees = {
  entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
  marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }], peutGererMarques: true, admin: true,
  passer: null, railOuvert: false, espaceNom: 'GLX', nonLues: 0, deconnexion: async () => {},
  utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Fondateur' }, credits: { solde: 0, dotation: 0, illimite: true },
};

const ONGLETS = [...SOUS_NAV_ADMIN, ...OUTILS_ADMIN];
const ACTIF = '/admin/paiement';
const Ecran = () => <div className="view"><SousNav items={ONGLETS} actif={ACTIF} /></div>;

let telephone = true;
const ecouteurs = new Set<() => void>();
window.matchMedia = ((q: string) => ({
  get matches() { return q === '(max-width: 760px)' && telephone; }, media: q,
  addEventListener: (_: string, f: () => void) => ecouteurs.add(f), removeEventListener: (_: string, f: () => void) => ecouteurs.delete(f),
})) as unknown as typeof window.matchMedia;

/**
 * jsdom ne met rien en page · la géométrie d'une rangée de 362 px (360 visibles
 * entre ses bordures) qui en contient 2 400 est simulée, chaque onglet faisant
 * 110 px (écart 4). La rangée n'est pas au bord de son parent (`offsetLeft` 20,
 * comme sous le rembourrage d'une vue) · ses onglets se mesurent depuis le même
 * parent, et le centrage doit retrancher la position de la rangée.
 * Le `scrollLeft` reste celui de jsdom (lu et écrit tel quel).
 */
const DECALAGE = 20;
const VISIBLE = 360, BOITE = VISIBLE + 2, TOTALE = 2400, ONGLET = 110, PAS = ONGLET + 4;
const geometrie = (cls: typeof HTMLElement.prototype, prop: string, f: (e: HTMLElement) => number) =>
  Object.defineProperty(cls, prop, { configurable: true, get(this: HTMLElement) { return f(this); } });
const RANGEE = 'nav.seg.subnav, .wshead > .seg';
const estNav = (e: HTMLElement) => e.matches(RANGEE);
const rang = (e: HTMLElement) => [...(e.parentElement?.children ?? [])].indexOf(e);
const proto = HTMLElement.prototype;
const avant = Object.fromEntries(['clientWidth', 'scrollWidth', 'offsetLeft', 'offsetWidth'].map((p) => [p, Object.getOwnPropertyDescriptor(proto, p) ?? Object.getOwnPropertyDescriptor(Element.prototype, p)]));
/** jsdom n'a pas de `ResizeObserver` · un faux qui note ce qu'il observe et quand on le débranche. */
const observees = new Set<Element>();
class FauxResizeObserver {
  private cibles = new Set<Element>();
  constructor(_f: () => void) {}
  observe(e: Element) { this.cibles.add(e); observees.add(e); }
  unobserve(e: Element) { this.cibles.delete(e); observees.delete(e); }
  disconnect() { for (const e of this.cibles) observees.delete(e); this.cibles.clear(); }
}

let feuille: HTMLStyleElement;
beforeAll(() => {
  geometrie(proto, 'clientWidth', (e) => (estNav(e) ? VISIBLE : 0));
  geometrie(proto, 'scrollWidth', (e) => (estNav(e) ? TOTALE : 0));
  geometrie(proto, 'offsetWidth', (e) => (estNav(e) ? BOITE : e.parentElement?.matches(RANGEE) ? ONGLET : 0));
  geometrie(proto, 'offsetLeft', (e) => (estNav(e) ? DECALAGE : e.parentElement?.matches(RANGEE) ? DECALAGE + 5 + rang(e) * PAS : 0));
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FauxResizeObserver;
  feuille = document.createElement('style');
  feuille.textContent = CSS;
  document.head.appendChild(feuille);
});
afterAll(() => {
  delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  for (const [p, d] of Object.entries(avant)) if (d) Object.defineProperty(proto, p, d); else delete (proto as unknown as Record<string, unknown>)[p];
  feuille.remove();
});

let racine: Root | null = null;
let hote: HTMLElement;
const monter = (contenu: ReactNode = <Ecran />, rangee = 'nav.seg.subnav') => {
  hote = document.createElement('div'); document.body.appendChild(hote);
  act(() => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}>{contenu}</Coquille>); });
  return hote.querySelector<HTMLElement>(rangee)!;
};
/** Une rangée rendue HORS de React · comme une navigation client qui l'apporte après le montage. */
let ailleurs: HTMLElement | null = null;
const rangeeNeuve = (actif = 10) => {
  const nav = document.createElement('nav');
  nav.className = 'seg subnav';
  nav.setAttribute('aria-label', 'Sous-sections');
  ONGLETS.forEach((o, i) => {
    const a = document.createElement('a');
    a.href = o.href; a.textContent = o.libelle;
    if (i === actif) a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  });
  return nav;
};
const ajouter = async (nav: HTMLElement) => {
  ailleurs ??= document.body.appendChild(document.createElement('div'));
  await act(async () => { ailleurs!.appendChild(nav); await Promise.resolve(); });
};
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); ailleurs?.remove(); ailleurs = null; telephone = true; observees.clear(); });

describe('Spatial · sous-navigation · ce que la maquette dessine (la cause)', () => {
  it('la feuille fait passer `.seg` à la ligne et prévoit que `.subnav` défile · aucune règle `!important` ne viendrait contredire le style en ligne', () => {
    expect(CSS, '`.seg{…flex-wrap:wrap}` a changé · relire la cause').toMatch(/\.seg\{[^}]*flex-wrap:wrap/);
    expect(CSS, '`.subnav{overflow-x:auto;scrollbar-width:none}` a changé · la rangée ne défilerait plus').toMatch(/\.subnav\{[^}]*overflow-x:auto;scrollbar-width:none/);
    // Une déclaration `!important` de la feuille l'emporterait sur le style en ligne.
    expect(CSS.match(/[^{}]*(?:\.seg|\.subnav)[^{}]*\{[^}]*(?:flex-wrap|flex-flow)[^;}]*!important/g) ?? []).toEqual([]);
  });
});

describe('Spatial · sous-navigation · au téléphone, une rangée qui défile', () => {
  it('les 21 onglets de l’Admin tiennent sur UNE rangée · style calculé `nowrap`, défilement horizontal', () => {
    const nav = monter();
    expect(nav.children).toHaveLength(ONGLETS.length);
    const s = getComputedStyle(nav);
    expect(s.flexWrap, 'la sous-navigation repasse à la ligne au téléphone · `.seg{flex-wrap:wrap}` l’emporte').toBe('nowrap');
    expect(s.overflowX, 'la rangée ne défile plus').toBe('auto');
    expect(s.getPropertyValue('scrollbar-width'), 'la barre de défilement se verrait').toBe('none');
  });

  it('les onglets gardent leur cible tactile de 44 px et ne rétrécissent pas · sinon `min-width:44px` les écrase et les libellés se chevauchent', () => {
    const nav = monter();
    for (const a of nav.querySelectorAll<HTMLElement>('a')) {
      expect(a.style.minHeight, `onglet « ${a.textContent} » sous 44 px`).toBe('44px');
      // Vu au banc (Admin, 390 px) · sur une rangée, chaque onglet se comprimait jusqu'à sa largeur minimale (44 px) et son libellé débordait sur le voisin.
      expect(getComputedStyle(a).flexShrink, `onglet « ${a.textContent} » comprimé · son libellé déborde sur le voisin`).toBe('0');
    }
    expect(getComputedStyle(nav).flexWrap).toBe('nowrap');
  });

  it('un onglet ajouté après l’ouverture (rendu client) ne rétrécit pas non plus', async () => {
    const nav = monter();
    const a = document.createElement('a');
    a.href = '/admin/nouveau'; a.textContent = 'Arrivé plus tard';
    await act(async () => { nav.appendChild(a); await Promise.resolve(); });
    expect(getComputedStyle(a).flexShrink).toBe('0');
  });

  it('l’onglet actif est ramené au centre de la rangée · la rangée seule défile', () => {
    const nav = monter();
    const i = ONGLETS.findIndex((o) => o.href === ACTIF);
    expect(nav.children[i]!.getAttribute('aria-current')).toBe('page');
    // Onglet 10 (« Stripe & Whop ») · 5 + 10 × 114 = 1 145, centre à 1 200 → 1 200 − 180 = 1 020.
    expect(nav.scrollLeft, 'l’onglet actif reste hors de la vue').toBe(5 + i * PAS + ONGLET / 2 - VISIBLE / 2);
  });

  it('un fondu sur chaque bord qui cache encore des onglets · aucun quand on est au bout', () => {
    const nav = monter();
    // Centré sur l'onglet actif · des onglets restent des deux côtés. Arrêts en px depuis le bord gauche de la boîte (362).
    const noir = 'rgb(0, 0, 0)';
    expect(nav.style.getPropertyValue('mask-image'), 'aucun indice qu’il reste des onglets').toBe(`linear-gradient(to right, transparent 0px, ${noir} ${FONDU_BORD_PX}px, ${noir} ${BOITE - FONDU_BORD_PX}px, transparent ${BOITE}px)`);
    expect(nav.style.getPropertyValue('-webkit-mask-image'), 'Safari ancien lit la propriété préfixée').toBe(nav.style.getPropertyValue('mask-image'));
    act(() => { nav.scrollLeft = 0; nav.dispatchEvent(new Event('scroll')); });
    expect(nav.style.getPropertyValue('mask-image'), 'au début · fondu à droite seulement').toBe(`linear-gradient(to right, ${noir} 0px, ${noir} ${BOITE - FONDU_BORD_PX}px, transparent ${BOITE}px)`);
    act(() => { nav.scrollLeft = TOTALE - VISIBLE; nav.dispatchEvent(new Event('scroll')); });
    expect(nav.style.getPropertyValue('mask-image'), 'au bout · fondu à gauche seulement').toBe(`linear-gradient(to right, transparent 0px, ${noir} ${FONDU_BORD_PX}px, ${noir} ${BOITE}px)`);
  });

  it('quitter le format téléphone retire exactement ce qui a été posé · la rangée reprend la feuille', () => {
    const nav = monter();
    expect(nav.getAttribute('style')).not.toBeNull();
    act(() => { telephone = false; ecouteurs.forEach((f) => f()); });
    expect(nav.getAttribute('style') ?? '', 'un style posé au téléphone reste au bureau').toBe('');
    for (const a of nav.querySelectorAll('a')) expect(a.getAttribute('style') ?? '', `onglet « ${a.textContent} » restylé au bureau`).toBe('');
    expect(getComputedStyle(nav).flexWrap).toBe('wrap');
  });
});

describe('Spatial · sous-navigation · une rangée qui arrive, part, revient', () => {
  const Vide = () => <div className="view" />;

  it('une rangée apportée APRÈS le montage (navigation client) est reprise · une rangée, onglets non comprimés, onglet actif centré', async () => {
    monter(<Vide />);
    const nav = rangeeNeuve(10);
    await ajouter(nav);
    expect(getComputedStyle(nav).flexWrap, 'une rangée arrivée après le montage repasse à la ligne').toBe('nowrap');
    for (const a of nav.querySelectorAll('a')) expect(getComputedStyle(a).flexShrink, `onglet « ${a.textContent} » comprimé`).toBe('0');
    expect(nav.scrollLeft, 'l’onglet actif de la rangée arrivée reste hors de la vue').toBe(5 + 10 * PAS + ONGLET / 2 - VISIBLE / 2);
  });

  it('la taille de la rangée est suivie (`ResizeObserver`) · débranchée au retour au bureau', () => {
    const nav = monter();
    expect(observees.has(nav), 'la rangée n’est pas suivie · une rotation ne referait pas le fondu').toBe(true);
    act(() => { telephone = false; ecouteurs.forEach((f) => f()); });
    expect(observees.has(nav), 'la rangée reste suivie au bureau').toBe(false);
  });

  it('au bureau, un défilement ne repose plus le fondu · l’écouteur est retiré', () => {
    const nav = monter();
    act(() => { telephone = false; ecouteurs.forEach((f) => f()); });
    act(() => { nav.scrollLeft = 300; nav.dispatchEvent(new Event('scroll')); });
    expect(nav.getAttribute('style') ?? '', 'le fondu revient au bureau après un défilement').toBe('');
  });

  it('une rangée qui quitte la page est rendue et oubliée · réinsérée, elle est reprise (style, taille)', async () => {
    monter(<Vide />);
    const nav = rangeeNeuve(10);
    await ajouter(nav);
    expect(observees.has(nav)).toBe(true);
    await act(async () => { nav.remove(); await Promise.resolve(); });
    expect(observees.has(nav), 'une rangée sortie de la page reste suivie').toBe(false);
    expect(nav.getAttribute('style') ?? '', 'une rangée sortie de la page garde le style du téléphone').toBe('');
    await ajouter(nav);
    expect(observees.has(nav), 'une rangée réinsérée n’est plus suivie').toBe(true);
    expect(getComputedStyle(nav).flexWrap, 'une rangée réinsérée repasse à la ligne').toBe('nowrap');
  });

  it('en navigation client, c’est un ANCÊTRE qui part (la vue, `.wshead`) · ses rangées sont rendues et oubliées', async () => {
    monter(<Vide />);
    const vue = document.createElement('div');
    vue.className = 'view';
    const nav = rangeeNeuve(10);
    vue.appendChild(nav);
    const wshead = document.createElement('div');
    wshead.className = 'wshead';
    const seg = document.createElement('div');
    seg.className = 'seg';
    seg.innerHTML = '<button type="button" aria-pressed="false">Brief &amp; références</button><button type="button" aria-pressed="true">Canvas</button>';
    wshead.appendChild(seg);
    vue.appendChild(wshead);
    await ajouter(vue);
    expect(observees.has(nav) && observees.has(seg), 'les deux rangées devraient être suivies').toBe(true);
    await act(async () => { vue.remove(); await Promise.resolve(); });
    expect(observees.has(nav), 'la rangée d’une vue partie reste suivie · la page précédente resterait en mémoire à chaque navigation').toBe(false);
    expect(nav.getAttribute('style') ?? '', 'la rangée d’une vue partie garde le style du téléphone').toBe('');
    expect(observees.has(seg), '`.wshead` retiré entier · ses onglets restent suivis').toBe(false);
    expect(seg.getAttribute('style') ?? '').toBe('');
    for (const b of seg.querySelectorAll('button')) expect(b.style.getPropertyValue('flex-shrink'), `onglet « ${b.textContent} » garde flex-shrink`).toBe('');
  });

  it('une rangée DÉPLACÉE dans le même lot (retrait puis ajout) est reprise à neuf · recentrée, fondu refait, toujours suivie', async () => {
    monter(<Vide />);
    const nav = rangeeNeuve(10);
    await ajouter(nav);
    const autre = document.createElement('div');
    document.body.appendChild(autre);
    try {
      // Un navigateur remet le défilement à zéro quand la boîte est recréée · jsdom non, on le simule (sans événement).
      nav.scrollLeft = 0;
      await act(async () => { autre.insertBefore(nav, null); await Promise.resolve(); });
      expect(nav.isConnected).toBe(true);
      expect(observees.has(nav), 'la rangée déplacée n’est plus suivie').toBe(true);
      expect(getComputedStyle(nav).flexWrap, 'la rangée déplacée repasse à la ligne').toBe('nowrap');
      expect(nav.scrollLeft, 'la rangée déplacée garde un défilement périmé · l’onglet actif hors de la vue').toBe(5 + 10 * PAS + ONGLET / 2 - VISIBLE / 2);
      expect(nav.style.getPropertyValue('mask-image'), 'le fondu de la rangée déplacée est périmé').toMatch(/^linear-gradient\(to right, transparent 0px, rgb\(0, 0, 0\) 24px, rgb\(0, 0, 0\) 338px, transparent 362px\)$/);
    } finally { autre.remove(); }
  });

  it('un masque posé en ligne par l’écran est laissé tel quel · ni écrasé au téléphone, ni retiré au bureau', async () => {
    monter(<Vide />);
    const nav = rangeeNeuve(10);
    const propre = 'linear-gradient(to left, transparent 0px, rgb(0, 0, 0) 8px)';
    nav.style.setProperty('mask-image', propre);
    await ajouter(nav);
    expect(getComputedStyle(nav).flexWrap).toBe('nowrap');
    expect(nav.style.getPropertyValue('mask-image'), 'le masque de l’écran a été écrasé par le fondu').toBe(propre);
    act(() => { nav.scrollLeft = 0; nav.dispatchEvent(new Event('scroll')); });
    expect(nav.style.getPropertyValue('mask-image')).toBe(propre);
    act(() => { telephone = false; ecouteurs.forEach((f) => f()); });
    expect(nav.style.getPropertyValue('mask-image'), 'le masque de l’écran a été retiré au bureau').toBe(propre);
    expect(nav.style.getPropertyValue('flex-wrap')).toBe('');
  });
});

describe('Spatial · sous-navigation · le bureau ne change pas', () => {
  it('au bureau, la rangée garde la feuille de la maquette (aucun style posé)', () => {
    telephone = false;
    const nav = monter();
    expect(nav.getAttribute('style'), 'sous-navigation restylée au bureau').toBeNull();
    for (const a of nav.querySelectorAll('a')) expect(a.getAttribute('style'), `onglet « ${a.textContent} » restylé au bureau`).toBeNull();
    expect(getComputedStyle(nav).flexWrap).toBe('wrap');
    expect(nav.scrollLeft).toBe(0);
  });

  it('le rendu serveur (qui vaut bureau) n’en porte aucune trace', () => {
    const html = renderToStaticMarkup(<Coquille donnees={DONNEES}><Ecran /></Coquille>);
    expect(html).toMatch(/<nav class="seg subnav" aria-label="Sous-sections">/);
    expect(html).not.toMatch(/flex-wrap|mask-image/);
  });
});

/**
 * Les onglets de la fiche projet · écrits comme `Projet.tsx` les écrit (la vue
 * entière demande le canevas, ses actions et sa base). La première garde lit la
 * source · si la rangée quitte `.wshead > .seg`, elle le dit.
 */
const PROJET = readFileSync(join(__dirname, '..', 'spatial', 'vues', 'projet', 'Projet.tsx'), 'utf8');
const OngletsProjet = () => (
  <div className="view">
    <div className="wshead">
      <div className="seg" role="group" aria-label="Vue du projet">
        {['Brief & références', 'Canvas', 'Créations', 'Activité'].map((l, i) => <button key={l} type="button" data-ptab={i} aria-pressed={i === 3}>{l}</button>)}
      </div>
      <span className="pill" style={{ marginLeft: 'auto' }}>Enregistré · version 1</span>
    </div>
  </div>
);

describe('Spatial · fiche projet · les onglets de la vue tiennent sur une rangée au téléphone', () => {
  it('la fiche écrit ses onglets en `.seg` directement sous `.wshead` · la rangée que la coquille reprend', () => {
    expect(PROJET, 'les onglets de la fiche projet ont quitté `.wshead > .seg` · mettre `RANGEES_ONGLETS` à jour').toMatch(/<div className="wshead">\s*<div className="seg" role="group" aria-label="Vue du projet">\s*\{[^}]*ONGLETS[\s\S]*?<button key=\{o\.cle\} type="button" data-ptab=\{o\.cle\} aria-pressed=/);
  });

  it('une rangée qui défile, onglets non comprimés, onglet enfoncé centré', () => {
    const seg = monter(<OngletsProjet />, '.wshead > .seg');
    const s = getComputedStyle(seg);
    expect(s.flexWrap, 'les onglets de la fiche projet repassent à la ligne au téléphone').toBe('nowrap');
    expect(s.overflowX, 'la rangée ne défile pas · la feuille ne le prévoit que pour `.subnav`').toBe('auto');
    expect(s.maxWidth).toBe('100%');
    for (const b of seg.querySelectorAll('button')) expect(getComputedStyle(b).flexShrink, `onglet « ${b.textContent} » comprimé`).toBe('0');
    expect(seg.scrollLeft, 'l’onglet enfoncé (Activité, le 4e) reste hors de la vue').toBe(5 + 3 * PAS + ONGLET / 2 - VISIBLE / 2);
  });

  it('au bureau, la rangée garde la feuille de la maquette', () => {
    telephone = false;
    const seg = monter(<OngletsProjet />, '.wshead > .seg');
    expect(seg.getAttribute('style')).toBeNull();
    expect(getComputedStyle(seg).flexWrap).toBe('wrap');
  });
});
