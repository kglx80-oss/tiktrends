// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { AERO_CONNEXION, CIBLE_TACTILE_MIN, largeurMinimale, lireStyleEnLigne, type BoiteRendue } from '@tiktrends/core';

/**
 * Écrans d'authentification · la coquille `AuthShell` en DA Aero, sans débordement.
 *
 * Le défaut (capture du propriétaire, /login) · le formulaire commençait vers
 * x = 1247 et sortait à droite (champ, bouton, « Oublié ? » coupés). Mesuré au
 * Chromium (Playwright), la grille d'origine `repeat(auto-fit, minmax(min(440px,
 * 100%), 1fr))` crée 3 pistes à 1610 px (805 · 805 · 0) et 4 à 1920 px (960 ·
 * 960 · 0 · 0) · les pistes vides s'effondrent, chaque panneau prend la moitié
 * de l'écran, et le formulaire (380 px centré dans la moitié droite) part à
 * x = 1250 → 1630 à 1920 px · la géométrie exacte de la capture, coupée au bord
 * d'une fenêtre visible plus étroite. Le formulaire suit la largeur de l'écran
 * au lieu de la composition.
 *
 * On REND les cinq écrans (anonymes, ni base ni réseau) et on lit le HTML ·
 *  · plus de grille `auto-fit` · une rangée flexible de DEUX panneaux seulement,
 *    bornée et centrée ;
 *  · la carte formulaire a une largeur max et `min-width: 0` (elle rétrécit au
 *    lieu de pousser) ; le pitch aussi ;
 *  · le formulaire est premier dans le document (h1 avant le pitch, ordre du clavier) ;
 *  · chaque champ et chaque bouton offre une cible de 44 px, les champs en 16 px ;
 *  · RÉSULTAT · la largeur incompressible de la composition, calculée au noyau
 *    (`largeurMinimale`) depuis les styles rendus (rembourrage et `min-width` de
 *    <main>, bases des panneaux qui ne rétrécissent pas, écarts sans retour à la
 *    ligne), tient dans un écran de 320 px. C'est elle qui tourne en CI ·
 *    une carte figée à 440 px ou un `min-width` sur <main> la font tomber.
 * La mesure au navigateur (1610, 1280, 390, 320) est `connexion-aero-navigateur.test.ts`.
 */
vi.mock('next/navigation', () => ({ redirect: (u: string) => { throw new Error('redirect ' + u); } }));
vi.mock('../lib/auth', () => ({ getSession: async () => null, signupOpen: () => true }));
vi.mock('../app/actions/auth', () => ({ loginAction: async () => {}, forgotPasswordAction: async () => {}, resetPasswordAction: async () => {}, signupAction: async () => {} }));
vi.mock('../app/actions/invites', () => ({ acceptInviteAction: async () => {} }));
vi.mock('drizzle-orm', () => ({ and: () => null, eq: () => null, gt: () => null, isNull: () => null }));
// Jeton de réinitialisation VALIDE simulé · la requête rend une ligne ; l'invitation, sans statut, est invalide.
vi.mock('@tiktrends/db', () => {
  const chaine: Record<string, unknown> = {};
  Object.assign(chaine, { select: () => chaine, from: () => chaine, where: () => chaine, limit: async () => [{ id: 'r' }] });
  return { db: chaine, schema: { passwordResets: { id: 'id', token: 'token', usedAt: 'used_at', expiresAt: 'expires_at' }, invites: { token: 't' }, workspaces: { id: 'id' } } };
});

import { AuthShell, LARGEUR_CARTE, LARGEUR_MAX } from '../components/AuthShell';
import LoginPage from '../app/login/page';
import SignupPage from '../app/signup/page';
import ForgotPage from '../app/forgot/page';
import ResetPage from '../app/reset/[token]/page';
import InvitePage from '../app/invite/[token]/page';

async function ecrans(): Promise<Array<[string, string]>> {
  const r = (el: React.ReactElement) => renderToStaticMarkup(el);
  return [
    ['/login', r(await LoginPage({ searchParams: Promise.resolve({}) }))],
    ['/login?e=invalid', r(await LoginPage({ searchParams: Promise.resolve({ e: 'invalid', reset: '1' }) }))],
    ['/signup', r(await SignupPage({ searchParams: Promise.resolve({}) }))],
    ['/forgot', r(await ForgotPage({ searchParams: Promise.resolve({}) }))],
    ['/forgot?sent=1', r(await ForgotPage({ searchParams: Promise.resolve({ sent: '1' }) }))],
    ['/reset/[token]', r(await ResetPage({ params: Promise.resolve({ token: 'jeton-synthetique' }), searchParams: Promise.resolve({}) }))],
    ['/invite/[token]', r(await InvitePage({ params: Promise.resolve({ token: 'jeton-synthetique' }), searchParams: Promise.resolve({}) }))],
  ];
}

const style = (el: Element | null | undefined) => el?.getAttribute('style') ?? '';

