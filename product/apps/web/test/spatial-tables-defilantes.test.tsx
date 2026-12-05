// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { FONDU_BORD_PX, LARGEUR_MIN_TABLE_TELEPHONE, SELECTEUR_TABLES_DEFILANTES, entreesRail, entreesRailEspace, styleTableDefilante } from '@tiktrends/core';

/** Une table défilante écrite à la main · le style en ligne de `styleTableDefilante`, comme les écrans. */
const defilante = () => { const t = document.createElement('div'); t.className = 'atable'; t.style.overflowX = 'auto'; return t; };

/**
 * Spatial · une table qui défile de côté au téléphone LE DIT.
 *
 * Parcours téléphone complet (main 95506420, banc, 390 × 844 et 360 × 780) ·
 * « Équipe interne » et la matrice des droits (`/admin/equipe`), « Tous les
 * espaces » et « Comptes de test » (`/console`) · 650 à 700 px de table dans
 * 294 px visibles (264 à 360), et rien à l'écran ne dit qu'il reste des
 * colonnes à droite (la barre de défilement n'apparaît qu'au geste).
 *
 * On MONTE la vraie coquille et le vrai écran « Rôles & droits », téléphone
 * simulé, et on lit le masque posé sur chaque table · un fondu sur le bord qui
 * cache encore des colonnes, qui suit le défilement. jsdom ne met rien en page
 * · la géométrie des tables est simulée (700 dans 294).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/equipe', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn() }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn() }));
vi.mock('../app/actions/equipe', () => ({ enregistrerStaffAction: vi.fn(), retirerStaffAction: vi.fn(), enregistrerMatriceAction: vi.fn() }));

const { Coquille } = await import('../spatial/coquille/Coquille');
const { Droits } = await import('../spatial/vues/admin/Droits');
const { propsDroits } = await import('./spatial/props-admin');
type Donnees = Parameters<typeof Coquille>[0]['donnees'];

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
const marque = { id: 'b1', nom: 'Neva' };
const DONNEES: Donnees = {
  entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
  marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }], peutGererMarques: true, admin: true,
  passer: null, railOuvert: false, espaceNom: 'GLX', nonLues: 0, deconnexion: async () => {},
  utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Fondateur' }, credits: { solde: 0, dotation: 0, illimite: true },
};

let telephone = true;
const ecouteurs = new Set<() => void>();
window.matchMedia = ((q: string) => ({
  get matches() { return q === '(max-width: 760px)' && telephone; }, media: q,
  addEventListener: (_: string, f: () => void) => ecouteurs.add(f), removeEventListener: (_: string, f: () => void) => ecouteurs.delete(f),
})) as unknown as typeof window.matchMedia;
const basculer = (t: boolean) => act(() => { telephone = t; ecouteurs.forEach((f) => f()); });

/**
 * La géométrie mesurée au banc à 390 · 294 px visibles (sans bordure), 700 de
 * table. Une table marquée `data-tient` tient dans l'écran (294 sur 294).
 */
const VISIBLE = 294, TOTALE = 700;
const estTable = (e: HTMLElement) => e.matches(SELECTEUR_TABLES_DEFILANTES);
const proto = HTMLElement.prototype;
const avant = Object.fromEntries(['clientWidth', 'scrollWidth', 'offsetWidth'].map((p) => [p, Object.getOwnPropertyDescriptor(proto, p) ?? Object.getOwnPropertyDescriptor(Element.prototype, p)]));
const geometrie = (prop: string, f: (e: HTMLElement) => number) => Object.defineProperty(proto, prop, { configurable: true, get(this: HTMLElement) { return f(this); } });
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
  geometrie('clientWidth', (e) => (estTable(e) ? VISIBLE : 0));
  geometrie('offsetWidth', (e) => (estTable(e) ? VISIBLE : 0));
  geometrie('scrollWidth', (e) => (estTable(e) ? (e.hasAttribute('data-tient') ? VISIBLE : TOTALE) : 0));
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FauxResizeObserver;
  feuille = document.createElement('style'); feuille.textContent = CSS; document.head.appendChild(feuille);
});
afterAll(() => {
  delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  for (const [p, d] of Object.entries(avant)) if (d) Object.defineProperty(proto, p, d); else delete (proto as unknown as Record<string, unknown>)[p];
  feuille.remove();
});

const droits = () => ({ ...propsDroits(), gestion: true, rolesInvitation: [{ cle: 'membre', libelle: 'Membre' }] });
let racine: Root | null = null;
let hote: HTMLElement;
const monter = (contenu: ReactNode = <Droits {...droits()} />) => {
  hote = document.createElement('div'); document.body.appendChild(hote);
  act(() => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}>{contenu}</Coquille>); });
  return hote;
};
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; observees.clear(); });

