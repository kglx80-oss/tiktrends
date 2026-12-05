// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DETTE_ENCRE_ACCENT, ENCRE_SUR_CORAIL, SECTIONS_AU_CORAIL, SECTIONS_SPATIALES, SEUILS_CONTRASTE,
  contrasteCouleurs, entreesRail, entreesRailEspace, palettesDepuisCss, type SectionSpatiale,
} from '@tiktrends/core';

/**
 * Spatial · l'encre sur le CORAIL, au RÉSULTAT (`encre-corail`, noyau).
 *
 * Le contraste se calcule sur les couleurs que le navigateur PEINT · on relit
 * les feuilles livrées (`spatial.css`, `spatial-clair.css`), on rend le layout
 * racine (`renderToString`) pour lire le style en ligne de `<body>`, on monte
 * la coquille pour suivre la section, et on résout la cascade de `--on`,
 * `--acc`, `--acc2` comme le navigateur (style en ligne > `body[data-sec]` >
 * `:root`). Le texte est mesuré aux DEUX arrêts du dégradé (le pire compte).
 * Les quatre palettes Spatial · sombre et clair, chacune avec et sans ADMIN+.
 *
 * Main (6cb383ab) · blanc sur le corail · 3,62 et 2,35 (banc au pixel · 3,00
 * sur l'onglet « Accueil » et « Voir les lots à conclure »), initiale du logo
 * de marque idem, « Validé » de la pastille persona active à 1,84.
 */

const WEB = join(__dirname, '..');
const CSS_SOMBRE = readFileSync(join(WEB, 'spatial/spatial.css'), 'utf8');
const CSS_CLAIR = readFileSync(join(WEB, 'spatial/spatial-clair.css'), 'utf8');
const TOKENS = readFileSync(join(WEB, '../../packages/ui/tokens.css'), 'utf8');
const TEXTE = SEUILS_CONTRASTE.texte;

/* ───────────────────────── la cascade, lue dans les feuilles ───────────────────────── */

