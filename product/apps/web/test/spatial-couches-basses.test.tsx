// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { nomAccessible } from './helpers/noms-accessibles';
import { COUCHES_BASSES, DEGAGEMENT_RAIL_TELEPHONE, HAUT_COUCHES_TELEPHONE, bandeauTelephone, basOrbe, encartKpiJarvis, entreesRail, entreesRailEspace, feuilleTelephone, margeDroiteApplication, panneauTelephone, PLANCHER_PANNEAU_TELEPHONE } from '@tiktrends/core';

/**
 * Spatial · les couches basses de la coquille · rail, orbe Jarvis, barre `#orn`,
 * et le choix de la marque au téléphone. Relevé du banc (main 35233d06) et
 * constats du propriétaire en production ·
 *
 *  · l'orbe était posée DANS la bande du rail (feuille · `body .jv{bottom:24px}`)
 *    · elle mordait le rail du compte fondateur, couvrait « Plus de modules » à
 *    360 px ; au bureau elle couvrait les 26 derniers px du contenu, dont
 *    l'envoi de Jarvis ;
 *  · au téléphone, `#brandsw` est masqué par la feuille (`.rail .logo`) et
 *    aucun autre chemin n'ouvrait la feuille des marques ;
 *  · au bureau, la feuille des marques s'ouvrait en bas à droite (x 1058,
 *    y 639), loin du bouton en haut à gauche (x 33, y 33) ;
 *  · sur /jarvis au téléphone, le compositeur tombait sous la barre du bas.
 *
 * Chaque garde lit le HTML RENDU ou le DOM après un vrai clic. Les valeurs
 * CSS elles-mêmes (téléphone / bureau) sont résolues par la garde du noyau
 * (`packages/core/test/spatial-couches-basses.test.ts`).
 */

const nav = vi.hoisted(() => ({ chemin: '/dashboard' }));
vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.chemin, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn(async () => ({})) }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(async () => []), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn(async () => ({ ok: true, projets: [] })) }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn(), clearChatAction: vi.fn(), onboardingThreadAction: vi.fn(), clearOnboardingAction: vi.fn() }));
vi.mock('../app/actions/jarvis-conversations', () => ({ creerConversationAction: vi.fn(), renommerConversationAction: vi.fn() }));
vi.mock('../app/actions/adsmap-draft', () => ({ draftConceptAction: vi.fn() }));
vi.mock('../app/actions/studios/sources', () => ({ preparerCreation: vi.fn() }));
vi.mock('../app/actions/jarvis-veille-studio', () => ({ creerStudioDepuisJarvis: vi.fn() }));
vi.mock('../app/actions/adsmap-analyze', () => ({ analysisCoverageAction: vi.fn(async () => ({})), analyzeAssetsAction: vi.fn() }));
vi.mock('../app/actions/jarvis', () => ({ trainJarvisAction: vi.fn(), saveJarvisLearningsAction: vi.fn(), proposeJarvisRulesAction: vi.fn(), saveJarvisRulesAction: vi.fn() }));

const { attendreEtat } = await import('./helpers/attendre-etat');
const { Coquille } = await import('../spatial/coquille/Coquille');
const { Jarvis } = await import('../spatial/vues/jarvis/Jarvis');
const { FournisseurSpatial } = await import('../spatial/coquille/contexte');
const { BandeauNotification } = await import('../spatial/coquille/Notifications');
const { avecSpatial } = await import('./spatial/fournisseur');
type Donnees = Parameters<typeof Coquille>[0]['donnees'];

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
/** Le bloc `@media (max-width:760px){…}` qui contient la déclaration donnée. */
const dansMobile = (texte: string) => {
  for (const m of CSS.matchAll(/@media \(max-width:760px\)\{/g)) {
    let i = m.index! + m[0].length, prof = 1;
    const debut = i;
    while (prof > 0 && i < CSS.length) { if (CSS[i] === '{') prof++; else if (CSS[i] === '}') prof--; i++; }
    if (CSS.slice(debut, i).includes(texte)) return true;
  }
  return false;
};

const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
const marque = { id: 'b1', nom: 'Neva' };
const DONNEES: Donnees = {
  entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
  marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }, { id: 'b2', nom: 'Maison Solène' }], peutGererMarques: true, admin: true,
  passer: null, railOuvert: false, espaceNom: 'GLX', nonLues: 0, deconnexion: async () => {}, jarvis: true,
  utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Fondateur' }, credits: { solde: 0, dotation: 0, illimite: true },
};
/** L'attribut `style` d'un élément du HTML serveur, tel que sérialisé (jsdom réécrit `calc()` à sa façon). */
const styleDe = (html: string, id: string) => new RegExp(`<[a-z]+ [^>]*id="${id}"[^>]*>`).exec(html)?.[0].match(/style="([^"]*)"/)?.[1] ?? null;
const styleApp = (html: string) => /<div class="app" style="([^"]*)"/.exec(html)?.[1] ?? null;