const noir = 'rgb(0, 0, 0)';
const DROITE = `linear-gradient(to right, ${noir} 0px, ${noir} ${VISIBLE - FONDU_BORD_PX}px, transparent ${VISIBLE}px)`;
const DEUX = `linear-gradient(to right, transparent 0px, ${noir} ${FONDU_BORD_PX}px, ${noir} ${VISIBLE - FONDU_BORD_PX}px, transparent ${VISIBLE}px)`;
const GAUCHE = `linear-gradient(to right, transparent 0px, ${noir} ${FONDU_BORD_PX}px, ${noir} ${VISIBLE}px)`;
const masque = (t: HTMLElement) => t.style.getPropertyValue('mask-image');
const defiler = (t: HTMLElement, x: number) => act(() => { t.scrollLeft = x; t.dispatchEvent(new Event('scroll')); });
const tables = (h: ParentNode) => ({ equipe: h.querySelector<HTMLElement>('[data-table="equipe"]')!, matrice: h.querySelector<HTMLElement>('.amx')! });

describe('Tables défilantes · la cause, dans la feuille de la maquette', () => {
  it('la matrice défile (`.amx{overflow-x:auto}`), les tables `.atable` défilent par leur style en ligne · aucune ne porte de masque', () => {
    expect(CSS, '`.amx` ne défile plus · relire la table des tables défilantes').toMatch(/\.amx\{[^}]*overflow-x:auto/);
    expect(styleTableDefilante(LARGEUR_MIN_TABLE_TELEPHONE.equipe).overflowX).toBe('auto');
    expect(CSS.match(/(?:\.atable|\.amx|\.vtl)[^{}]*\{[^}]*mask-image/g) ?? [], 'la feuille pose déjà un masque · le fondu ferait double emploi').toEqual([]);
  });
});

