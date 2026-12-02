// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { COLONNES_GRILLE_MARQUES_MAQUETTE, ECART_GRILLE_MARQUES_PX, messagesListeMarques } from '@tiktrends/core';

/**
 * Grille de marques au téléphone (banc 2026-12-01 · groupe G4, BLOQUANT) ·
 * liste `/brands` et Réglages › Espace.
 *
 * La feuille de la maquette (figée) tient `.brands` à 3 colonnes à toute
 * largeur · à 390 px, ~104 px par carte (liste) et ~91 (Espace) : noms coupés
 * lettre par lettre, nom long sur la carte voisine (+24 à +47 px), « Rendre
 * active » hors de sa carte, « Ouvrir la fiche » sur deux lignes.
 *
 * On MONTE les deux écrans sous la VRAIE feuille, la largeur de la grille
 * simulée aux valeurs MESURÉES au banc, et on lit les colonnes CALCULÉES
 * (`getComputedStyle`) · pas la présence d'un appel. Au bureau et au rendu
 * serveur, la grille ne reçoit aucun style (parité avec la maquette).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({
  usePathname: () => '/brands',
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { FournisseurSpatial } = await import('../spatial/coquille/contexte');
const { ListeMarques } = await import('../spatial/vues/marque/ListeMarques');
const { Espace } = await import('../spatial/vues/reglages/Espace');
const { SOUS_NAV_REGLAGES } = await import('../spatial/vues/reglages/sous-nav');
type CtxSpatial = Parameters<typeof FournisseurSpatial>[0]['value'];

const FEUILLE = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');

/* ── la largeur de la grille, simulée (jsdom ne met rien en page) ── */
let largeur = 0;
const observateurs = new Set<() => void>();
beforeAll(() => {
  const st = document.createElement('style');
  st.textContent = FEUILLE;
  document.head.appendChild(st);
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('brands') ? largeur : 0; } });
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private f: () => void;
    constructor(f: () => void) { this.f = () => f(); }
    observe() { observateurs.add(this.f); }
    disconnect() { observateurs.delete(this.f); }
    unobserve() { observateurs.delete(this.f); }
  };
});
/** Une rotation, une fenêtre redimensionnée · la grille change de largeur sans recharger. */
const redimensionner = (l: number) => act(() => { largeur = l; observateurs.forEach((f) => f()); });

const CTX: CtxSpatial = {
  utilisateur: { nom: 'Test Personne', initiales: 'TP', email: 't@x.fr', role: 'Propriétaire' },
  credits: { solde: 1, dotation: 1, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
};

let racine: Root | null = null;
afterEach(() => { act(() => racine?.unmount()); racine = null; document.body.innerHTML = ''; observateurs.clear(); });
async function monter(n: React.ReactNode, l: number) {
  largeur = l;
  const el = document.createElement('div');
  document.body.appendChild(el);
  racine = createRoot(el);
  await act(async () => { racine!.render(<FournisseurSpatial value={CTX}>{n}</FournisseurSpatial>); });
  return el;
}

const LONG = 'Les Ateliers Extraordinairement Longs du Nord-Pas-de-Calais & Compagnie';
const liste = () => (
  <ListeMarques
    marques={[
      { id: 'b1', nom: 'Maison Solène', initiale: 'M', ligne: 'Cosmétique · maison-solene.example', domaine: 'maison-solene.example', active: true, comptes: { pub: 0, scenarios: 0, personas: 3, concurrents: 3 } },
      { id: 'b2', nom: LONG, initiale: 'L', ligne: 'Maison & décoration · un-nom-de-domaine-vraiment-tres-tres-long-pour-tester.example', domaine: null, active: false, comptes: { pub: 0, scenarios: 0, personas: 1, concurrents: 0 } },
      { id: 'b3', nom: 'Vélo Urbain', initiale: 'V', ligne: 'Profil à compléter', domaine: null, active: false, comptes: { pub: 0, scenarios: 0, personas: 0, concurrents: 0 } },
    ]}
    retours={messagesListeMarques()} choisir={async () => {}} supprimer={async () => {}}
  />
);
const espace = () => (
  <Espace
    sousNav={SOUS_NAV_REGLAGES} espace="Atelier" plan="Agence"
    marques={[
      { id: 'b1', initiale: 'M', nom: 'Maison Solène', detail: 'Cosmétique · active', fond: null },
      { id: 'b2', initiale: 'L', nom: LONG, detail: 'Maison & décoration artisanale fabriquée à la main', fond: null },
      { id: 'b3', initiale: 'V', nom: 'Vélo Urbain', detail: 'Fiche à compléter', fond: null },
    ]}
    inclus="Marques illimitées" ajouter="/brands/new" formules={[]}
    preferences={{ langue: 'fr', fuseau: 'Europe/Paris', devise: 'Euro (€)', nommage: null }} video={null}
  />
);

/** Le nombre de colonnes que la grille reçoit VRAIMENT (style calculé, feuille comprise). */
function colonnes(racineEcran: Element): number {
  const g = racineEcran.querySelector('.brands');
  expect(g, 'aucune grille `.brands` rendue').not.toBeNull();
  const v = getComputedStyle(g!).gridTemplateColumns.replace(/\s+/g, '');
  const m = /^repeat\((\d+),minmax\(0(?:px)?,1fr\)\)$/.exec(v);
  expect(m, `colonnes calculées illisibles · « ${v} »`).not.toBeNull();
  return Number(m![1]);
}

describe('la feuille de la maquette · la règle fautive, relue', () => {
  it('`.brands` · 3 colonnes et 10 px d’écart, sans media · la feuille ne sait pas adapter la grille au téléphone', () => {
    const regles = [...FEUILLE.matchAll(/(?:^|[}\s])\.brands\{([^}]*)\}/g)].map((m) => m[1]!);
    expect(regles, 'la règle `.brands` de la maquette a changé · relire la garde').toEqual([`display:grid;grid-template-columns:repeat(${COLONNES_GRILLE_MARQUES_MAQUETTE},minmax(0,1fr));gap:${ECART_GRILLE_MARQUES_PX}px;margin-top:12px`]);
  });
});

