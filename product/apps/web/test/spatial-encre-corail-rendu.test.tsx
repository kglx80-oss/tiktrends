// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DETTE_ENCRE_ACCENT, ENCRE_SUR_CORAIL, SECTIONS_AU_CORAIL, SECTIONS_ENCRE_SOMBRE, SECTIONS_SPATIALES, SEUILS_CONTRASTE,
  contrasteCouleurs, encreSurAccent, entreesRail, entreesRailEspace, palettesDepuisCss, type SectionSpatiale,
} from '@tiktrends/core';

/**
 * Spatial · l'encre SOMBRE sur le dégradé d'accent, au RÉSULTAT (`encre-corail`, noyau) ·
 * le corail de l'Accueil (#1185), Studios et la Bibliothèque (décision du 10/12/2026).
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
 * Main (7c61cd1c) · blanc sur Studios 3,53 et sur la Bibliothèque 3,68 aux
 * arrêts (banc au pixel · 3,85 à 4,19 ; sous-titres estompés 2,84 à 3,35).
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
vi.mock('../app/actions/studios/archivage', () => ({ supprimerProjet: async () => ({ ok: true }), restaurerProjet: async () => ({ ok: true }) }));

const { default: RootLayout } = await import('../app/layout');
const { Coquille } = await import('../spatial/coquille/Coquille');
const { FeuilleModules } = await import('../spatial/coquille/Surcouches');
const { ChoixPersona } = await import('../spatial/vues/marque/personas-client');
const { GrilleProjets } = await import('../spatial/vues/studios/GrilleProjets');
const { avecSpatial } = await import('./spatial/fournisseur');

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

/** Les sections qui reçoivent l'encre sombre · décision du propriétaire (10/12/2026), écrite ici en clair. */
const ATTENDU_ENCRE_SOMBRE: readonly SectionSpatiale[] = ['accueil', 'studios', 'bibliotheque'];

