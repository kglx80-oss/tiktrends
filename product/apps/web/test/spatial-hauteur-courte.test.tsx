// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  COUCHES_BASSES, MEDIA_ECRAN_COURT, ecranCourt, entreesRail, entreesRailEspace,
} from '@tiktrends/core';

/**
 * Spatial · le téléphone en PAYSAGE, coquille MONTÉE (`hauteur-courte`, noyau).
 *
 * jsdom ne met rien en page · l'écran est simulé par `matchMedia` (la seule
 * chose que la coquille lit), et la GÉOMÉTRIE se calcule sur les styles en
 * ligne effectivement posés (px, zone sûre nulle) et les valeurs de la feuille
 * au téléphone (`COUCHES_BASSES`) · où est le rail, où commence et finit la
 * colonne de contenu, où est l'orbe. Trois écrans ·
 *  · 667 × 375 (paysage) · le rail ne coupe plus la colonne (il est à côté),
 *    l'orbe est dans sa gouttière, à 14 px du bas, l'en-tête tient sur une rangée ;
 *  · 390 × 844 (portrait) et 1440 × 900 (bureau) · RIEN ne change · aucun style
 *    en ligne de plus, l'orbe garde sa valeur d'avant.
 *
 * Main (6cb383ab) · en paysage, aucun style · le rail en barre du bas coupe la
 * colonne à 80 px du bas, l'orbe est posée à 90 px du bas, sur le contenu.
 */

const h = vi.hoisted(() => ({ chemin: '/dashboard', ecran: { largeur: 667, hauteur: 375 } }));
vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
vi.mock('next/navigation', () => ({ usePathname: () => h.chemin, useRouter: () => ({ push: () => {}, refresh: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: async () => {} }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: async () => ({ items: [], unread: 0 }), markAllNotificationsRead: async () => {}, markNotificationRead: async () => {} }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: async () => ({ ok: true, projets: [] }) }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: async () => ({ thread: null }) }));
vi.mock('../app/actions/onboarding', () => ({ saveOnboardingAction: async () => ({ ok: true }) }));
vi.mock('../app/actions/connections', () => ({ getConnectionState: async () => null }));
vi.mock('../app/actions/drive', () => ({ getDriveState: async () => ({ available: false, connected: false, folderName: null }) }));
vi.mock('../app/actions/stripe', () => ({ createCheckoutAction: async () => {} }));

