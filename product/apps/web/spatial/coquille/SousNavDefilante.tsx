'use client';

import { useEffect } from 'react';
import { SELECTEUR_ONGLET_ACTIF, SELECTEUR_RANGEE_ONGLETS, bordsMasques, defilementCentre, masqueFondu, styleOngletDefilant, styleSousNavDefilante } from '@tiktrends/core';

/**
 * La sous-navigation au téléphone (règles · `sous-nav-defilante`, noyau).
 *
 * La feuille de la maquette est intouchable et donne `flex-wrap:wrap` à toute
 * `.seg` · la sous-navigation (`nav.seg.subnav`) et les onglets de la fiche
 * projet passent à la ligne au lieu de défiler. La coquille leur pose, AU
 * TÉLÉPHONE SEULEMENT, une rangée unique d'onglets qui ne rétrécissent pas,
 * un fondu sur le bord qui cache encore des onglets, et ramène l'onglet actif
 * au centre de la rangée à son arrivée. Le défilement ne touche QUE la rangée
 * (`scrollLeft`), jamais la page ni un conteneur parent.
 *
 * Le rendu serveur et le bureau n'en voient rien (`actif` faux) · quitter le
 * format téléphone retire exactement ce qui a été posé.
 */

const MASQUES = ['mask-image', '-webkit-mask-image'] as const;

/** Ce que la coquille a posé, par rangée · pour le retirer à l'identique. */
type Pose = { props: string[]; onglets: Map<HTMLElement, string[]>; fondu: () => void; taille: ResizeObserver | null };
type Poses = WeakMap<HTMLElement, Pose>;

/** Pose ce qui manque en ligne · une valeur donnée par l'écran garde la sienne. Rend ce qui a été posé. */
function appliquer(el: HTMLElement, style: Record<string, string>): string[] {
  const avant = new Set(Array.from(el.style));
  for (const [k, v] of Object.entries(style)) if (el.style.getPropertyValue(k) === '') el.style.setProperty(k, v);
  return Array.from(el.style).filter((k) => !avant.has(k));
}

/** Les onglets de la rangée (enfants directs) · ceux qui arrivent après sont repris. */
function poserOnglets(nav: HTMLElement, p: Pose) {
  for (const o of nav.children) if (o instanceof HTMLElement && !p.onglets.has(o)) p.onglets.set(o, appliquer(o, styleOngletDefilant()));
}

/** Le fondu suit le défilement · posé sur les seuls bords qui cachent des onglets. */
function fondre(nav: HTMLElement) {
  const masque = masqueFondu(bordsMasques({ defilement: nav.scrollLeft, visible: nav.clientWidth, totale: nav.scrollWidth }), nav.offsetWidth);
  for (const p of MASQUES) {
    if (masque) nav.style.setProperty(p, masque);
    else nav.style.removeProperty(p);
  }
}

/** Ramène l'onglet actif au centre de la rangée (la rangée seule défile). */
function centrer(nav: HTMLElement) {
  const actif = nav.querySelector<HTMLElement>(SELECTEUR_ONGLET_ACTIF);
  if (!actif) return;
  const gauche = actif.offsetParent === nav ? actif.offsetLeft : actif.offsetLeft - nav.offsetLeft;
  nav.scrollLeft = defilementCentre({ gauche, largeur: actif.offsetWidth }, { visible: nav.clientWidth, totale: nav.scrollWidth });
}

function poser(nav: Element, poses: Poses) {
  if (!(nav instanceof HTMLElement) || poses.has(nav)) return;
  const fondu = () => fondre(nav);
  // Une rotation, une fenêtre redimensionnée, une police chargée changent ce qui déborde.
  const taille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fondu);
  const p: Pose = { props: appliquer(nav, styleSousNavDefilante()), onglets: new Map(), fondu, taille };
  poses.set(nav, p);
  poserOnglets(nav, p);
  centrer(nav);
  fondu();
  nav.addEventListener('scroll', fondu, { passive: true });
  taille?.observe(nav);
}

function parcourir(racine: ParentNode, poses: Poses) {
  if (racine instanceof Element && racine.matches(SELECTEUR_RANGEE_ONGLETS)) poser(racine, poses);
  racine.querySelectorAll(SELECTEUR_RANGEE_ONGLETS).forEach((n) => poser(n, poses));
}

/** Une rangée qui quitte la page (navigation client) cesse d'être suivie. */
function oublier(racine: Element, poses: Poses) {
  for (const nav of [racine, ...racine.querySelectorAll(SELECTEUR_RANGEE_ONGLETS)]) {
    const p = nav instanceof HTMLElement && nav.matches(SELECTEUR_RANGEE_ONGLETS) ? poses.get(nav) : undefined;
    p?.taille?.disconnect();
  }
}

function retirer(poses: Poses) {
  document.querySelectorAll<HTMLElement>(SELECTEUR_RANGEE_ONGLETS).forEach((nav) => {
    const p = poses.get(nav);
    if (!p) return;
    nav.removeEventListener('scroll', p.fondu);
    p.taille?.disconnect();
    for (const k of [...p.props, ...MASQUES]) nav.style.removeProperty(k);
    for (const [o, props] of p.onglets) for (const k of props) o.style.removeProperty(k);
  });
}

export function useSousNavDefilante(actif: boolean) {
  useEffect(() => {
    if (!actif || typeof document === 'undefined') return;
    const poses: Poses = new WeakMap();
    parcourir(document.body, poses);
    // Les écrans se remplacent sans recharger la page · chaque rangée ajoutée
    // est reprise, et chaque onglet ajouté à une rangée déjà suivie.
    const obs = typeof MutationObserver === 'undefined' ? null : new MutationObserver((lots) => {
      for (const l of lots) {
        l.removedNodes.forEach((n) => { if (n instanceof Element) oublier(n, poses); });
        l.addedNodes.forEach((n) => { if (n instanceof Element) parcourir(n, poses); });
        const suivie = l.target instanceof HTMLElement ? poses.get(l.target) : undefined;
        if (suivie) poserOnglets(l.target as HTMLElement, suivie);
      }
    });
    obs?.observe(document.body, { childList: true, subtree: true });
    return () => { obs?.disconnect(); retirer(poses); };
  }, [actif]);
}