let telephone = false;
const restaurer: Array<() => void> = [];
beforeAll(() => {
  const mm = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: telephone && q.includes('760') && !q.includes('aspect-ratio'), // téléphone en PORTRAIT · ce qui est gardé ici (plancher des panneaux compris) ne vaut plus qu'en portrait · le paysage a sa garde, `spatial-hauteur-courte`
    media: q, addEventListener: () => {}, removeEventListener: () => {}, onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  restaurer.push(() => { window.matchMedia = mm; });
});
afterAll(() => { for (const r of restaurer) r(); });

let hote: HTMLDivElement;
let racine: Root | null = null;
beforeEach(() => { telephone = false; nav.chemin = '/dashboard'; hote = document.createElement('div'); document.body.appendChild(hote); });
afterEach(() => { act(() => racine?.unmount()); racine = null; document.body.innerHTML = ''; vi.restoreAllMocks(); });
const monter = async (n: React.ReactNode) => { await act(async () => { racine = createRoot(hote); racine.render(n); }); };
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const cliquer = async (b: Element | null, quoi: string) => { expect(b, `${quoi} · introuvable`).toBeTruthy(); await act(async () => { (b as HTMLElement).click(); }); };

describe('Spatial · couches basses · l’orbe et le rail ne se recouvrent plus', () => {
  it('la feuille pose l’orbe DANS la bande du rail au téléphone (la cause) · ses mesures sont celles du noyau', () => {
    expect(dansMobile('body .jv{bottom:calc(24px + env(safe-area-inset-bottom,0px))'), '`body .jv{bottom:24px}` a disparu de la feuille · relire `couches-basses`').toBe(true);
    expect(dansMobile(`.rail{position:fixed;top:auto;bottom:calc(${COUCHES_BASSES.railBas}px + env(safe-area-inset-bottom,0px))`), 'le bas du rail a changé · relire `COUCHES_BASSES.railBas`').toBe(true);
    expect(dansMobile(`.orn{bottom:calc(${COUCHES_BASSES.ornBas}px + env(safe-area-inset-bottom,0px))}`), 'le bas de la barre d’action a changé · relire `COUCHES_BASSES.ornBas`').toBe(true);
  });

  it('l’orbe rendue porte son `bottom` en ligne · au-dessus du rail au téléphone, à sa place au bureau', () => {
    const html = renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    const s = styleDe(html, 'jv');
    expect(s, 'l’orbe n’a plus de position en ligne · la feuille la repose dans la bande du rail (fondateur, 360 px)').toBe(`bottom:${basOrbe()}`);
  });

  it('au bureau, l’application laisse à l’orbe sa gouttière · le contenu ne passe plus dessous', () => {
    const html = renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    expect(styleApp(html), 'la marge droite de l’application n’est plus posée · l’orbe recouvre la colonne de droite au bureau').toContain(`padding-right:${margeDroiteApplication()}`);
  });

  it('sur la page Jarvis, l’orbe n’est pas posée · elle couvrait le bouton d’envoi (bureau) et doublait le compositeur', () => {
    nav.chemin = '/jarvis';
    const html = renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    expect(html.includes('id="jv"'), 'l’orbe « Demander à Jarvis sur cette page » est posée sur /jarvis').toBe(false);
    // Le chemin interne de l'arbre Spatial (réécriture) · celui que lit la coquille au banc.
    nav.chemin = '/sp/jarvis';
    expect(renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>).includes('id="jv"'), 'l’orbe est posée sur /sp/jarvis').toBe(false);
    nav.chemin = '/jarvis/sources';
    expect(renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>).includes('id="jv"')).toBe(true);
  });

  it('sur la page Jarvis, sans orbe, l’application ne garde pas de gouttière pour elle', () => {
    nav.chemin = '/jarvis';
    expect(styleApp(renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>)), 'la gouttière de l’orbe est posée sur /jarvis, où l’orbe n’est pas · 36 px de contenu perdus').toBe('min-height:100vh');
  });

  it('sur la page Jarvis, J puis Échap rend le focus à ce qui l’avait · jamais au corps de la page', async () => {
    nav.chemin = '/jarvis';
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    const bouton = $('#brandsw')!;
    bouton.focus();
    await act(async () => { bouton.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true })); });
    // Le tiroir ouvert prend le focus (son champ) · c'est l'état à attendre avant Échap.
    await attendreEtat('le tiroir ouvert par J a pris le focus', () => { expect($('#jdraw')!.hidden, 'la touche J n’ouvre pas le tiroir sur /jarvis').toBe(false); expect(document.activeElement).not.toBe(bouton); return true; });
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
    expect($('#jdraw')!.hidden).toBe(true);
    await attendreEtat('le focus rendu au bouton qui l’avait', () => { expect(document.activeElement, 'le focus est perdu sur le corps de la page à la fermeture du tiroir').toBe(bouton); return true; });
  });
});