type Vars = Record<string, string>;
const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** Les déclarations `--x:v` des règles (de premier niveau ou non) dont un sélecteur vaut exactement `sel`. */
function varsDe(css: string, sel: string): Vars {
  const out: Vars = {};
  for (const m of sansCommentaires(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1]!.split(',').map((s) => s.replace(/\s+/g, ' ').trim()).includes(sel)) continue;
    for (const d of m[2]!.matchAll(/--([\w-]+)\s*:\s*([^;}]+)/g)) out[d[1]!] = d[2]!.trim();
  }
  return out;
}
/** Le dernier `background` / `color` d'un sélecteur exact · la règle qui gagne à spécificité égale. */
function dernier(css: string, sel: string, prop: 'background' | 'color'): string | null {
  let v: string | null = null;
  for (const m of sansCommentaires(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1]!.split(',').map((s) => s.replace(/\s+/g, ' ').trim()).includes(sel)) continue;
    for (const d of m[2]!.matchAll(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;}]+)`, 'g'))) v = d[1]!.trim();
  }
  return v;
}
const arrets = (fond: string) => [...fond.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((x) => x[0]);
/** Le pire rapport d'un texte sur un dégradé (ou un aplat). */
const pire = (texte: string, fonds: string[]) => Math.min(...fonds.map((f) => contrasteCouleurs(texte, f)));
/** Une couleur lue sur un style (jsdom la rend en `rgb(…)`) · en `#rrggbb`. */
const hexDe = (c: string) => (/^rgb/.test(c) ? `#${c.match(/\d+/g)!.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : c);

type Theme = 'sombre' | 'clair';
const CLAIR = 'html[data-theme="clair"]';
/** Les variables d'accent effectives d'une section, style en ligne de `<body>` compris. */
function accent(theme: Theme, section: SectionSpatiale, enLigne: Vars): { acc: string; acc2: string; on: string } {
  const v: Vars = { ...varsDe(CSS_SOMBRE, ':root'), ...varsDe(CSS_SOMBRE, `body[data-sec=${section}]`) };
  if (theme === 'clair') Object.assign(v, varsDe(CSS_CLAIR, `${CLAIR}`), varsDe(CSS_CLAIR, `${CLAIR} body[data-sec=${section}]`));
  Object.assign(v, enLigne);
  return { acc: v.acc!, acc2: v.acc2!, on: v.on! };
}

/* ───────────────────────── le layout racine, rendu ───────────────────────── */

const entetes = vi.hoisted(() => ({ section: null as string | null }));
const h = vi.hoisted(() => ({ chemin: '/dashboard' }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(entetes.section ? { 'x-tt-section': entetes.section } : {}),
}));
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
vi.mock('../app/actions/adsmap-hypotheses', () => ({ creerHypotheseAction: async () => ({ ok: true }), completerHypotheseAction: async () => ({ ok: true }) }));
vi.mock('../app/actions/inspo', () => ({ saveAd: async () => ({ ok: true }), unsaveAd: async () => ({ ok: true }), followBrand: async () => ({ ok: true }), unfollowBrand: async () => ({ ok: true }) }));

const { default: RootLayout } = await import('../app/layout');
const { Coquille } = await import('../spatial/coquille/Coquille');
const { FeuilleModules } = await import('../spatial/coquille/Surcouches');
const { ChoixPersona } = await import('../spatial/vues/marque/personas-client');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Le style en ligne de `<body>` rendu par le layout racine pour une section · ses variables. */
async function varsBodyRendu(section: SectionSpatiale): Promise<Vars> {
  entetes.section = section;
  try {
    const html = renderToString(await RootLayout({ children: <p>contenu</p> }));
    const body = /<body\b([^>]*)>/.exec(html)?.[1] ?? '';
    expect(body, `le layout doit poser data-sec="${section}"`).toContain(`data-sec="${section}"`);
    const style = /\bstyle="([^"]*)"/.exec(body)?.[1] ?? '';
    return Object.fromEntries([...style.matchAll(/--([\w-]+):([^;]+)/g)].map((m) => [m[1]!, m[2]!.trim()]));
  } finally { entetes.section = null; }
}

describe('Spatial · encre sur le dégradé d’accent · texte courant ≥ 4,5:1, rendu', () => {
  it('l’encre du corail est celle des jetons V5 (`--on-accent`, sombre) · une seule valeur', () => {
    expect(ENCRE_SUR_CORAIL).toBe(palettesDepuisCss(TOKENS).effectives.sombre['on-accent']);
  });

  it('les sections « au corail » sont exactement celles que la feuille laisse à l’accent de `:root`', () => {
    const sansAccent = SECTIONS_SPATIALES.filter((s) => !varsDe(CSS_SOMBRE, `body[data-sec=${s}]`).acc);
    expect([...SECTIONS_AU_CORAIL].sort()).toEqual([...sansAccent].sort());
  });

  for (const theme of ['sombre', 'clair'] as const) {
    for (const section of SECTIONS_SPATIALES) {
      const dette = DETTE_ENCRE_ACCENT[section];
      it(`${theme} · ${section}${section === 'admin' ? ' (ADMIN+)' : ''} · ${dette ? 'dette déclarée, toujours sous le seuil' : 'l’encre passe 4,5:1 aux deux arrêts'}`, async () => {
        const a = accent(theme, section, await varsBodyRendu(section));
        const r = pire(a.on, [a.acc, a.acc2]);
        if (dette) {
          expect(r, `${section} · la dette (« ${dette} ») est résorbée (${r.toFixed(2)}:1) · retire-la de DETTE_ENCRE_ACCENT`).toBeLessThan(TEXTE);
        } else {
          expect(r, `${theme} · ${section} · ${a.on} sur ${a.acc} → ${a.acc2} fait ${r.toFixed(2)}:1, sous ${TEXTE}:1 (texte de 12,5 à 13 px)`).toBeGreaterThanOrEqual(TEXTE);
        }
      });
    }
  }

  it('hors des sections au corail, le layout ne pose AUCUNE encre · la règle de la section reste maîtresse', async () => {
    for (const s of SECTIONS_SPATIALES.filter((x) => !SECTIONS_AU_CORAIL.includes(x))) {
      expect(await varsBodyRendu(s), s).toEqual({});
    }
  });
});

/* ───────────────────────── la coquille · navigation client ───────────────────────── */

const CTX_UTILISATEUR = { nom: 'Alex', initiales: 'AA', email: 'a@x.fr', role: 'Admin' };
function donnees() {
  const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings', '/team', '/billing']);
  const marque = { id: 'b1', nom: 'Neva' };
  return {
    entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
    marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }],
    peutGererMarques: true, admin: false, passer: null, railOuvert: true,
    utilisateur: CTX_UTILISATEUR, espaceNom: 'GLX', credits: { solde: 10, dotation: 100, illimite: false }, nonLues: 0, deconnexion: async () => {},
    ouverts: [...ouverts], jarvis: false, demarrage: null,
  };
}

let racine: Root | null = null;
let hote: HTMLElement | null = null;
afterEach(() => {
  act(() => racine?.unmount());
  hote?.remove(); racine = null; hote = null;
  h.chemin = '/dashboard';
  document.body.removeAttribute('style');
  delete document.body.dataset.sec;
});

describe('Spatial · la coquille suit la section · l’encre du corail posée et retirée', () => {
  it('Accueil → Studios → Accueil · `--on` de `<body>` suit, et la cascade passe 4,5:1 à chaque écran', async () => {
    hote = document.createElement('div');
    document.body.appendChild(hote);
    racine = createRoot(hote);
    const mesure = () => {
      const sec = document.body.dataset.sec as SectionSpatiale;
      const enLigne = document.body.style.getPropertyValue('--on');
      const a = accent('sombre', sec, enLigne ? { on: enLigne } : {});
      return { sec, enLigne, ratio: pire(a.on, [a.acc, a.acc2]) };
    };
    await act(async () => { racine!.render(<Coquille donnees={donnees()}><p>x</p></Coquille>); });
    const accueil = mesure();
    expect(accueil.sec).toBe('accueil');
    expect(accueil.enLigne, 'l’Accueil doit recevoir l’encre du corail').toBe(ENCRE_SUR_CORAIL);
    expect(accueil.ratio, `Accueil · ${accueil.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXTE);

    h.chemin = '/veille';
    await act(async () => { racine!.render(<Coquille donnees={donnees()}><p>y</p></Coquille>); });
    const veille = mesure();
    expect(veille.sec).toBe('veille');
    expect(veille.enLigne, 'hors corail, l’encre de la section (`body[data-sec]`) doit reprendre la main').toBe('');
    expect(veille.ratio).toBeGreaterThanOrEqual(TEXTE);

    h.chemin = '/dashboard';
    await act(async () => { racine!.render(<Coquille donnees={donnees()}><p>z</p></Coquille>); });
    expect(mesure().enLigne).toBe(ENCRE_SUR_CORAIL);
  });

  it('l’initiale de la marque (rail, sans logo) passe 4,5:1 sur le corail de la feuille, sombre et clair', () => {
    const html = renderToStaticMarkup(<Coquille donnees={donnees()}><p>x</p></Coquille>);
    const t = document.createElement('template');
    t.innerHTML = html;
    const logo = t.content.querySelector<HTMLButtonElement>('#brandsw')!;
    expect(logo.textContent).toBe('N');
    for (const [css, sel] of [[CSS_SOMBRE, '.rail .logo'], [CSS_CLAIR, `${CLAIR} .rail .logo`]] as const) {
      const fond = dernier(css, sel, 'background')!;
      // Un fond sans couleur lisible (`var(--acc)`…) ne se mesure pas · la garde passerait à vide (min de rien = Infinity).
      expect(arrets(fond).length, `${sel} · fond sans arrêts lisibles · ${fond}`).toBeGreaterThanOrEqual(2);
      const hex = hexDe(logo.style.color ? logo.style.color : dernier(css, sel, 'color')!);
      const r = pire(hex, arrets(fond));
      expect(r, `${sel} · ${hex} sur ${fond} fait ${r.toFixed(2)}:1 (17,5 px gras · pas un « grand » texte)`).toBeGreaterThanOrEqual(TEXTE);
    }
  });
});

