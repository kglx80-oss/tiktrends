// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { CIBLE_TACTILE_MIN, TEXTE_INTROUVABLE, TITRE_INTROUVABLE } from '@tiktrends/core';

/**
 * La page introuvable (404) · relevé n° 2, G-404. Sur `main` 6cb383ab, aucune
 * `not-found.tsx` · `/nexiste-pas`, `/brands/<uuid inconnu>`,
 * `/support/<uuid inconnu>`, `/veille/formats/inconnu` servaient la page de
 * Next, « This page could not be found. », en anglais, noir sur gris, sans
 * aucun lien.
 *
 * Deux arbres · on REND chacune des deux pages et on lit le HTML ·
 *  · hors coquille (`app/not-found.tsx`) · une adresse sans page · texte en
 *    français, le lien suit la session (Accueil connecté, connexion sinon),
 *    une cible de 44 px ;
 *  · dans la coquille (`app/(spatial)/sp/not-found.tsx`) · `notFound()` d'un
 *    écran porté · la vue de la coquille, une tuile, le retour à l'Accueil.
 * Et la portée · chaque `notFound()` de l'application vit sous
 * `app/(spatial)/sp`, donc sous la page de la coquille.
 */
const session = vi.hoisted(() => ({ connecte: false, panne: false }));
vi.mock('../lib/auth', () => ({ getSession: async () => {
  // Base indisponible · `getSession` lit Postgres sans filet (cookie valide, requête qui lève).
  if (session.panne) throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
  return session.connecte ? { uid: 'u1' } : null;
} }));

import Introuvable from '../app/not-found';
import IntrouvableSpatial from '../app/(spatial)/sp/not-found';

const ANGLAIS = /could not be found|not found|go back|home page|\b404\b/i;
const document_ = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d; };
const hors = async (connecte: boolean) => { session.connecte = connecte; return document_(renderToStaticMarkup(await Introuvable())); };

describe('Page introuvable · hors coquille (`app/not-found.tsx`)', () => {
  it('parle français · le titre et la phrase de la règle, aucun texte anglais par défaut de Next', async () => {
    const d = await hors(false);
    expect(d.querySelector('h1')?.textContent, 'le titre de la page introuvable').toBe(TITRE_INTROUVABLE);
    expect(d.textContent).toContain(TEXTE_INTROUVABLE);
    expect(d.textContent, 'la page par défaut de Next (« This page could not be found. ») est revenue').not.toMatch(ANGLAIS);
    expect(d.textContent, 'tiret cadratin à l’écran').not.toContain('—');
  });

  it('sans session · le lien de retour mène à la connexion', async () => {
    const a = (await hors(false)).querySelector('a[data-retour]');
    expect(a, 'aucun lien de retour').not.toBeNull();
    expect(a!.getAttribute('href'), 'sans session, le retour utile est la connexion').toBe('/login');
    expect(a!.textContent).toBe('Aller à la connexion');
  });

  it('connecté · le lien de retour mène à l’Accueil', async () => {
    const a = (await hors(true)).querySelector('a[data-retour]');
    expect(a!.getAttribute('href'), 'connecté, le retour utile est l’Accueil').toBe('/dashboard');
    expect(a!.textContent).toBe('Revenir à l’accueil');
  });

  it('base indisponible · la page reste une 404 en français, avec le lien vers la connexion (jamais une 500)', async () => {
    session.panne = true;
    try {
      const d = await hors(true).catch((e: Error) => { throw new Error(`base indisponible · la 404 lève et devient une 500 (${e.message})`); });
      expect(d.querySelector('h1')?.textContent).toBe(TITRE_INTROUVABLE);
      expect(d.querySelector('a[data-retour]')?.getAttribute('href'), 'une session illisible vaut « sans session »').toBe('/login');
    } finally { session.panne = false; }
  });

  it('le lien est une cible de 44 px, et la page couvre l’écran (le `<body>` sans feuille garde sa marge)', async () => {
    const d = await hors(true);
    const a = d.querySelector('a[data-retour]') as HTMLElement;
    expect(a.style.minHeight, 'lien de retour sous 44 px').toBe(`${CIBLE_TACTILE_MIN}px`);
    expect([a.style.width, a.style.boxSizing], 'sans feuille, le rembourrage s’ajoute à la largeur · le bouton sort de la carte').toEqual(['100%', 'border-box']);
    const racine = d.querySelector(':scope > div') as HTMLElement;
    expect(racine.style.position, 'la marge par défaut du `<body>` se verrait autour de la page').toBe('fixed');
    expect(racine.style.inset).toBe('0px');
  });
});

describe('Page introuvable · dans la coquille (`app/(spatial)/sp/not-found.tsx`)', () => {
  it('une tuile de la vue, en français, et le retour à l’Accueil', () => {
    const d = document_(renderToStaticMarkup(<IntrouvableSpatial />));
    const tuile = d.querySelector('.view > section.tile[data-introuvable]');
    expect(tuile, 'la page n’est pas une tuile de la vue de la coquille').not.toBeNull();
    expect(tuile!.querySelector('h2')?.textContent).toBe(TITRE_INTROUVABLE);
    expect(d.textContent).not.toMatch(ANGLAIS);
    const a = tuile!.querySelector('a[data-retour]');
    expect(a?.getAttribute('href'), 'dans la coquille, la session existe · l’Accueil').toBe('/dashboard');
    expect(a?.className, 'le retour est l’action principale de la tuile').toBe('btn pri');
  });

  it('chaque `notFound()` de l’application vit sous `app/(spatial)/sp` · la page de la coquille le couvre', () => {
    const web = join(__dirname, '..');
    const app = join(web, 'app');
    const appels: string[] = [];
    // `app/`, mais aussi `lib/`, `spatial/` et `components/` · un appel caché dans un module partagé, espaces compris (`notFound ( )`).
    const parcourir = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) parcourir(p); else if (/\.tsx?$/.test(n) && /\bnotFound\s*\(\s*\)/.test(readFileSync(p, 'utf8'))) appels.push(relative(web, p)); } };
    for (const r of ['app', 'lib', 'spatial', 'components']) parcourir(join(web, r));
    expect(appels.length, 'plus aucun appel à notFound() · relire cette garde').toBeGreaterThan(0);
    expect(appels.filter((f) => !f.startsWith(join('app', '(spatial)', 'sp'))), 'un notFound() hors de l’arbre Spatial tomberait sur la page hors coquille').toEqual([]);
    expect(existsSync(join(app, '(spatial)', 'sp', 'not-found.tsx'))).toBe(true);
    expect(existsSync(join(app, 'not-found.tsx'))).toBe(true);
  });
});
