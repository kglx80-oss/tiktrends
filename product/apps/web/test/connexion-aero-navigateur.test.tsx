import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { CIBLE_TACTILE_MIN } from '@tiktrends/core';

/**
 * Écrans d'authentification · garde NAVIGATEUR locale (optionnelle) · Chromium
 * réel, sans serveur ni base. On rend les vraies pages (comme
 * `connexion-aero-rendu.test.tsx`), on les pose dans la feuille que l'app leur
 * sert (`globals.css` compilée par Tailwind, jetons compris) et on MESURE, à
 * 1610 × 894 (la capture du propriétaire), 1280 × 800, 390 × 844 et 320 × 640 :
 *  · aucune page plus large que l'écran ;
 *  · la carte formulaire et chacun de ses contrôles entièrement dans l'écran ;
 *  · la composition centrée (marges gauche et droite égales) ;
 *  · chaque champ et bouton haut d'au moins 44 px.
 * Ignorée sans Playwright · la CI n'a pas de navigateur ; la CI tient la même
 * règle sans navigateur (largeur incompressible, `connexion-aero-rendu`). Lancer :
 *   CONNEXION_PLAYWRIGHT=/opt/node-tools/node_modules/playwright npx vitest run test/connexion-aero-navigateur.test.tsx
 */
const PW = process.env.CONNEXION_PLAYWRIGHT ?? '';
const ACTIF = !!PW && existsSync(PW);

vi.mock('next/navigation', () => ({ redirect: (u: string) => { throw new Error('redirect ' + u); } }));
vi.mock('../lib/auth', () => ({ getSession: async () => null, signupOpen: () => true }));
vi.mock('../app/actions/auth', () => ({ loginAction: async () => {}, forgotPasswordAction: async () => {}, resetPasswordAction: async () => {}, signupAction: async () => {} }));
vi.mock('../app/actions/invites', () => ({ acceptInviteAction: async () => {} }));
vi.mock('drizzle-orm', () => ({ and: () => null, eq: () => null, gt: () => null, isNull: () => null }));
vi.mock('@tiktrends/db', () => {
  const chaine: Record<string, unknown> = {};
  Object.assign(chaine, { select: () => chaine, from: () => chaine, where: () => chaine, limit: async () => [{ id: 'r' }] });
  return { db: chaine, schema: { passwordResets: { id: 'id', token: 'token', usedAt: 'used_at', expiresAt: 'expires_at' }, invites: { token: 't' }, workspaces: { id: 'id' } } };
});

import LoginPage from '../app/login/page';
import SignupPage from '../app/signup/page';
import ForgotPage from '../app/forgot/page';
import ResetPage from '../app/reset/[token]/page';
import InvitePage from '../app/invite/[token]/page';

const WEB = process.cwd();
const TAILLES: Array<[number, number]> = [[1610, 894], [1280, 800], [390, 844], [320, 640]];

/** `globals.css` telle que l'app la sert · jetons inlinés (l'`@import` que Next résout), Tailwind compilé. */
async function feuille(): Promise<string> {
  const jetons = readFileSync(join(WEB, '../../packages/ui/tokens.css'), 'utf8');
  const globals = readFileSync(join(WEB, 'app/globals.css'), 'utf8').replace(/^@import .*$/gm, '');
  const config = (await import('../tailwind.config')).default;
  return (await postcss([tailwindcss(config)]).process(jetons + globals, { from: undefined })).css;
}

/** Le peu de Playwright qu'on emploie · il n'est pas une dépendance du dépôt (chemin local, comme `l8a-navigateur`). */
interface PagePw { setContent(html: string): Promise<void>; evaluate<R, A>(f: (a: A) => R, a: A): Promise<R>; close(): Promise<void> }
interface Playwright { chromium: { launch(): Promise<{ newPage(o: { viewport: { width: number; height: number } }): Promise<PagePw>; close(): Promise<void> }> } }

interface Mesure { largeurPage: number; ecran: number; carte: [number, number]; colonne: [number, number]; horsEcran: string[]; petits: string[] }

describe.skipIf(!ACTIF)('Connexion Aero · navigateur réel (local)', () => {
  it('aucun débordement à 1610, 1280, 390 et 320 px · carte et contrôles dans l’écran, composition centrée', async () => {
    const { chromium } = createRequire(import.meta.url)(PW) as Playwright;
    const css = await feuille();
    const pages: Array<[string, string]> = [
      ['/login', renderToStaticMarkup(await LoginPage({ searchParams: Promise.resolve({ e: 'invalid' }) }))],
      ['/signup', renderToStaticMarkup(await SignupPage({ searchParams: Promise.resolve({}) }))],
      ['/forgot', renderToStaticMarkup(await ForgotPage({ searchParams: Promise.resolve({}) }))],
      ['/reset/[token]', renderToStaticMarkup(await ResetPage({ params: Promise.resolve({ token: 'j' }), searchParams: Promise.resolve({}) }))],
      // Jeton simulé sans statut · la page d'invitation invalide (la seule rendable sans base).
      ['/invite/[token]', renderToStaticMarkup(await InvitePage({ params: Promise.resolve({ token: 'j' }), searchParams: Promise.resolve({}) }))],
    ];
    const navigateur = await chromium.launch();
    const fautes: string[] = [];
    try {
      for (const [nom, html] of pages) {
        for (const [w, h] of TAILLES) {
          const p = await navigateur.newPage({ viewport: { width: w, height: h } });
          await p.setContent(`<!doctype html><html lang="fr" data-theme="sombre"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
          const m: Mesure = await p.evaluate((min) => {
            const boite = (e: Element | null): [number, number] => { const b = e!.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; };
            const ecran = document.documentElement.clientWidth;
            const main = document.querySelector('main')!;
            const colonne = [...main.children].find((e) => !e.hasAttribute('aria-hidden'))!;
            const carte = document.querySelector('h1')!.closest('section');
            const ctrl = [...carte!.querySelectorAll('input:not([type=hidden]),button,a')];
            return {
              largeurPage: document.documentElement.scrollWidth, ecran, carte: boite(carte), colonne: boite(colonne),
              horsEcran: ctrl.filter((e) => { const [g, d] = boite(e); return g < 0 || d > ecran; }).map((e) => e.outerHTML.slice(0, 50)),
              petits: ctrl.filter((e) => e.tagName !== 'A' && e.getBoundingClientRect().height < min).map((e) => e.outerHTML.slice(0, 50)),
            };
          }, CIBLE_TACTILE_MIN);
          const ici = `${nom} à ${w}×${h}`;
          if (m.largeurPage > m.ecran) fautes.push(`${ici} · la page fait ${m.largeurPage} px pour un écran de ${m.ecran} · défilement horizontal`);
          if (m.carte[0] < 0 || m.carte[1] > m.ecran) fautes.push(`${ici} · la carte formulaire déborde (${m.carte[0]} → ${m.carte[1]}, écran ${m.ecran})`);
          for (const c of m.horsEcran) fautes.push(`${ici} · contrôle coupé au bord · ${c}`);
          for (const c of m.petits) fautes.push(`${ici} · cible sous ${CIBLE_TACTILE_MIN} px · ${c}`);
          const [g, d] = m.colonne;
          if (Math.abs(g - (m.ecran - d)) > 2) fautes.push(`${ici} · composition décentrée (marge gauche ${g}, droite ${m.ecran - d})`);
          await p.close();
        }
      }
    } finally {
      await navigateur.close();
    }
    expect(fautes, `Mise en page mesurée en défaut :\n${fautes.join('\n')}`).toEqual([]);
  }, 120_000);
});
