// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AERO_CONNEXION, CIBLE_TACTILE_MIN } from '@tiktrends/core';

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
 *  · chaque champ et chaque bouton offre une cible de 44 px, les champs en 16 px.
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

describe('Connexion Aero · la coquille ne peut pas déborder (rendu)', () => {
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
      expect(pitch?.querySelector('h2')?.textContent, `${nom} · le pitch n'est pas le second panneau`).toContain('Creative Intelligence');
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

  it('le texte · « veille » en minuscule dans la phrase, aucun tiret cadratin, marque blanche', async () => {
    for (const [nom, html] of await ecrans()) {
      expect(html, `${nom} · « Veille » garde sa majuscule en milieu de phrase`).toContain('tagging IA, veille concurrentielle');
      expect(html, `${nom} · tiret cadratin`).not.toContain('—');
      expect(html.toLowerCase(), `${nom} · marque blanche`).not.toContain('trendtrack');
    }
  });

  it('le logo reste celui de l’outil · la pastille du favicon et le nom', () => {
    const html = renderToStaticMarkup(<AuthShell title="t" subtitle="s">c</AuthShell>);
    const { carte } = coquille(html);
    expect(carte?.innerHTML, 'le logo n’est pas en tête de la carte formulaire').toMatch(/^<div[^>]*><img src="\/icon\.svg" alt=""[^>]*>/);
    expect(html).toContain('>TikTrends</span>');
  });
});