describe('Spatial · couches basses · aucune règle ne laisse le contenu sous le rail', () => {
  it('la réserve sous le contenu couvre la plus haute couche, et la zone sûre s’y ajoute', () => {
    // La réserve de la maquette (`.app{padding-block:12px 170px}` au téléphone) …
    expect(dansMobile(`.app{grid-template-columns:1fr;padding-block:12px ${COUCHES_BASSES.reserveMaquette}px;`), 'la réserve du bas a changé dans la feuille · relire `COUCHES_BASSES.reserveMaquette`').toBe(true);
    expect(COUCHES_BASSES.reserveMaquette).toBeGreaterThanOrEqual(HAUT_COUCHES_TELEPHONE + COUCHES_BASSES.ecart);
    // … plus la zone sûre du bas, portée par la racine (`:root{padding-bottom:env(safe-area-inset-bottom)}`).
    expect(/:root\{[^}]*padding-bottom:env\(safe-area-inset-bottom,0px\)/.test(CSS), 'la racine ne réserve plus la zone sûre du bas').toBe(true);
  });

  it('la coquille ne rogne pas cette réserve · aucun `padding-bottom` ni `padding` en ligne sur `.app`', () => {
    const s = styleApp(renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>)) ?? '';
    expect(s, 'un style en ligne remplace la réserve du bas de la maquette').not.toMatch(/(^|;)padding(-bottom|-block)?:/);
  });
});

