// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { attendreEtat, pasDansAct, SONDAGES_ABSENCE } from './helpers/attendre-etat';
import {
  COUCHES_BASSES, ECART_ENTREES_RAIL, ENTREE_RAIL_PX, MEDIA_ECRAN_COURT, ecranCourt, entreesRail, entreesRailEspace,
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
// Trois notifications non lues, avec lien · la dernière porte ses actions (marquer lue, ouvrir).
const NOTIFS = ['a', 'b', 'c'].map((id, i) => ({ id, type: 'lot', title: `Lot #${i + 1} prêt`, body: 'Le verdict est tombé.', href: `/adsmap/lots/${id}`, read: false, createdAt: new Date(Date.now() - i * 60_000).toISOString() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: async () => ({ items: NOTIFS, unread: NOTIFS.length }), markAllNotificationsRead: async () => {}, markNotificationRead: async () => {} }));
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
/** Les abonnés aux requêtes média (`useSyncExternalStore`) · prévenus à une rotation simulée. */
const abonnesMedia = new Set<() => void>();
function simulerEcran(largeur: number, hauteur: number) {
  h.ecran = { largeur, hauteur };
  window.matchMedia = ((q: string) => ({
    matches: q === MEDIA_ECRAN_COURT ? ecranCourt({ largeur, hauteur }) : q === '(max-width: 760px)' ? largeur <= 760 : false,
    media: q, onchange: null, addEventListener: (_t: string, f: () => void) => { abonnesMedia.add(f); }, removeEventListener: (_t: string, f: () => void) => { abonnesMedia.delete(f); },
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}
/** Une rotation · le nouvel écran, puis les abonnés prévenus (comme `change`). */
async function tourner(largeur: number, hauteur: number) {
  simulerEcran(largeur, hauteur);
  await act(async () => { for (const f of [...abonnesMedia]) f(); });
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
    racine!.render(<Coquille donnees={donnees()}><div className="view"><EnTete titre="Bonjour Alex" sous="Vendredi 4 décembre · Neva" /><input id="champ-page" aria-label="Un champ de la page" /></div></Coquille>);
  });
  return {
    app: hote.querySelector<HTMLElement>('.app')!, rail: hote.querySelector<HTMLElement>('nav.rail')!,
    orbe: hote.querySelector<HTMLElement>('#jv')!, orn: hote.querySelector<HTMLElement>('#orn')!, entete: hote.querySelector<HTMLElement>('header.top')!,
    fenetre: hote.querySelector<HTMLElement>('#win')!,
    notif: hote.querySelector<HTMLElement>('#notif')!, profil: hote.querySelector<HTMLElement>('#memenu')!, feuille: hote.querySelector<HTMLElement>('#sheet')!,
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

/**
 * Une longueur CSS résolue comme le navigateur, zone sûre à 0 · `calc`, `max`,
 * `min`, sommes et différences, `px`, `vh`, `svh` (barres du navigateur
 * affichées · plus petit que `vh`).
 */
function resoudre(css: string, ecran: { vh: number; svh: number }): number {
  const decouper = (t: string) => { const out: string[] = []; let p = 0, d = 0; for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === '(') p++; else if (c === ')') p--; else if (c === ',' && p === 0) { out.push(t.slice(d, i)); d = i + 1; } } out.push(t.slice(d)); return out; };
  const val = (t: string): number => {
    const e = t.trim();
    let p = 0, op = -1;
    for (let i = 0; i < e.length; i++) { const c = e[i]; if (c === '(') p++; else if (c === ')') p--; else if (p === 0 && (e.startsWith(' + ', i) || e.startsWith(' - ', i))) op = i; }
    if (op >= 0) return e[op + 1] === '+' ? val(e.slice(0, op)) + val(e.slice(op + 3)) : val(e.slice(0, op)) - val(e.slice(op + 3));
    if (/^calc\(/.test(e)) return val(e.slice(5, -1));
    if (/^\(/.test(e)) return val(e.slice(1, -1));
    if (/^max\(/.test(e)) return Math.max(...decouper(e.slice(4, -1)).map(val));
    if (/^min\(/.test(e)) return Math.min(...decouper(e.slice(4, -1)).map(val));
    if (/^env\(/.test(e)) return 0;
    if (/^-?[\d.]+svh$/.test(e)) return (parseFloat(e) * ecran.svh) / 100;
    if (/^-?[\d.]+vh$/.test(e)) return (parseFloat(e) * ecran.vh) / 100;
    if (/^-?[\d.]+px$/.test(e)) return parseFloat(e);
    throw new Error(`valeur non résolue · ${e}`);
  };
  return val(css);
}
const FENETRE = 16; // `.win{padding:20px 16px 26px}` au téléphone

describe('Spatial · coquille en paysage simulé (667 × 375) · les couches se replient', () => {
  it('le rail passe sur le côté · il ne coupe plus la colonne de contenu', async () => {
    simulerEcran(667, 375);
    const { app, rail } = await monter();
    expect(rail.style.display, 'le rail doit passer en colonne (une grille d’une colonne, sur le côté)').toBe('grid');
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
    expect(rail.style.display).toBe('grid');
    expect(px(orbe.style.bottom)).toBe(C.railBas);
  });
});

describe('Spatial · paysage, barres du navigateur affichées (100svh = 280) · le rail défile, ses boutons gardent 44 px', () => {
  it('compte admin (Tour de contrôle) · aucune entrée ne peut rétrécir sous 44 px, « Plus de modules » reste au bout du défilement', async () => {
    simulerEcran(667, 375);
    const { rail } = await monter();
    expect(rail.querySelector('#radmin'), 'le compte admin porte la Tour de contrôle').toBeTruthy();
    // Les enfants que la feuille montre au téléphone · ni `.more-only`, ni `.railtg`, `.rup`, `.rspacer`, `.sepr` ; la rangée de marque masquée en ligne.
    const masque = (e: HTMLElement) => e.matches('.more-only, .railtg, .rup, .rspacer, .sepr') || e.style.display === 'none';
    const enfants = [...rail.children].filter((e): e is HTMLElement => e instanceof HTMLElement && !masque(e));
    const hauteurs = enfants.map((e) => (e.id === 'morebtn' ? 48 : ENTREE_RAIL_PX));
    expect(enfants.at(-1)?.id, '« Plus de modules » ferme le rail').toBe('morebtn');
    const disponible = resoudre(rail.style.maxHeight, { vh: 280, svh: 280 }) - 2 * 8 - 2;
    const demande = hauteurs.reduce((a, b) => a + b, 0) + ECART_ENTREES_RAIL * (hauteurs.length - 1);
    expect(demande, `le rail admin (${demande} px) dépasse l’écran (${disponible} px) · le cas à garder`).toBeGreaterThan(disponible);
    // Grille à rangées `max-content` · chaque entrée garde sa hauteur, le rail défile. Colonne flexible · chaque enfant
    // sans `flex-shrink:0` rétrécit en proportion (la feuille ne le protège qu'au bureau).
    const grille = rail.style.display === 'grid' && rail.style.gridAutoRows === 'max-content';
    const plusPetite = grille || enfants.every((e) => e.style.flexShrink === '0')
      ? Math.min(...hauteurs)
      : Math.min(...hauteurs.map((h) => h - ((demande - disponible) * h) / hauteurs.reduce((a, b) => a + b, 0)));
    expect(plusPetite, `une entrée du rail tombe à ${plusPetite.toFixed(1)} px (cible tactile 44)`).toBeGreaterThanOrEqual(ENTREE_RAIL_PX);
    expect(rail.style.overflowY, 'le rail doit défiler pour atteindre « Plus de modules »').toBe('auto');
  });
});

/**
 * Atteignable par défilement · le panneau défile (`overflow-y:auto`) et rien,
 * entre lui et l'élément, n'est un défilement écrasable · `.nlist`
 * (`overflow-y:auto` dans la feuille) dans un panneau en colonne flexible
 * (`.notif{display:flex}`) rétrécit jusqu'à zéro sous le châssis · son contenu
 * ne s'atteint plus. Une grille à rangées `max-content` le garde entier.
 */
function atteignable(panneau: HTMLElement, el: Element): string | null {
  if (!/^(auto|scroll)$/.test(panneau.style.overflowY) && !panneau.matches('.memenu')) return 'le panneau ne défile pas';
  const rangeesFixes = panneau.style.display === 'grid' && panneau.style.gridAutoRows === 'max-content';
  for (let e = el.parentElement; e && e !== panneau; e = e.parentElement) {
    if (e.matches('.nlist') && !rangeesFixes) return 'la liste (.nlist) défile seule dans une colonne flexible · écrasée sous le châssis';
  }
  return null;
}

describe('Spatial · paysage, barres affichées (100svh = 290) · cloche, profil et « Tous les modules » tiennent dans l’écran VISIBLE, tout s’y atteint', () => {
  for (const [largeur, hauteur] of [[667, 375], [740, 360]] as const) {
    it(`${largeur} × ${hauteur} · bornés par 100svh, la dernière notification et « Se déconnecter » atteignables`, async () => {
      simulerEcran(largeur, hauteur);
      const { notif, profil, feuille } = await monter();
      const ecran = { vh: hauteur, svh: 290 };
      for (const [nom, p, bouton] of [['cloche', notif, '#bell'], ['profil', profil, '#me']] as const) {
        const haut = resoudre(p.style.top, ecran), max = resoudre(p.style.maxHeight, ecran);
        expect(haut + max, `${nom} · le panneau descend à ${haut + max} px, l’écran visible s’arrête à ${ecran.svh}`).toBeLessThanOrEqual(ecran.svh);
        await act(async () => { hote!.querySelector<HTMLElement>(bouton)!.click(); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        const commandes = [...p.querySelectorAll('a[href], button')];
        expect(commandes.length, `${nom} · le panneau ouvert porte ses commandes`).toBeGreaterThan(0);
        const derniere = commandes.at(-1)!;
        if (nom === 'profil') expect(derniere.textContent).toMatch(/déconnecter/i);
        if (nom === 'cloche') expect(derniere.closest('.nlist'), 'la dernière commande de la cloche est celle de la dernière notification').toBeTruthy();
        expect(atteignable(p, derniere), `${nom} · « ${derniere.textContent?.trim() || derniere.getAttribute('aria-label')} »`).toBeNull();
        await act(async () => { hote!.querySelector<HTMLElement>(bouton)!.click(); });
      }
      // « Tous les modules » · ancrée au bas de l'écran visible, elle défile (`feuilleTelephone`).
      const bas = resoudre(feuille.style.bottom, ecran), maxF = resoudre(feuille.style.maxHeight, ecran);
      expect(bas + maxF, `« Tous les modules » monte jusqu’à ${bas + maxF} px du bas, l’écran visible en fait ${ecran.svh}`).toBeLessThanOrEqual(ecran.svh);
      expect(feuille.style.overflowY).toBe('auto');
    });
  }
});

/** Ouvre un panneau de l'en-tête comme au doigt ou au clavier · le déclencheur a le focus, puis le clic. */
async function ouvrir(bouton: '#bell' | '#me', { focus = true }: { focus?: boolean } = {}) {
  const b = hote!.querySelector<HTMLElement>(bouton)!;
  // `focus: false` · le toucher d'iOS Safari · le bouton touché ne reçoit PAS le focus.
  await act(async () => { if (focus) b.focus(); else (document.activeElement as HTMLElement | null)?.blur(); b.click(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
/** L'état attendu après un geste · sondé dans `act`, jamais une durée. */
const attendreQue = (condition: string, sonde: () => unknown) => attendreEtat(condition, sonde, { pas: pasDansAct });
/** Une ABSENCE · l'état doit tenir toute la fenêtre mesurée (`SONDAGES_ABSENCE`). */
const rienNeBouge = (condition: string, sonde: () => unknown) => attendreEtat(condition, sonde, { pas: pasDansAct, stabilite: SONDAGES_ABSENCE, echecImmediat: true });

describe('Spatial · écran court · le panneau couvre son déclencheur · on peut le fermer, et le focus n’en sort pas vers ce qu’il cache', () => {
  for (const [bouton, id, nom] of [['#bell', 'notif', 'notifs'], ['#me', 'memenu', 'profil']] as const) {
    it(`${id} · un bouton « Fermer » de 44 px dans l’en-tête · il ferme et rend le focus à ${bouton}`, async () => {
      simulerEcran(667, 375);
      await monter();
      await ouvrir(bouton);
      const panneau = document.getElementById(id)!;
      expect(panneau.hidden, `${id} ouvert`).toBe(false);
      const fermer = panneau.querySelector<HTMLButtonElement>(`header.nhd > button[data-fermer-panneau="${nom}"]`);
      expect(fermer, `${id} · aucun bouton « Fermer » dans l’en-tête du panneau`).toBeTruthy();
      expect(fermer!.getAttribute('aria-label')).toMatch(/^Fermer /);
      expect([px(fermer!.style.width), px(fermer!.style.height)], 'cible tactile de 44 px').toEqual([44, 44]);
      await act(async () => { fermer!.click(); });
      await attendreQue('le panneau fermé, le focus au déclencheur', () => panneau.hidden && document.activeElement === hote!.querySelector(bouton));
      expect(panneau.hidden, `${id} · le bouton n’a pas fermé le panneau`).toBe(true);
      expect(document.activeElement, 'le focus revient au déclencheur').toBe(hote!.querySelector(bouton));
    });

    it(`${id} · le focus qui sort du panneau le ferme et revient à ${bouton} · dans le panneau, rien ne bouge`, async () => {
      simulerEcran(740, 360);
      await monter();
      await ouvrir(bouton);
      const panneau = document.getElementById(id)!;
      const dedans = panneau.querySelector<HTMLElement>('a[href], button')!;
      await act(async () => { dedans.focus(); });
      await rienNeBouge('le panneau reste ouvert', () => !panneau.hidden);
      expect(panneau.hidden, 'un focus DANS le panneau ne le ferme pas').toBe(false);
      // Une tabulation au-delà de la dernière commande · le focus sort d'abord SANS cible (la barre du
      // navigateur, le document), puis entre sous le panneau (la recherche de l'en-tête).
      await act(async () => { (document.activeElement as HTMLElement | null)?.blur(); });
      await rienNeBouge('une sortie sans cible ne ferme rien', () => !panneau.hidden);
      await act(async () => { hote!.querySelector<HTMLElement>('#srch')!.focus(); });
      await attendreQue('le panneau fermé, le focus au déclencheur', () => panneau.hidden && document.activeElement === hote!.querySelector(bouton));
      expect(panneau.hidden, `${id} · le focus est parti sous le panneau, il est resté ouvert`).toBe(true);
      expect(document.activeElement, 'le focus revient au déclencheur').toBe(hote!.querySelector(bouton));
    });

    it(`${id} · ouvert au toucher SANS focus (iOS Safari) · « Fermer » rend quand même le focus à ${bouton}`, async () => {
      simulerEcran(667, 375);
      await monter();
      await ouvrir(bouton, { focus: false });
      const panneau = document.getElementById(id)!;
      expect(panneau.hidden).toBe(false);
      await act(async () => { panneau.querySelector<HTMLButtonElement>(`button[data-fermer-panneau="${nom}"]`)!.click(); });
      await attendreQue('le panneau fermé, le focus au déclencheur', () => panneau.hidden && document.activeElement === hote!.querySelector(bouton));
      expect(document.activeElement, 'le focus doit revenir au déclencheur, même sans focus à l’ouverture').toBe(hote!.querySelector(bouton));
    });

    it(`${id} · un toucher sur un champ de la page · le panneau se ferme, le focus RESTE dans le champ`, async () => {
      simulerEcran(667, 375);
      await monter();
      await ouvrir(bouton);
      const panneau = document.getElementById(id)!;
      const champ = hote!.querySelector<HTMLInputElement>('#champ-page')!;
      // L'ordre du navigateur · `mousedown`, puis le focus · dans le même tour (aucun effet ne s'intercale).
      await act(async () => { champ.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); champ.focus(); });
      await attendreQue('le panneau fermé', () => panneau.hidden);
      await rienNeBouge('le focus reste dans le champ touché', () => document.activeElement === champ);
    });

    it(`${id} · rotation paysage → portrait avec le focus sur « Fermer » · le focus revient au panneau, pas à body`, async () => {
      simulerEcran(667, 375);
      await monter();
      await ouvrir(bouton);
      const panneau = document.getElementById(id)!;
      await act(async () => { panneau.querySelector<HTMLButtonElement>(`button[data-fermer-panneau="${nom}"]`)!.focus(); });
      await tourner(390, 844);
      expect(panneau.querySelector('[data-fermer-panneau]'), 'en portrait, plus de bouton').toBeNull();
      expect(panneau.hidden, 'le panneau reste ouvert').toBe(false);
      await attendreQue('le focus au panneau', () => document.activeElement === panneau);
    });
  }

  for (const [largeur, hauteur] of [[390, 844], [1440, 900]] as const) {
    it(`${largeur} × ${hauteur} · ni bouton « Fermer », ni fermeture au focus sortant (déclencheur visible)`, async () => {
      simulerEcran(largeur, hauteur);
      await monter();
      await ouvrir('#bell');
      const panneau = document.getElementById('notif')!;
      expect(panneau.querySelector('[data-fermer-panneau]')).toBeNull();
      await act(async () => { hote!.querySelector<HTMLElement>('#srch')!.focus(); });
      await rienNeBouge('le panneau reste ouvert', () => !panneau.hidden);
      expect(panneau.hidden, 'le comportement d’avant · le panneau reste ouvert').toBe(false);
    });
  }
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