describe('Spatial · rail ouvert · le sous-titre de l’entrée active (11 px) sur le corail', () => {
  it('« Ta journée en un coup d’œil » passe 4,5:1 aux deux arrêts', () => {
    const html = renderToStaticMarkup(<Coquille donnees={donnees()}><p>x</p></Coquille>);
    const t = document.createElement('template');
    t.innerHTML = html;
    const sous = t.content.querySelector<HTMLElement>('nav.rail a.on .lab small')!;
    expect(sous, 'l’entrée active du rail').toBeTruthy();
    const a = accent('sombre', 'accueil', { on: ENCRE_SUR_CORAIL });
    // Sans style en ligne, la feuille · `.rail a.on .lab small{color:color-mix(in srgb,var(--on) 75%,transparent)}`.
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(a.on.slice(i, i + 2), 16));
    const encre = sous.style.color === 'var(--on)' ? a.on : `rgba(${r},${g},${b},0.75)`;
    const ratio = pire(encre, [a.acc, a.acc2]);
    expect(ratio, `sous-titre actif · ${encre} sur ${a.acc} → ${a.acc2} fait ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXTE);
  });
});

describe('Spatial · « Tous les modules » · l’initiale de la marque active, seul logo visible au téléphone', () => {
  it('passe 4,5:1 sur son dégradé corail (11,5 px gras)', () => {
    const html = renderToStaticMarkup(<FeuilleModules modules={[]} marque={{ nom: 'Neva', onOuvrir: () => {} }} />);
    const t = document.createElement('template');
    t.innerHTML = html;
    const initiale = t.content.querySelector<HTMLElement>('[data-initiale-marque]')!;
    expect(initiale?.textContent).toBe('N');
    const fond = initiale.style.background;
    const arretsFond = arrets(fond).length ? arrets(fond) : [...fond.matchAll(/rgba?\([^)]*\)/g)].map((m) => hexDe(m[0]));
    expect(arretsFond.length, `fond sans arrêts lisibles · ${fond}`).toBeGreaterThanOrEqual(2);
    const encre = hexDe(initiale.style.color);
    const r = pire(encre, arretsFond);
    expect(r, `initiale « Tous les modules » · ${encre} sur ${fond} fait ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXTE);
  });
});