describe('Spatial · couches basses · la marque se change au téléphone', () => {
  it('le sélecteur du rail est masqué au téléphone par la feuille (la cause)', () => {
    expect(dansMobile('.rail .logo{display:none}'), 'le logo du rail est de nouveau visible au téléphone · relire ce garde').toBe(true);
  });

  it('« Plus de modules » mène à la feuille des marques · on y choisit une marque, on y en ajoute une', async () => {
    telephone = true;
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    await cliquer($('#morebtn'), '« Plus de modules »');
    const entree = $('#sheet [data-ouvre-marques]');
    expect(entree, '« Tous les modules » ne propose pas de changer de marque · aucun chemin au téléphone').not.toBeNull();
    expect(entree!.tagName).toBe('BUTTON');
    expect(entree!.textContent).toContain('Changer de marque');
    expect(entree!.textContent, 'la marque active n’est pas nommée').toContain('Neva');
    await cliquer(entree, 'l’entrée « Changer de marque »');
    const feuille = $('#sheet')!;
    expect(feuille.hidden).toBe(false);
    expect(feuille.querySelector('strong')?.textContent).toBe('Changer de marque');
    expect([...feuille.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Neva', 'Maison Solène', 'Ajouter une marque']);
    expect(feuille.querySelector('a[aria-current="true"]')?.textContent, 'la marque active n’est pas marquée').toBe('Neva');
  });

  it('l’entrée annonce ce qu’elle ouvre (une feuille, pas un menu) et se distingue de « Marque » (la fiche)', async () => {
    telephone = true;
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    await cliquer($('#morebtn'), '« Plus de modules »');
    const entree = $('#sheet [data-ouvre-marques]')!;
    expect([entree.getAttribute('aria-haspopup'), entree.getAttribute('aria-controls')], 'l’entrée s’annonce comme un menu').toEqual(['dialog', 'sheet']);
    expect(entree.querySelector('[data-initiale-marque]')?.textContent, 'l’entrée reprend l’icône de « Marque »').toBe('N');
  });

  it('au téléphone, la feuille est bornée à l’écran et défile · 12 marques restent toutes atteignables, titre compris', async () => {
    expect(dansMobile(`.sheet{bottom:calc(${COUCHES_BASSES.sheetBas}px + env(safe-area-inset-bottom,0px))}`), 'le bas de la feuille a changé · relire `COUCHES_BASSES.sheetBas`').toBe(true);
    telephone = true;
    const douze = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, nom: `Marque numéro ${i + 1}` }));
    await monter(<Coquille donnees={{ ...DONNEES, marques: douze }}><div className="view" /></Coquille>);
    await cliquer($('#morebtn'), '« Plus de modules »');
    const borne = (quoi: string) => {
      const f = $('#sheet')!;
      expect(f.style.overflowY, `${quoi} · la feuille ne défile pas · ses premières entrées sortent par le haut`).toBe('auto');
      expect(f.style.maxHeight, `${quoi} · la feuille n’est pas bornée à l’écran`).toContain('100svh');
      expect(f.style.maxHeight).toContain(`${COUCHES_BASSES.sheetBas + COUCHES_BASSES.sheetMargeHaut}px`);
    };
    borne('« Tous les modules »');
    await cliquer($('#sheet [data-ouvre-marques]'), 'l’entrée « Changer de marque »');
    borne('les marques');
    expect($('#sheet')!.querySelectorAll('a')).toHaveLength(13);
  });

  it('la feuille garde au téléphone la marge droite du bureau (la cause) · ses mesures sont celles du noyau', () => {
    const regle = /\.sheet\{position:fixed;right:calc\((\d+)px \+ env\(safe-area-inset-right,0px\)\);[^}]*width:min\((\d+)px,calc\(100vw - (\d+)px\)\)/.exec(CSS);
    expect(regle, 'la règle `.sheet` de la feuille a changé · relire `feuilleTelephone`').not.toBeNull();
    expect(regle!.slice(1).map(Number), 'la marge droite ou la largeur de la feuille a changé · relire `COUCHES_BASSES.sheetDroiteMaquette` / `sheetLargeurMax` / `sheetRetraitLargeur`').toEqual([COUCHES_BASSES.sheetDroiteMaquette, COUCHES_BASSES.sheetLargeurMax, COUCHES_BASSES.sheetRetraitLargeur]);
  });

  it('au téléphone, « Tous les modules » et les marques s’ouvrent centrés · la feuille ne garde plus 10 px à gauche et 22 à droite', async () => {
    telephone = true;
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    await cliquer($('#morebtn'), '« Plus de modules »');
    // jsdom garde les termes · les valeurs sont résolues par la garde du noyau.
    const centree = (quoi: string) => {
      const f = $('#sheet')!;
      expect(f.hidden).toBe(false);
      // jsdom réécrit `calc()` (`-180px + 50vw`) · on lit les termes.
      const termes = (v: string) => v.match(/-?[\d.]+(?:px|vw)|safe-area-inset-[a-z]+/g)?.map((t) => t.replace(/^-/, '')).sort() ?? [];
      expect(termes(f.style.right), `${quoi} · la feuille garde la marge droite de la maquette (22 px) · 10 px à gauche, 22 à droite`).toEqual(termes(feuilleTelephone().right));
      expect(termes(f.style.width), `${quoi} · la feuille garde la largeur de la maquette (100vw - 32px) · elle ne peut pas être centrée sur les marges de l’application`).toEqual(termes(feuilleTelephone().width));
    };
    centree('« Tous les modules »');
    await cliquer($('#sheet [data-ouvre-marques]'), 'l’entrée « Changer de marque »');
    centree('les marques');
  });

  it('au bureau, la feuille des marques reste ancrée sous son bouton, à la largeur de la maquette', async () => {
    expect(styleDe(renderToStaticMarkup(<Coquille donnees={DONNEES}><div className="view" /></Coquille>), 'sheet'), 'la feuille fermée du rendu serveur porte un style').toBeNull();
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    await cliquer($('#brandsw'), 'le sélecteur de marque');
    const f = $('#sheet')!;
    expect([f.hidden, f.style.right, f.style.width], 'la feuille du bureau prend la place ou la largeur du téléphone').toEqual([false, 'auto', '']);
  });

  it('une feuille ouverte au bureau puis rouverte au téléphone reprend la place du téléphone · l’ancre du bureau ne la suit pas', async () => {
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    const bouton = $('#brandsw')!;
    vi.spyOn(bouton, 'getBoundingClientRect').mockReturnValue({ left: 33, top: 33, right: 77, bottom: 77, width: 44, height: 44, x: 33, y: 33, toJSON: () => ({}) });
    await cliquer(bouton, 'le sélecteur de marque');
    expect($('#sheet')!.style.top).toBe('85px');
    await cliquer(bouton, 'le sélecteur de marque (fermer)');
    expect($('#sheet')!.hidden).toBe(true);
    telephone = true;
    await cliquer($('#morebtn'), '« Plus de modules »');
    await cliquer($('#sheet [data-ouvre-marques]'), 'l’entrée « Changer de marque »');
    const f = $('#sheet')!;
    expect(f.querySelector('strong')?.textContent).toBe('Changer de marque');
    expect([f.style.top, f.style.left], 'la feuille du téléphone garde l’ancre du bureau · posée en haut à gauche, hors de la barre du bas').toEqual(['', '']);
    expect(f.style.overflowY).toBe('auto');
  });
});