describe('Tables défilantes au téléphone · un fondu sur le bord qui cache des colonnes', () => {
  it('« Équipe interne » et la matrice des droits · au début, fondu à droite seulement (Safari ancien lit la propriété préfixée)', () => {
    const { equipe, matrice } = tables(monter());
    for (const t of [equipe, matrice]) {
      expect(masque(t), `${t.className} · rien ne dit qu’il reste ${TOTALE - VISIBLE} px de colonnes à droite`).toBe(DROITE);
      expect(t.style.getPropertyValue('-webkit-mask-image')).toBe(masque(t));
    }
  });

  it('le fondu suit le défilement · des deux côtés au milieu, à gauche seulement au bout', () => {
    const { equipe } = tables(monter());
    defiler(equipe, 200);
    expect(masque(equipe), 'au milieu · des colonnes des deux côtés').toBe(DEUX);
    defiler(equipe, TOTALE - VISIBLE);
    expect(masque(equipe), 'au bout · la dernière colonne serait voilée').toBe(GAUCHE);
    defiler(equipe, 0);
    expect(masque(equipe)).toBe(DROITE);
  });

  it('une table qui tient dans l’écran ne reçoit aucun fondu', () => {
    const h = monter(<div className="view"><div className="atable" data-tient="" data-t="etroite" style={{ overflowX: 'auto' }} /></div>);
    expect(h.querySelector<HTMLElement>('[data-t="etroite"]')!.style.getPropertyValue('mask-image'), 'une table qui tient dans l’écran est voilée').toBe('');
  });

  it('une table qui DÉBORDE sans défiler (`overflow-x` visible · une `.atable` de bureau) ne reçoit aucun fondu · on ne peut pas la faire défiler', () => {
    const h = monter(<div className="view"><div className="atable" data-t="fixe" /></div>);
    const t = h.querySelector<HTMLElement>('[data-t="fixe"]')!;
    expect(getComputedStyle(t).overflowX, 'la table de l’essai défile · elle ne prouve rien').not.toMatch(/auto|scroll/);
    expect(t.scrollWidth, 'la table de l’essai ne déborde pas · elle ne prouve rien').toBeGreaterThan(t.clientWidth);
    expect(t.getAttribute('style'), 'une table qui ne défile pas est voilée · rien ne dit qu’on ne peut pas la faire défiler').toBeNull();
  });

  it('« Gérer » un membre · la fenêtre est rendue à la racine (portail), hors de la table et de `#win` · aucun ancêtre ne la masque ni ne la porte', async () => {
    const h = monter();
    const { equipe } = tables(h);
    expect(masque(equipe)).toBe(DROITE);
    await act(async () => { h.querySelector<HTMLButtonElement>('[data-table="equipe"] button[aria-haspopup="dialog"]')!.click(); await Promise.resolve(); });
    const fenetre = document.querySelector<HTMLElement>('.paywrap');
    expect(fenetre, 'la fenêtre « Gérer » ne s’ouvre pas').not.toBeNull();
    const masques: string[] = [];
    for (let e = fenetre!.parentElement; e; e = e.parentElement) {
      const m = e.style.getPropertyValue('mask-image') || getComputedStyle(e).getPropertyValue('mask-image');
      if (m && m !== 'none') masques.push(`${e.className || e.tagName} · ${m}`);
    }
    expect(masques, 'un ancêtre masque la fenêtre fixe · elle n’est visible que dans le rectangle de la table, et capte les touches de tout l’écran').toEqual([]);
    // `#win` porte un `backdrop-filter` (verre) · bloc de référence de ses descendants fixes · au banc, la fenêtre tombait à 309 px au-dessus de l’écran.
    expect(fenetre!.parentElement, 'la fenêtre est rendue sur place · ses ancêtres (`#win`, la table) la portent et la découpent').toBe(document.body);
    expect(fenetre!.closest('#win, .view, .atable'), 'la fenêtre vit encore dans la vue').toBeNull();
    expect(masque(equipe), 'la table garde son fondu · la fenêtre n’est plus dedans').toBe(DROITE);
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await Promise.resolve(); });
    expect(document.querySelector('.paywrap'), 'la fenêtre ne se ferme pas').toBeNull();
  });

  it('une surcouche modale rendue DANS une table (sans portail) lève le fondu tant qu’elle est ouverte · il revient à sa fermeture', async () => {
    const h = monter(<div className="view" />);
    const t = defilante();
    await act(async () => { h.querySelector('.view')!.appendChild(t); await Promise.resolve(); });
    expect(masque(t)).toBe(DROITE);
    const cellule = t.appendChild(document.createElement('span'));
    const modale = document.createElement('div');
    modale.setAttribute('aria-modal', 'true');
    await act(async () => { cellule.appendChild(modale); await Promise.resolve(); });
    expect(masque(t), 'un masque découpe la surcouche fixe ouverte dans la table').toBe('');
    await act(async () => { modale.remove(); await Promise.resolve(); });
    expect(masque(t), 'le fondu ne revient pas une fois la surcouche fermée').toBe(DROITE);
  });

  it('la largeur change EN LIGNE, sans qu’un enfant n’arrive ni ne parte (frise vidéo, `largeurMinFrise`) · le fondu suit', async () => {
    const h = monter(<div className="view"><div className="vtl" data-t="frise" style={{ overflowX: 'auto' }}><div data-piste="" style={{ width: 700 }} /></div></div>);
    const t = h.querySelector<HTMLElement>('[data-t="frise"]')!;
    expect(masque(t)).toBe(DROITE);
    // Une piste de la frise rétrécit (style en ligne d'un DESCENDANT) · la frise tient désormais (simulé), aucun nœud ajouté.
    await act(async () => { t.setAttribute('data-tient', ''); t.querySelector<HTMLElement>('[data-piste]')!.style.width = '294px'; await Promise.resolve(); });
    expect(masque(t), 'le fondu reste sur une frise qui tient désormais dans l’écran').toBe('');
  });

  it('une table apportée APRÈS le montage (navigation client) reçoit son fondu · partie, elle est rendue et oubliée', async () => {
    const h = monter(<div className="view" />);
    const t = defilante();
    await act(async () => { h.querySelector('.view')!.appendChild(t); await Promise.resolve(); });
    expect(masque(t), 'une table arrivée après le montage reste sans indice').toBe(DROITE);
    expect(observees.has(t), 'la taille de la table n’est pas suivie · une rotation ne referait pas le fondu').toBe(true);
    await act(async () => { t.remove(); await Promise.resolve(); });
    expect(observees.has(t), 'une table sortie de la page reste suivie').toBe(false);
    expect(masque(t), 'une table sortie de la page garde son fondu').toBe('');
  });

  it('un masque posé en ligne par l’écran lui appartient · ni écrasé au téléphone, ni retiré au bureau', async () => {
    const propre = 'linear-gradient(to left, transparent 0px, rgb(0, 0, 0) 8px)';
    const h = monter(<div className="view" />);
    const t = defilante();
    t.style.setProperty('mask-image', propre);
    await act(async () => { h.querySelector('.view')!.appendChild(t); await Promise.resolve(); });
    defiler(t, 0);
    expect(masque(t), 'le masque de l’écran a été écrasé par le fondu').toBe(propre);
    basculer(false);
    expect(masque(t), 'le masque de l’écran a été retiré au bureau').toBe(propre);
  });

  it('quitter le format téléphone retire exactement le fondu · et un défilement ne le repose plus', () => {
    const { equipe, matrice } = tables(monter());
    basculer(false);
    for (const t of [equipe, matrice]) expect(masque(t), `${t.className} · le fondu reste au bureau`).toBe('');
    defiler(equipe, 0);
    expect(masque(equipe), 'le fondu revient au bureau après un défilement').toBe('');
    expect(observees.size, 'des tables restent suivies au bureau').toBe(0);
  });
});

describe('Tables défilantes au bureau · rien ne change', () => {
  it('monté au bureau · aucun masque', () => {
    telephone = false;
    const { equipe, matrice } = tables(monter());
    expect(equipe.getAttribute('style'), 'la table de l’équipe est restylée au bureau').toBeNull();
    expect(matrice.getAttribute('style'), 'la matrice est restylée au bureau').toBeNull();
  });

  it('le rendu serveur (qui vaut bureau) n’en porte aucune trace', () => {
    expect(renderToStaticMarkup(<Coquille donnees={DONNEES}><Droits {...droits()} /></Coquille>)).not.toMatch(/mask-image/);
  });
});