describe('liste `/brands` · une colonne au téléphone, la maquette au bureau', () => {
  it('à 390 (grille de 332 px) et 360 (302 px) · une carte par rangée (3 colonnes de 104 px avant)', async () => {
    for (const l of [332, 302]) {
      const ecran = await monter(liste(), l);
      expect(colonnes(ecran), `grille de ${l} px · la liste reste à 3 colonnes de ~${Math.round((l - 20) / 3)} px`).toBe(1);
      act(() => racine?.unmount()); racine = null; document.body.innerHTML = '';
    }
  });
  it('à 1440 (grille de 1028 px) · les 3 colonnes de la maquette, AUCUN style posé', async () => {
    const ecran = await monter(liste(), 1028);
    expect(colonnes(ecran)).toBe(3);
    expect(ecran.querySelector('.brands')!.getAttribute('style'), 'un style est posé au bureau · la parité avec la maquette casse').toBeNull();
  });
  it('rotation · 1028 → 332 → 1028 px · la grille suit, et rend la maquette sans style laissé', async () => {
    const ecran = await monter(liste(), 1028);
    await redimensionner(332);
    expect(colonnes(ecran), 'la grille ne suit pas la largeur après le montage').toBe(1);
    await redimensionner(1028);
    expect(colonnes(ecran)).toBe(3);
    // React laisse un attribut vide en retirant le dernier style · aucune propriété ne doit rester.
    expect(ecran.querySelector('.brands')!.getAttribute('style') ?? '', 'le style du téléphone reste posé au bureau').toBe('');
  });
  it('le nom, la ligne et les comptes passent à la ligne dans leur carte, même un mot plus large que la carte', async () => {
    const ecran = await monter(liste(), 302);
    const carte = ecran.querySelector('[data-marque="b2"]')!;
    expect(carte.querySelector('strong')!.textContent, 'le nom long est raccourci · il doit se lire en entier').toBe(LONG);
    for (const sel of ['strong', 'small.faint', 'small.muted']) expect(getComputedStyle(carte.querySelector(sel)!).overflowWrap, `${sel} ne passe pas à la ligne`).toBe('anywhere');
  });
});

describe('Réglages › Espace · deux colonnes à 390, une à 360, la maquette au bureau', () => {
  it('à 390 (grille de 294 px) · 2 colonnes · à 360 (264 px) · 1 colonne (3 colonnes de 91 et 81 px avant)', async () => {
    for (const [l, n] of [[294, 2], [264, 1]] as const) {
      const ecran = await monter(espace(), l);
      expect(colonnes(ecran), `grille de ${l} px`).toBe(n);
      act(() => racine?.unmount()); racine = null; document.body.innerHTML = '';
    }
  });
  it('à 1440 (grille de 468 px) · les 3 colonnes de la maquette, AUCUN style posé', async () => {
    const ecran = await monter(espace(), 468);
    expect(colonnes(ecran)).toBe(3);
    expect(ecran.querySelector('.brands')!.getAttribute('style'), 'un style est posé au bureau · la parité avec la maquette casse').toBeNull();
  });
  it('le nom long et sa ligne passent à la ligne dans leur carte · plus de chevauchement de « Vélo Urbain »', async () => {
    const ecran = await monter(espace(), 294);
    const cartes = [...ecran.querySelectorAll('.brands > .bcard')].slice(0, 3);
    for (const c of cartes) for (const sel of ['strong', 'span.faint']) expect(getComputedStyle(c.querySelector(sel)!).overflowWrap, `${c.querySelector('strong')!.textContent} · ${sel} ne passe pas à la ligne`).toBe('anywhere');
  });
});

describe('rendu serveur · la largeur est inconnue, la maquette est servie', () => {
  it('ni la liste ni Espace ne posent de colonnes avant la mesure', () => {
    for (const n of [liste(), espace()]) {
      const html = renderToStaticMarkup(<FournisseurSpatial value={CTX}>{n}</FournisseurSpatial>);
      expect(/<div class="brands"(?: style="[^"]*")?>/.exec(html)?.[0]).toBe('<div class="brands">');
    }
  });
});