describe('Spatial · couches basses · la cloche et le profil au téléphone (relevé G10)', () => {
  it('la feuille les pose décalés et jusque sous le rail (la cause) · ses mesures sont celles du noyau', () => {
    const regle = /\.notif\{position:fixed;top:calc\((\d+)px \+ env\(safe-area-inset-top,0px\)\);right:max\(20px,[^;]*\);width:min\(430px,calc\(100vw - (\d+)px\)\);max-height:calc\(100vh - 110px\)/.exec(CSS);
    expect(regle, 'la règle `.notif` de la feuille a changé · relire `panneauTelephone`').not.toBeNull();
    expect([Number(regle![1]), Number(regle![2])], 'le haut ou la largeur des panneaux a changé · relire `COUCHES_BASSES.panneauHaut` / `panneauRetraitLargeur`').toEqual([COUCHES_BASSES.panneauHaut, COUCHES_BASSES.panneauRetraitLargeur]);
    expect(CSS.includes(`.memenu{width:min(${COUCHES_BASSES.profilLargeurMax}px,calc(100vw - ${COUCHES_BASSES.panneauRetraitLargeur}px))}`), 'la largeur du profil a changé · relire `COUCHES_BASSES.profilLargeurMax`').toBe(true);
    expect(CSS.includes(`max-height:calc(100vh - ${COUCHES_BASSES.panneauRetraitMaquette}px)`), 'la borne de la maquette a changé · relire `COUCHES_BASSES.panneauRetraitMaquette`').toBe(true);
  });

  it('au téléphone, la cloche ouverte prend la marge de l’application et s’arrête au-dessus du rail (plancher compris) · le profil aussi', async () => {
    telephone = true;
    const { EnTete } = await import('../spatial/communs');
    await monter(<Coquille donnees={DONNEES}><EnTete titre="T" /></Coquille>);
    await cliquer($('#bell'), 'la cloche');
    // jsdom réécrit `calc()` à sa façon · on lit les termes (les valeurs sont résolues par la garde du noyau).
    const borne = (el: HTMLElement, quoi: string) => {
      expect(el.hidden).toBe(false);
      expect(el.style.right, `${quoi} garde la marge droite de la maquette · 4 px à gauche, 20 à droite`).toBe(panneauTelephone().right);
      expect(el.style.maxHeight, `${quoi} descend sous le rail · la barre de navigation est couverte`).toContain(`100svh - ${COUCHES_BASSES.panneauHaut + DEGAGEMENT_RAIL_TELEPHONE}px`);
      for (const zone of ['safe-area-inset-top', 'safe-area-inset-bottom']) expect(el.style.maxHeight, `${quoi} ignore la zone sûre (${zone})`).toContain(zone);
      expect(el.style.maxHeight, `${quoi} n’a plus de plancher · en paysage, la liste tombe à 0 px`).toContain(`${PLANCHER_PANNEAU_TELEPHONE}px`);
    };
    borne($('#notif')!, 'la cloche');
    await cliquer($('#me'), 'l’avatar');
    borne($('#memenu')!, 'le profil (même règle `.notif`)');
  });

  it('au bureau, rien ne change · la place de la maquette', async () => {
    const { EnTete } = await import('../spatial/communs');
    await monter(<Coquille donnees={DONNEES}><EnTete titre="T" /></Coquille>);
    await cliquer($('#bell'), 'la cloche');
    expect([$('#notif')!.style.right, $('#notif')!.style.maxHeight], 'la cloche du bureau est déplacée').toEqual(['', '']);
  });
});

describe('Spatial · couches basses · le bandeau d’arrivée au téléphone', () => {
  const ARRIVEE = { id: 'n1', type: 'system', title: 'Lot prêt', body: 'Le lot est prêt à relire.', href: '/adsmap/lots', read: false, createdAt: '2026-12-03T08:00:00.000Z' };
  const bandeau = () => avecSpatial(<BandeauNotification n={ARRIVEE} maintenant={new Date('2026-12-03T08:01:00.000Z')} onOuvrir={() => {}} onTout={() => {}} onFermer={() => {}} />);

  it('la feuille le pose comme la cloche, décalé (la cause) · ses mesures sont celles du noyau', () => {
    const regle = /\.nban\{position:fixed;top:calc\((\d+)px \+ env\(safe-area-inset-top,0px\)\);right:max\(20px,[^;]*\);width:min\((\d+)px,calc\(100vw - (\d+)px\)\)/.exec(CSS);
    expect(regle, 'la règle `.nban` de la feuille a changé · relire `bandeauTelephone`').not.toBeNull();
    expect(regle!.slice(1).map(Number), 'le haut ou la largeur du bandeau a changé · relire `COUCHES_BASSES.bandeauLargeurMax` / `panneauRetraitLargeur`').toEqual([COUCHES_BASSES.panneauHaut, COUCHES_BASSES.bandeauLargeurMax, COUCHES_BASSES.panneauRetraitLargeur]);
  });

  it('au téléphone, le bandeau prend la marge de l’application · il ne reste plus à 4 px à gauche et 20 à droite', async () => {
    telephone = true;
    await monter(bandeau());
    expect($('#nban')!.style.right, 'le bandeau garde la marge droite de la maquette · 4 px à gauche, 20 à droite').toBe(bandeauTelephone().right);
  });

  it('au bureau, le bandeau garde la place de la maquette · aucun style en ligne, au rendu serveur comme monté', async () => {
    expect(styleDe(renderToStaticMarkup(bandeau()), 'nban'), 'le bandeau du rendu serveur porte un style').toBeNull();
    await monter(bandeau());
    expect($('#nban')!.getAttribute('style'), 'le bandeau du bureau est déplacé').toBeNull();
  });
});

describe('Spatial · couches basses · au bureau, la feuille des marques s’ouvre sous son bouton', () => {
  it('un clic sur le sélecteur du rail ancre la feuille sous lui, alignée à gauche', async () => {
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    const bouton = $('#brandsw')!;
    vi.spyOn(bouton, 'getBoundingClientRect').mockReturnValue({ left: 33, top: 33, right: 77, bottom: 77, width: 44, height: 44, x: 33, y: 33, toJSON: () => ({}) });
    await cliquer(bouton, 'le sélecteur de marque');
    const feuille = $('#sheet')!;
    expect(feuille.hidden).toBe(false);
    expect(feuille.querySelector('strong')?.textContent).toBe('Changer de marque');
    expect([feuille.style.top, feuille.style.left], 'la feuille des marques s’ouvre loin de son bouton (bas droite de l’écran)').toEqual(['85px', '33px']);
    expect([feuille.style.right, feuille.style.bottom]).toEqual(['auto', 'auto']);
  });
});

describe('Spatial · couches basses · le compositeur de Jarvis reste au-dessus du rail au téléphone', () => {
  const T0 = '2026-10-20T10:00:00.000Z';
  const CTX = {
    utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Propriétaire' }, credits: { solde: 10, dotation: 20, illimite: false },
    nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
  } as unknown as Parameters<typeof FournisseurSpatial>[0]['value'];
  const props = () => ({ marque: { id: 'b1', nom: 'Neva' }, conversations: [], iterations: null, measuredAds: 0, kpi: encartKpiJarvis(null), cout: 'Coût annoncé avant l’envoi.', maintenant: T0 });

  let restaurerScroll: (() => void) | null = null;
  afterEach(() => { restaurerScroll?.(); restaurerScroll = null; });

  it('la tuile du fil s’arrête au-dessus du rail sur le premier écran, selon sa position dans la page', async () => {
    telephone = true;
    const scrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 120 });
    restaurerScroll = () => { if (scrollY) Object.defineProperty(window, 'scrollY', scrollY); };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      // Page déjà défilée de 120 px · le haut du fil DANS LA PAGE vaut 88 + 120 = 208.
      const haut = this.classList.contains('jchat') ? 88 : 0;
      return { left: 0, top: haut, right: 0, bottom: haut, width: 0, height: 0, x: 0, y: haut, toJSON: () => ({}) };
    });
    await monter(<FournisseurSpatial value={CTX}><Jarvis {...props()} /></FournisseurSpatial>);
    const tuile = $('.tile.jchat')!;
    const s = tuile.getAttribute('style') ?? '';
    expect(s, 'la tuile garde la hauteur de la maquette (480 px au moins) · le compositeur tombe sous la barre du bas').toContain('100svh');
    expect(s, 'le retrait ne compte pas la position du fil et le dégagement du rail').toContain(`${208 + DEGAGEMENT_RAIL_TELEPHONE}px`);
    expect(s).toContain('min-height: 300px');
    expect(tuile.querySelector('#jform button[type="submit"]'), 'le bouton Envoyer n’est plus dans la tuile').not.toBeNull();
  });

  it('au bureau, la tuile garde la hauteur de la maquette', async () => {
    await monter(<FournisseurSpatial value={CTX}><Jarvis {...props()} /></FournisseurSpatial>);
    expect($('.tile.jchat')!.getAttribute('style')).toBeNull();
  });
});