/** La structure de la coquille, lue dans le HTML rendu. */
function coquille(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const main = doc.querySelector('main');
  // La rangée · le seul enfant visible du <main> (l'autre est le fond, aria-hidden).
  const rangee = main ? [...main.children].find((e) => !e.hasAttribute('aria-hidden')) : undefined;
  const panneaux = rangee ? [...rangee.children] : [];
  return { doc, main, rangee, panneaux, carte: panneaux[0], pitch: panneaux[1] };
}

/** Le plus petit écran visé (WCAG 1.4.10 · 320 px CSS). */
const ECRAN_MIN = 320;

/** La composition décrite au noyau · <main>, ses enfants (le fond sort du flux), la rangée et ses deux panneaux. */
function arbre(html: string): BoiteRendue {
  const { main, rangee, panneaux } = coquille(html);
  const boite = (nom: string, el: Element, enfants?: BoiteRendue[]): BoiteRendue => ({ nom, style: lireStyleEnLigne(style(el)), ...(enfants ? { enfants } : {}) });
  return boite('main', main!, [...main!.children].map((e) => (e === rangee
    ? boite('rangée', e, panneaux.map((p, i) => boite(i === 0 ? 'carte' : 'pitch', p)))
    : boite(e.hasAttribute('aria-hidden') ? 'fond' : e.tagName.toLowerCase(), e))));
}