describe('Spatial · encre sur le dégradé d’accent · texte courant ≥ 4,5:1, rendu', () => {
  it('l’encre sombre est celle des jetons V5 (`--on-accent`, sombre) · une seule valeur', () => {
    expect(ENCRE_SUR_CORAIL).toBe(palettesDepuisCss(TOKENS).effectives.sombre['on-accent']);
  });

  it('l’encre sombre vaut pour l’Accueil, Studios et la Bibliothèque · aucune autre section · aucune dette', () => {
    expect([...SECTIONS_ENCRE_SOMBRE].sort(), 'les sections à l’encre sombre ont changé').toEqual([...ATTENDU_ENCRE_SOMBRE].sort());
    for (const s of SECTIONS_SPATIALES) expect(encreSurAccent(s), s).toBe(ATTENDU_ENCRE_SOMBRE.includes(s) ? ENCRE_SUR_CORAIL : null);
    expect(DETTE_ENCRE_ACCENT, 'la dette est soldée · une section sous 4,5:1 ne peut plus y être rangée').toEqual({});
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

  it('le layout (rendu serveur) pose l’encre sombre sur les trois sections, et AUCUNE ailleurs (ADMIN+ compris)', async () => {
    for (const s of SECTIONS_SPATIALES) {
      expect(await varsBodyRendu(s), s).toEqual(ATTENDU_ENCRE_SOMBRE.includes(s) ? { on: ENCRE_SUR_CORAIL } : {});
    }
    // ADMIN+ · l'ambre garde son encre de la feuille, `#1a1100`.
    expect(accent('sombre', 'admin', await varsBodyRendu('admin')).on).toBe('#1a1100');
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

/** Le chemin de chaque section du rail (entrées ouvertes) · plus MCP (verrouillée) et ADMIN+. */
const CHEMINS: [SectionSpatiale, string][] = [
  ...[...donnees().entrees, ...donnees().espace].filter((e) => e.href).map((e) => [e.cle as SectionSpatiale, e.href!] as [SectionSpatiale, string]),
  ['mcp', '/mcp'], // verrouillée (sans lien) · son entrée reste rendue, active sur son écran
  ['admin', '/admin'],
];

/** Le rendu de la coquille (rail ouvert) sur un chemin · le sous-titre de l'entrée active et le logo. */
function coquilleSur(chemin: string) {
  h.chemin = chemin;
  const html = renderToStaticMarkup(<Coquille donnees={{ ...donnees(), admin: true }}><p>x</p></Coquille>);
  const t = document.createElement('template');
  t.innerHTML = html;
  return {
    sousTitre: t.content.querySelector<HTMLElement>('nav.rail a.on[data-r] .lab small'),
    logo: t.content.querySelector<HTMLButtonElement>('#brandsw')!,
  };
}

/** L'encre que la cascade donne au sous-titre actif · le style en ligne `var(--on)`, sinon la feuille (75 %). */
function encreSousTitre(sousTitre: HTMLElement, on: string): string {
  if (sousTitre.style.color === 'var(--on)') return on;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(on.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},0.75)`;
}

describe('Spatial · la coquille suit la section · l’encre sombre posée et retirée', () => {
  it('Accueil → Studios → Bibliothèque → Veille → Résultats → Accueil · `--on` de `<body>` suit, et la cascade passe 4,5:1 à chaque écran', async () => {
    hote = document.createElement('div');
    document.body.appendChild(hote);
    racine = createRoot(hote);
    const mesure = () => {
      const sec = document.body.dataset.sec as SectionSpatiale;
      const enLigne = document.body.style.getPropertyValue('--on');
      const a = accent('sombre', sec, enLigne ? { on: enLigne } : {});
      return { sec, enLigne, ratio: pire(a.on, [a.acc, a.acc2]) };
    };
    const parcours: [string, SectionSpatiale, string][] = [
      ['/dashboard', 'accueil', ENCRE_SUR_CORAIL], ['/studio/projets', 'studios', ENCRE_SUR_CORAIL], ['/assets', 'bibliotheque', ENCRE_SUR_CORAIL],
      ['/veille', 'veille', ''], ['/adsmap', 'resultats', ''], ['/dashboard', 'accueil', ENCRE_SUR_CORAIL],
    ];
    for (const [chemin, sec, encre] of parcours) {
      h.chemin = chemin;
      await act(async () => { racine!.render(<Coquille donnees={donnees()}><p>{chemin}</p></Coquille>); });
      const m = mesure();
      expect(m.sec, chemin).toBe(sec);
      expect(m.enLigne, `${chemin} · ${encre ? `${sec} doit recevoir l’encre sombre` : `hors encre sombre, l’encre de la section (\`body[data-sec]\`) doit reprendre la main`}`).toBe(encre);
      expect(m.ratio, `${sec} · ${m.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXTE);
    }
  });

  it('le sous-titre de l’entrée active · encre pleine sur les trois sections, la feuille ailleurs (ADMIN+ compris)', () => {
    expect(CHEMINS.map(([s]) => s).sort(), 'chaque section du rail est parcourue').toEqual([...SECTIONS_SPATIALES].sort());
    for (const [section, chemin] of CHEMINS) {
      const { sousTitre } = coquilleSur(chemin);
      if (section === 'admin') {
        // « Tour de contrôle » · pas une entrée `data-r` · son sous-titre garde la feuille.
        expect(sousTitre, 'admin · aucune entrée `data-r` active').toBeNull();
        continue;
      }
      expect(sousTitre, `${section} · l’entrée active du rail`).toBeTruthy();
      expect(sousTitre!.style.color, `${section} · couleur en ligne du sous-titre actif`).toBe(ATTENDU_ENCRE_SOMBRE.includes(section) ? 'var(--on)' : '');
    }
  });

  for (const theme of ['sombre', 'clair'] as const) {
    it(`${theme} · le sous-titre actif (11 px) passe 4,5:1 aux deux arrêts sur l’Accueil, Studios et la Bibliothèque`, () => {
      for (const section of ATTENDU_ENCRE_SOMBRE) {
        const chemin = CHEMINS.find(([s]) => s === section)![1];
        const { sousTitre } = coquilleSur(chemin);
        const a = accent(theme, section, encreSurAccent(section) ? { on: encreSurAccent(section)! } : {});
        const encre = encreSousTitre(sousTitre!, a.on);
        const r = pire(encre, [a.acc, a.acc2]);
        expect(r, `${theme} · ${section} · sous-titre actif · ${encre} sur ${a.acc} → ${a.acc2} fait ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXTE);
      }
    });
  }

  it('le logo de marque (initiale, sans logo) garde l’encre du corail dans TOUTES les sections · son fond est le corail fixe, jamais l’accent', () => {
    for (const [css, sel] of [[CSS_SOMBRE, '.rail .logo'], [CSS_CLAIR, `${CLAIR} .rail .logo`]] as const) {
      // Aucune règle de section ne repeint le logo · sinon son encre devrait suivre la section.
      expect(sansCommentaires(css), `${sel} · une règle de section repeint le logo`).not.toMatch(/body\[data-sec=[^\]]+\][^{}]*\.logo/);
      expect(dernier(css, sel, 'background'), `${sel} · fond`).toBe('linear-gradient(135deg,#f43f73,#ff8a3d)');
    }
    for (const [section, chemin] of CHEMINS) {
      const { logo } = coquilleSur(chemin);
      expect(logo.textContent, section).toBe('N');
      expect(hexDe(logo.style.color), `${section} · l’initiale du logo`).toBe(ENCRE_SUR_CORAIL);
    }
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

describe('Spatial · Studios · « Nouveau projet » · son sous-titre (11,5 px) sur le dégradé', () => {
  it('passe 4,5:1 aux deux arrêts, sombre et clair · la feuille l’estompe (`opacity:.85`), le style en ligne le rend plein', () => {
    const html = renderToStaticMarkup(avecSpatial(<GrilleProjets projets={[]} archives={[]} nouveau={{ href: '/studio/projets/nouveau' }} peutArchiver={false} vide={null} />));
    const t = document.createElement('template');
    t.innerHTML = html;
    const sous = t.content.querySelector<HTMLElement>('a.ctanew small')!;
    expect(sous?.textContent).toBe('Le type, le brief, puis le style dans le projet');
    // La feuille · `.ctanew small{opacity:.85}` · un style en ligne l'emporte.
    const feuille = /\.ctanew small\{[^}]*opacity:([\d.]+)/.exec(CSS_SOMBRE)?.[1];
    expect(feuille, 'la feuille n’estompe plus le sous-titre · revoir ce correctif').toBe('.85');
    const opacite = sous.style.opacity !== '' ? Number(sous.style.opacity) : Number(feuille);
    for (const theme of ['sombre', 'clair'] as const) {
      const a = accent(theme, 'studios', { on: encreSurAccent('studios') ?? varsDe(CSS_SOMBRE, 'body[data-sec=studios]').on! });
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(a.on.slice(i, i + 2), 16));
      const ratio = pire(`rgba(${r},${g},${b},${opacite})`, [a.acc, a.acc2]);
      expect(ratio, `${theme} · « Le type, le brief… » · ${a.on} à ${opacite} sur ${a.acc} → ${a.acc2} fait ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXTE);
    }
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