describe('Spatial · couches basses · « Tous les modules » garde ce que le rail signale (relevé G10)', () => {
  const signale = (): Donnees => ({
    ...DONNEES,
    // Les accès réels (la coquille ne les déduit des liens du rail que faute de mieux · `/brands/b1` n'ouvre pas `/brands`).
    ouverts: [...ouverts],
    espace: DONNEES.espace.map((e) => (e.cle === 'marque' ? { ...e, pastille: { classe: 'rbadge' as const, valeur: '4', libelle: '4 étapes à compléter' } } : e)),
    aImporter: { valeur: '1', href: '/adsmap/import?lot=l1', titre: 'À importer', libelle: 'Lot #3 · attend ses mesures', sous: 'Mesures du lot #3' },
  });

  it('au téléphone, la feuille porte les lots à importer et le compteur de Marque · dits en mots, dessinés en pastille', async () => {
    telephone = true;
    await monter(<Coquille donnees={signale()}><div className="view" /></Coquille>);
    await cliquer($('#morebtn'), '« Plus de modules »');
    const liens = [...document.querySelectorAll<HTMLAnchorElement>('#sheet a')];
    expect(liens.map((a) => a.getAttribute('href')), 'les lots à importer n’ont plus de chemin au téléphone').toEqual(['/adsmap/import?lot=l1', '/veille/formats', '/assets', '/brands/b1', '/settings']);
    const importer = liens[0]!;
    expect(importer.getAttribute('aria-label'), 'le lien ne dit pas ce qui attend').toBe('À importer · Lot #3 · attend ses mesures');
    expect(importer.querySelector('[data-pastille-module]')?.textContent).toBe('1');
    const fiche = liens.find((a) => a.getAttribute('href') === '/brands/b1')!;
    expect(fiche.getAttribute('aria-label'), 'le compteur de Marque disparaît au téléphone').toBe('Marque · 4 étapes à compléter');
    expect(fiche.querySelector('.rbadge[data-pastille-module]')?.textContent).toBe('4');
    expect(document.querySelectorAll('#sheet [data-pastille-module]'), 'une pastille posée sur un module sans signal').toHaveLength(2);
  });

  it('sans signal, la feuille reste celle de la maquette · ni pastille ni nom réécrit', async () => {
    telephone = true;
    await monter(<Coquille donnees={DONNEES}><div className="view" /></Coquille>);
    await cliquer($('#morebtn'), '« Plus de modules »');
    expect(document.querySelectorAll('#sheet [data-pastille-module], #sheet a[aria-label]')).toHaveLength(0);
  });
});