/* ───────────────────────── la pastille persona active ───────────────────────── */

describe('Spatial · Marque · le statut du persona choisi se lit sur le dégradé', () => {
  it('« Validé » du bouton pressé prend l’encre du bouton (≥ 4,5:1) · les autres restent discrets', () => {
    const p = (id: string, nom: string) => ({ id, initiale: nom[0]!, teinte: 'var(--acc)', nom, statut: { libelle: 'Validé', classe: 'g' as const }, description: 'd', desirs: [], freins: [], objections: [], citations: [], sources: 1 });
    const html = renderToStaticMarkup(<ChoixPersona brandId="b1" personas={[p('p1', 'Léa'), p('p2', 'Marc')]} scenarios={[]} jarvis={null} creerPub={null} ajouterPersona={null} ajouterScenario={null} />);
    const t = document.createElement('template');
    t.innerHTML = html;
    const boutons = [...t.content.querySelectorAll<HTMLButtonElement>('[aria-label="Persona"] button')];
    expect(boutons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    const a = accent('sombre', 'marque', {});
    const fg3 = varsDe(CSS_SOMBRE, ':root').fg3!;
    for (const b of boutons) {
      const statut = b.querySelector('small')!;
      expect(statut.textContent).toBe('Validé');
      // `.seg button[aria-pressed=true]` · dégradé et `color:var(--on)` ; `.faint` · `--fg3`, sauf
      // un `color:inherit` en ligne (il l'emporte sur la classe) · l'encre du bouton.
      const encre = statut.style.color === 'inherit' || !statut.classList.contains('faint') ? a.on : fg3;
      if (b.getAttribute('aria-pressed') === 'true') {
        const r = pire(encre, [a.acc, a.acc2]);
        expect(r, `« Validé » (11 px) sur le persona actif fait ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXTE);
      } else {
        expect(encre, 'hors du bouton pressé, le statut reste discret (`.faint`)').toBe(fg3);
      }
    }
  });
});