describe('Connexion Aero · la coquille ne peut pas déborder (rendu)', () => {
  it(`RÉSULTAT · la composition tient dans un écran de ${ECRAN_MIN} px (largeur incompressible des styles rendus)`, async () => {
    for (const [nom, html] of await ecrans()) {
      const { largeur, detail } = largeurMinimale(arbre(html), ECRAN_MIN);
      expect(largeur, `${nom} · la composition ne descend pas sous ${largeur} px · elle déborde d’un écran de ${ECRAN_MIN} px :\n${detail.join('\n')}`)
        .toBeLessThanOrEqual(ECRAN_MIN);
    }
  });

  it('les cinq écrans passent par la coquille', async () => {
    for (const [nom, html] of await ecrans()) expect(coquille(html).main, `${nom} · pas de <main> de la coquille`).toBeTruthy();
  });

  it('aucune grille auto-fit · une rangée de DEUX panneaux, bornée et centrée', async () => {
    for (const [nom, html] of await ecrans()) {
      const { main, rangee, panneaux } = coquille(html);
      expect(html, `${nom} · la coquille reprend une grille auto-fit · elle crée 3 pistes à 1610 px et 4 à 1920 px, et pousse le formulaire au bord droit`)
        .not.toMatch(/grid-template-columns:repeat\(auto-fit/);
      expect(style(main), `${nom} · le fond de page n'est plus le <main> de la coquille`).toMatch(/display:flex/);
      expect(style(rangee), `${nom} · la composition n'est pas bornée à ${LARGEUR_MAX} px et centrée (margin:auto)`)
        .toMatch(new RegExp(`margin:auto;width:100%;max-width:${LARGEUR_MAX}px;min-width:0`));
      expect(rangee, `${nom} · rangée flexible introuvable`).toBeTruthy();
      expect(style(rangee), `${nom} · la rangée ne s'empile pas (row-reverse + wrap)`).toMatch(/flex-direction:row-reverse;flex-wrap:wrap/);
      expect(panneaux.length, `${nom} · la rangée porte ${panneaux.length} panneaux · deux seulement (formulaire, pitch)`).toBe(2);
    }
  });

  it('la carte formulaire et le pitch sont bornés et rétrécissent (max-width, min-width:0)', async () => {
    for (const [nom, html] of await ecrans()) {
      const { carte, pitch } = coquille(html);
      expect(style(carte), `${nom} · la carte formulaire n'a pas de largeur max de ${LARGEUR_CARTE} px`).toMatch(new RegExp(`max-width:${LARGEUR_CARTE}px`));
      expect(style(carte), `${nom} · la carte formulaire n'a pas min-width:0 · elle pousserait au lieu de rétrécir`).toMatch(/min-width:0/);
      expect(style(pitch), `${nom} · le pitch n'a pas de largeur max de ${LARGEUR_CARTE} px`).toMatch(new RegExp(`max-width:${LARGEUR_CARTE}px`));
      expect(style(pitch), `${nom} · le pitch n'a pas min-width:0`).toMatch(/min-width:0/);
    }
  });

  it('le formulaire est premier dans le document · h1 dans la carte, pitch en h2 après', async () => {
    for (const [nom, html] of await ecrans()) {
      const { carte, pitch } = coquille(html);
      expect(carte?.querySelector('h1'), `${nom} · le titre h1 n'est pas dans le premier panneau`).toBeTruthy();
      expect(pitch?.querySelector('h2'), `${nom} · le pitch n'est pas le second panneau`).toBeTruthy();
      expect(pitch?.querySelector('input,button,a,select,textarea'), `${nom} · le pitch porte un contrôle · il passerait avant le formulaire visuellement`).toBeNull();
    }
  });

  it('chaque champ et chaque bouton offre une cible de 44 px · les champs en 16 px (pas de zoom iOS)', async () => {
    for (const [nom, html] of await ecrans()) {
      const { doc } = coquille(html);
      for (const el of doc.querySelectorAll('input:not([type=hidden]),button')) {
        const s = style(el);
        expect(s, `${nom} · ${el.outerHTML.slice(0, 70)} · cible sous ${CIBLE_TACTILE_MIN} px`).toMatch(new RegExp(`min-height:${CIBLE_TACTILE_MIN}px`));
        if (el.tagName === 'INPUT') expect(s, `${nom} · champ sous 16 px · Safari iOS zoome au focus`).toMatch(/font-size:16px/);
      }
    }
  });

  it('le verre Aero rebranche les jetons lus par les pages (texte mesuré, pas le thème clair)', () => {
    const { main } = coquille(renderToStaticMarkup(<AuthShell title="t" subtitle="s">c</AuthShell>));
    expect(style(main)).toContain(`--muted:${AERO_CONNEXION.texte3}`);
    expect(style(main)).toContain(`--accent-strong:${AERO_CONNEXION.accentTexte}`);
    expect(style(main)).toContain('color-scheme:dark');
  });

  it('l’accroche du 03/12 · le titre, son accent sur « qui gagnent », le paragraphe et le pied, au mot près', async () => {
    for (const [nom, html] of await ecrans()) {
      const { pitch } = coquille(html);
      const h2 = pitch?.querySelector('h2');
      expect(h2?.textContent, `${nom} · le titre du pitch n’est pas l’accroche retenue`).toBe('Des créatives qui gagnent, en statique comme en vidéo.');
      const accent = h2?.querySelector('span');
      expect(accent?.textContent, `${nom} · la couleur d’accent ne porte pas « qui gagnent »`).toBe('qui gagnent');
      expect(style(accent), `${nom} · « qui gagnent » n’est pas en couleur d’accent`).toContain('color:var(--accent-strong)');
      expect(style(accent), `${nom} · « qui gagnent » peut se couper entre deux lignes (« qui » seul en fin de ligne)`).toContain('white-space:nowrap');
      const textes = [...(pitch?.querySelectorAll('p') ?? [])].map((p) => p.textContent?.trim());
      expect(textes, `${nom} · le paragraphe ou le pied du pitch a changé`).toEqual([
        'Chaque pub devient une hypothèse · Jarvis analyse les résultats, tu itères, tu gardes ce qui gagne.',
        'Hébergé en Europe · RGPD · souverain',
      ]);
    }
  });

  it('l’ancienne accroche ne revient pas · ni « Creative Intelligence », ni « TikTok-first », ni sa liste de fonctions', async () => {
    for (const [nom, html] of await ecrans()) {
      for (const ancien of ['Creative Intelligence', 'TikTok-first', 'pour agences', 'Radar prescriptif', 'tagging IA']) {
        expect(html, `${nom} · l’ancienne accroche réapparaît (« ${ancien} »)`).not.toContain(ancien);
      }
    }
  });

  it('le texte · aucun tiret cadratin, marque blanche', async () => {
    for (const [nom, html] of await ecrans()) {
      expect(html, `${nom} · tiret cadratin`).not.toContain('—');
      expect(html.toLowerCase(), `${nom} · marque blanche`).not.toContain('trendtrack');
    }
  });

  it('`field` et `primaryBtn` (verre sombre) ne servent que sous la coquille · seuls les écrans d’authentification importent AuthShell', () => {
    const WEB = process.cwd();
    const fichiers: string[] = [];
    const parcourir = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? parcourir(p) : /\.tsx?$/.test(n) && fichiers.push(p); } };
    for (const r of ['app', 'components', 'spatial', 'lib']) parcourir(join(WEB, r));
    const importeurs = fichiers.filter((f) => /from '[./]*\/components\/AuthShell'|from '\.\/AuthShell'/.test(readFileSync(f, 'utf8'))).map((f) => relative(WEB, f)).sort();
    // La page introuvable hors coquille (`app/not-found.tsx`) · la même coquille sombre, son bouton de retour posé dessous.
    expect(importeurs, 'un écran hors authentification importe AuthShell · ses champs et son bouton sont faits pour le verre sombre').toEqual([
      'app/forgot/page.tsx', 'app/invite/[token]/page.tsx', 'app/login/page.tsx', 'app/not-found.tsx', 'app/reset/[token]/page.tsx', 'app/signup/page.tsx',
    ]);
  });

  it('le logo reste celui de l’outil · la pastille du favicon et le nom', () => {
    const html = renderToStaticMarkup(<AuthShell title="t" subtitle="s">c</AuthShell>);
    const { carte } = coquille(html);
    expect(carte?.innerHTML, 'le logo n’est pas en tête de la carte formulaire').toMatch(/^<div[^>]*><img src="\/icon\.svg" alt=""[^>]*>/);
    expect(html).toContain('>TikTrends</span>');
  });
});