/**
 * « Tous les modules » au téléphone · aucune pastille sans signal. Relevé au
 * banc (main 52aab636, Playwright, 390 × 844 et 360 × 740) · sans marque active
 * (connexion fraîche, le cookie de marque n'est posé qu'au premier choix),
 * l'entrée « Changer de marque » portait un disque « ? » sur le dégradé
 * rose-orangé de l'accent, `aria-hidden` · une pastille d'alerte qui ne
 * signalait rien. Un nom vide dessinait un disque vide.
 *
 * RÉSULTAT lu sur la coquille montée, feuille ouverte · chaque disque ou
 * compteur de la feuille porte un vrai texte (une initiale, un nombre), jamais
 * « ? » ni rien ; l'absence de marque est dite en mots dans l'entrée.
 */
describe('Spatial · couches basses · « Tous les modules » ne montre aucune pastille sans signal', () => {
  /** Les disques et compteurs de la feuille · un `span` rond (rayon 50 %) ou un compteur du rail (`rbadge`). */
  const pastilles = () => [...document.querySelectorAll<HTMLElement>('#sheet span')].filter((s) => s.style.borderRadius === '50%' || s.classList.contains('rbadge'));
  const ouvrir = async (marque: Donnees['marque']) => {
    telephone = true;
    await monter(<Coquille donnees={{ ...DONNEES, marque }}><div className="view" /></Coquille>);
    await cliquer($('#morebtn'), '« Plus de modules »');
    return $('#sheet [data-ouvre-marques]')!;
  };

  for (const [quoi, marque] of [['sans marque active', null], ['marque au nom vide', { id: 'b0', nom: '  ', logoUrl: null, imageUrl: null }]] as const) {
    it(`${quoi} · ni « ? » ni disque vide, et l’absence est dite en mots`, async () => {
      const entree = await ouvrir(marque);
      for (const p of pastilles()) {
        const t = (p.textContent ?? '').trim();
        expect(t, `une pastille sans signal dans « Tous les modules » · ${p.outerHTML.slice(0, 120)}`).not.toBe('');
        expect(t, `une pastille « ? » dans « Tous les modules » · elle ne signale rien · ${p.outerHTML.slice(0, 120)}`).not.toBe('?');
      }
      expect(entree.querySelector('[data-initiale-marque]'), 'le disque de l’initiale est dessiné sans marque').toBeNull();
      expect(entree.textContent, 'l’entrée ne dit pas qu’aucune marque n’est active').toBe('Changer de marqueAucune marque active');
      expect(nomAccessible(entree), 'un lecteur d’écran n’entend pas qu’aucune marque n’est active').toBe('Changer de marqueAucune marque active');
    });
  }

  it('avec une marque active · l’initiale reste, le nom est dit, le compteur du rail aussi', async () => {
    const entree = await ouvrir(DONNEES.marque);
    expect(entree.querySelector('[data-initiale-marque]')?.textContent).toBe('N');
    expect(entree.textContent).toBe('NChanger de marqueNeva');
    expect(nomAccessible(entree), 'l’initiale décorative est lue, ou le nom de la marque ne l’est pas').toBe('Changer de marqueNeva');
    for (const p of pastilles()) expect((p.textContent ?? '').trim(), p.outerHTML.slice(0, 120)).not.toMatch(/^\??$/);
  });
});