const { Coquille } = await import('../spatial/coquille/Coquille');
const { EnTete } = await import('../spatial/communs');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** `matchMedia` d'un écran donné · les seules requêtes que la coquille pose. */
function simulerEcran(largeur: number, hauteur: number) {
  h.ecran = { largeur, hauteur };
  window.matchMedia = ((q: string) => ({
    matches: q === MEDIA_ECRAN_COURT ? ecranCourt({ largeur, hauteur }) : q === '(max-width: 760px)' ? largeur <= 760 : false,
    media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function donnees() {
  const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings', '/team', '/billing']);
  const marque = { id: 'b1', nom: 'Neva' };
  return {
    entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
    marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }],
    peutGererMarques: true, admin: true, passer: null, railOuvert: true,
    utilisateur: { nom: 'Alex', initiales: 'AA', email: 'a@x.fr', role: 'Admin' }, espaceNom: 'GLX', credits: { solde: 10, dotation: 100, illimite: false },
    nonLues: 0, deconnexion: async () => {}, ouverts: [...ouverts], jarvis: true, demarrage: null,
  };
}

let racine: Root | null = null;
let hote: HTMLElement | null = null;
afterEach(() => { act(() => racine?.unmount()); hote?.remove(); racine = null; hote = null; });

async function monter() {
  hote = document.createElement('div');
  document.body.appendChild(hote);
  racine = createRoot(hote);
  await act(async () => {
    racine!.render(<Coquille donnees={donnees()}><div className="view"><EnTete titre="Bonjour Alex" sous="Vendredi 4 décembre · Neva" /></div></Coquille>);
  });
  return {
    app: hote.querySelector<HTMLElement>('.app')!, rail: hote.querySelector<HTMLElement>('nav.rail')!,
    orbe: hote.querySelector<HTMLElement>('#jv')!, orn: hote.querySelector<HTMLElement>('#orn')!, entete: hote.querySelector<HTMLElement>('header.top')!,
    fenetre: hote.querySelector<HTMLElement>('#win')!,
  };
}

/** Une longueur en ligne `calc(Npx + env(…))` lue à zone sûre nulle · `null` si elle n'est pas de cette forme. */
function px(v: string): number | null {
  if (!v) return null;
  const sansSure = v.replace(/\s*[-+]\s*env\([^)]*\)/g, '');
  const m = /^(?:calc\()?\s*(-?[\d.]+)px\s*\)?$/.exec(sansSure.trim());
  return m ? Number(m[1]) : null;
}

const C = COUCHES_BASSES;
const FENETRE = 16; // `.win{padding:20px 16px 26px}` au téléphone

describe('Spatial · coquille en paysage simulé (667 × 375) · les couches se replient', () => {
  it('le rail passe sur le côté · il ne coupe plus la colonne de contenu', async () => {
    simulerEcran(667, 375);
    const { app, rail } = await monter();
    expect(rail.style.flexDirection, 'le rail doit passer en colonne (sur le côté)').toBe('column');
    // Le rail · `left:12px` (feuille), sa largeur = l'épaisseur de la barre du bas (66 px).
    const railDroite = C.appMargeTelephone + C.railHauteur;
    const colonneGauche = (px(app.style.paddingLeft) ?? C.appMargeTelephone) + FENETRE;
    expect(colonneGauche, `la colonne commence à ${colonneGauche} px, sous le rail (jusqu’à ${railDroite} px)`).toBeGreaterThanOrEqual(railDroite + C.ecart);
    // En haut, et jamais plus haut que l'écran.
    expect(px(rail.style.top), 'le rail part du haut, à la marge de l’application').toBe(C.appMargeTelephone);
    expect(rail.style.overflowY).toBe('auto');
  });

  it('l’orbe redescend dans le coin, dans sa gouttière · la barre d’action redescend à la place du rail', async () => {
    simulerEcran(667, 375);
    const { app, orbe, orn } = await monter();
    const bas = px(orbe.style.bottom);
    expect(bas, `l’orbe est à ${orbe.style.bottom} du bas · à mi-hauteur sur un écran de 375 px`).toBe(C.railBas);
    const haut = 375 - (bas ?? 0) - C.orbeTelephone;
    expect(haut, 'l’orbe doit rester dans le dernier quart de l’écran').toBeGreaterThan(375 * 0.75);
    // `body .jv{right:14px}` au téléphone · la colonne de contenu s'arrête un écart avant l'orbe.
    const colonneDroite = 667 - (px(app.style.paddingRight) ?? C.appMargeTelephone) - FENETRE;
    expect(colonneDroite, `la colonne finit à ${colonneDroite} px, l’orbe commence à ${667 - 14 - C.orbeTelephone}`).toBeLessThanOrEqual(667 - 14 - C.orbeTelephone - C.ecart);
    expect(px(orn.style.bottom), 'la barre d’action quitte ses 86 px').toBe(C.railBas);
    // `.orn{translate:-50% 0}` · centrée sur `left` ; à sa largeur maximale, son bord gauche reste à droite du rail.
    const centre = /^calc\(50% \+ ([\d.]+)px\)$/.exec(orn.style.left);
    const largeurMax = /^calc\(100vw - ([\d.]+)px\)$/.exec(orn.style.maxWidth);
    expect(centre && largeurMax, `barre d’action · left ${orn.style.left}, max-width ${orn.style.maxWidth}`).toBeTruthy();
    const bordGauche = 667 / 2 + Number(centre![1]) - (667 - Number(largeurMax![1])) / 2;
    expect(bordGauche, 'la barre d’action la plus large passe sur le rail').toBeGreaterThanOrEqual(C.appMargeTelephone + C.railHauteur + C.ecart);
  });

  it('la réserve sous le contenu ne compte plus que la barre d’action (la feuille en gardait 170 px)', async () => {
    simulerEcran(667, 375);
    const { app } = await monter();
    const reserve = px(app.style.paddingBottom);
    expect(reserve).not.toBeNull();
    expect(reserve!).toBeGreaterThanOrEqual(C.railBas + C.ornHauteur);
    expect(reserve!).toBeLessThan(C.reserveMaquette);
  });

  it('l’en-tête tient sur la hauteur de ses outils · titre et sous-titre empilés, outils sur les deux rangées', async () => {
    simulerEcran(667, 375);
    const { entete } = await monter();
    const h1 = entete.querySelector('h1')!, sous = entete.querySelector('small')!, outils = entete.querySelector<HTMLElement>('.tools')!;
    expect(entete.style.display).toBe('grid');
    expect([h1.style.gridColumn, h1.style.gridRow, sous.style.gridColumn, sous.style.gridRow]).toEqual(['1', '1', '1', '2']);
    expect(outils.style.gridRow.replace(/\s/g, ''), 'les outils doivent couvrir les deux rangées (une seule hauteur d’en-tête)').toBe('1/span2');
    expect(parseFloat(h1.style.fontSize)).toBeLessThan(25);
  });

  it('la fenêtre ramène sa marge haute à celle de l’application (12 px au lieu de 20)', async () => {
    simulerEcran(667, 375);
    const { fenetre } = await monter();
    expect(px(fenetre.style.paddingTop)).toBe(C.appMargeTelephone);
  });

  it('740 × 360 · même repli', async () => {
    simulerEcran(740, 360);
    const { rail, orbe } = await monter();
    expect(rail.style.flexDirection).toBe('column');
    expect(px(orbe.style.bottom)).toBe(C.railBas);
  });
});

describe('Spatial · portrait et bureau · RIEN ne change', () => {
  for (const [largeur, hauteur] of [[390, 844], [360, 740], [1440, 900], [1280, 800]] as const) {
    it(`${largeur} × ${hauteur} · ni rail, ni application, ni en-tête court · l’orbe garde sa valeur`, async () => {
      simulerEcran(largeur, hauteur);
      const { app, rail, orbe, orn, entete, fenetre } = await monter();
      expect(rail.getAttribute('style'), 'aucun style en ligne sur le rail').toBeNull();
      expect(orn.getAttribute('style')).toBeNull();
      expect(fenetre.getAttribute('style'), 'aucun style en ligne sur la fenêtre').toBeNull();
      expect(app.style.paddingLeft).toBe('');
      expect(app.style.paddingBottom).toBe('');
      expect(orbe.style.bottom, 'l’orbe garde `basOrbe()` (téléphone au-dessus du rail, bureau dans le coin)').toMatch(/^calc\(clamp\(/);
      expect(entete.querySelector<HTMLElement>('.tools')!.style.gridRow).not.toMatch(/span/);
    });
  }
});
