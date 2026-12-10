// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { CIBLE_TACTILE_PX, LARGEUR_MIN_TABLE_TELEPHONE, PRIMITIVES_TACTILES, entreesRail, entreesRailEspace } from '@tiktrends/core';

/**
 * « Rôles & droits » (`/admin/equipe`) au téléphone · relevé n° 2, G9 et G-E.
 * Sur `main` 6cb383ab ·
 *  · la matrice des droits · 102 cases de 76 × 30 px, 4 px d'écart · sous la
 *    cible de 44 px ;
 *  · « Équipe interne » · 4 colonnes serrées dans ≈ 300 px · courriels rognés,
 *    pastilles l'une sur l'autre, « depuis … » sur 6 lignes.
 *
 * On MONTE l'écran dans la vraie coquille, téléphone simulé (`matchMedia`) ·
 * chaque case reçoit la cible (coquille · `cibles-tactiles`), la table défile
 * au-delà de sa largeur mesurée (patron des tables d'argent, #1167). Au bureau
 * et au rendu serveur, rien ne change (demi-tuile `.agrid2` de la maquette).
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
const { FournisseurSpatial } = await import('../spatial/coquille/contexte');
const { Droits } = await import('../spatial/vues/admin/Droits');
const { propsDroits } = await import('./spatial/props-admin');
type Donnees = Parameters<typeof Coquille>[0]['donnees'];

const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
const marque = { id: 'b1', nom: 'Neva' };
const DONNEES: Donnees = {
  entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
  marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }], peutGererMarques: true, admin: true,
  passer: null, railOuvert: false, espaceNom: 'GLX', nonLues: 0, deconnexion: async () => {},
  utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Fondateur' }, credits: { solde: 0, dotation: 0, illimite: true },
};
const droits = () => {
  const p = propsDroits();
  return { ...p, gestion: true, rolesInvitation: [{ cle: 'membre', libelle: 'Membre' }], equipe: [
    { ...p.equipe[0]!, email: 'kguilbaux@agence-glx.fr', cleRole: 'adminplus', moi: true },
    { ...p.equipe[1]!, email: 'une.adresse.longue@agence-exemple.fr', cleRole: 'membre', moi: false },
  ] };
};

let telephone = true;
window.matchMedia = ((q: string) => ({ matches: q === '(max-width: 760px)' && telephone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
let racine: Root | null = null;
let hote: HTMLElement;
const monter = (props = droits()) => {
  hote = document.createElement('div'); document.body.appendChild(hote);
  act(() => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}><Droits {...props} /></Coquille>); });
  return hote;
};
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; });

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
const cases = (h: ParentNode) => [...h.querySelectorAll<HTMLButtonElement>('button.amc')];
const tableEquipe = (h: ParentNode) => h.querySelector<HTMLElement>('[data-table="equipe"]');

describe('Rôles & droits · la cause, dans la feuille de la maquette', () => {
  it('une case de la matrice fait 30 px (7 + 7 de rembourrage, texte de 11,5 px), espacée de 4', () => {
    expect(CSS, '`.amc` a changé · relire la primitive').toContain('.amc{padding:7px 4px;');
    expect(CSS).toContain('.amxr{display:grid;grid-template-columns:minmax(170px,1.4fr) repeat(6,minmax(76px,1fr));gap:4px;');
    expect(CSS, 'la table de l’équipe vit dans une demi-tuile au bureau').toContain('.agrid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))');
  });
});

describe('Rôles & droits au téléphone', () => {
  it('chaque case de la matrice reçoit la cible de 44 px (hauteur et largeur)', () => {
    const cs = cases(monter());
    expect(cs.length, 'la matrice n’a pas été rendue').toBeGreaterThan(6);
    for (const c of cs) {
      expect(c.style.minHeight, `case « ${c.getAttribute('aria-label')} » sous 44 px de haut`).toBe(`${CIBLE_TACTILE_PX}px`);
      expect(c.style.minWidth).toBe(`${CIBLE_TACTILE_PX}px`);
    }
    expect(PRIMITIVES_TACTILES.find((p) => p.selecteur === '.amc')?.mode, '`.amc` n’est pas une primitive tactile').toBe('agrandir');
  });

  it('« Équipe interne » défile de côté à partir de sa largeur mesurée, au lieu de serrer ses colonnes', () => {
    const t = tableEquipe(monter());
    expect(t, 'la table de l’équipe n’est plus marquée `data-table="equipe"`').not.toBeNull();
    expect(t!.className).toBe('atable');
    expect(t!.style.overflowX, 'la table ne défile pas · ses colonnes se serrent dans la tuile').toBe('auto');
    expect(t!.style.gridTemplateColumns, 'largeur minimale de la table').toBe(`minmax(${LARGEUR_MIN_TABLE_TELEPHONE.equipe}px, 1fr)`);
    for (const l of t!.querySelectorAll<HTMLElement>('.atr')) expect(l.style.gridTemplateColumns, 'une ligne perd ses colonnes').toMatch(/^auto 1\.2fr 1fr 1fr/);
  });
});

/**
 * Parcours téléphone complet (main 95506420, banc, 390 × 844) · sans membre
 * inscrit, « Aucun membre inscrit… » était rendu DANS la piste de 700 px de la
 * table défilante · 294 px visibles, le message se lisait en défilant de côté.
 * Sans ligne, la table ne défile pas · le message tient dans la tuile.
 */
describe('Rôles & droits au téléphone · équipe vide', () => {
  it('« Aucun membre inscrit » · la table ne défile pas et n’impose aucune largeur', () => {
    const t = tableEquipe(monter({ ...droits(), equipe: [] }));
    expect(t!.querySelectorAll('.atr'), 'des lignes rendues pour une équipe vide').toHaveLength(0);
    expect(t!.textContent, 'le message de l’équipe vide a disparu').toContain('Aucun membre inscrit');
    expect(t!.style.overflowX, 'une table vide défile · son message vit dans une piste plus large que l’écran').toBe('');
    expect(t!.style.gridTemplateColumns, `une table vide impose sa piste (${LARGEUR_MIN_TABLE_TELEPHONE.equipe} px) · le message ne tient pas dans 294 px`).toBe('');
    expect(t!.getAttribute('style') ?? '', 'une table vide reçoit un style').toBe('');
  });

  it('un membre inscrit · la table défile de nouveau (la règle ne coupe que la table vide)', () => {
    const t = tableEquipe(monter({ ...droits(), equipe: droits().equipe.slice(0, 1) }));
    expect(t!.style.gridTemplateColumns).toBe(`minmax(${LARGEUR_MIN_TABLE_TELEPHONE.equipe}px, 1fr)`);
  });
});

describe('Rôles & droits au bureau · la maquette, intacte', () => {
  it('monté au bureau · ni la case ni la table ne reçoivent de style', () => {
    telephone = false;
    const h = monter();
    for (const c of cases(h)) expect(c.getAttribute('style'), 'une case reçoit un style au bureau').toBeNull();
    expect(tableEquipe(h)!.getAttribute('style'), 'la demi-tuile du bureau défilerait').toBeNull();
  });

  it('rendu serveur · aucun style sur la table (parité avec la maquette)', () => {
    const d = document.createElement('div');
    d.innerHTML = renderToStaticMarkup(<FournisseurSpatial value={{ utilisateur: DONNEES.utilisateur, credits: DONNEES.credits, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {} }}><Droits {...droits()} /></FournisseurSpatial>);
    expect(tableEquipe(d)!.getAttribute('style')).toBeNull();
  });
});
