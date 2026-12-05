'use client';

import { useEffect } from 'react';
import { SELECTEUR_ONGLET_ACTIF, SELECTEUR_RANGEE_ONGLETS, bordsMasques, defilementCentre, masqueFondu, recentrerQuandActif, styleOngletDefilant, styleSousNavDefilante } from '@tiktrends/core';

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
type Pose = {
  props: string[];
  onglets: Map<HTMLElement, string[]>;
  fondu: () => void;
  taille: ResizeObserver | null;
  /** Faux quand l'écran pose lui-même un masque en ligne · la coquille n'y touche alors jamais. */
  masque: boolean;
};
/** Les rangées posées · parcourues telles quelles au retrait (une rangée sortie de la page n'y est plus). */
type Poses = Map<HTMLElement, Pose>;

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

/**
 * Ramène l'onglet actif au centre de la rangée (la rangée seule défile), à
 * l'arrivée de la rangée, et quand l'étape en cours d'un assistant change
 * (`recentrerQuandActif`, noyau · elle avance par la barre d'action, sans
 * qu'on la touche). Écart assumé · un onglet qui devient actif sous le doigt
 * (onglet de la fiche projet touché, navigation qui garde la même rangée)
 * n'est PAS recentré · il est visible, et la rangée ne bouge pas sous le doigt.
 */
function centrer(nav: HTMLElement) {
  const actif = nav.querySelector<HTMLElement>(SELECTEUR_ONGLET_ACTIF);
  if (!actif) return;
  const gauche = actif.offsetParent === nav ? actif.offsetLeft : actif.offsetLeft - nav.offsetLeft;
  nav.scrollLeft = defilementCentre({ gauche, largeur: actif.offsetWidth }, { visible: nav.clientWidth, totale: nav.scrollWidth });
}

function poser(nav: Element, poses: Poses) {
  if (!(nav instanceof HTMLElement) || poses.has(nav)) return;
  const masque = MASQUES.every((k) => nav.style.getPropertyValue(k) === '');
  const fondu = masque ? () => fondre(nav) : () => {};
  // Une rotation, une fenêtre redimensionnée, une police chargée changent ce qui déborde.
  const taille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fondu);
  const p: Pose = { props: appliquer(nav, styleSousNavDefilante()), onglets: new Map(), fondu, taille, masque };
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

/** Retire de la rangée exactement ce qui a été posé, et cesse de la suivre. */
function restaurer(nav: HTMLElement, p: Pose, poses: Poses) {
  nav.removeEventListener('scroll', p.fondu);
  p.taille?.disconnect();
  for (const k of [...p.props, ...(p.masque ? MASQUES : [])]) nav.style.removeProperty(k);
  for (const [o, props] of p.onglets) for (const k of props) o.style.removeProperty(k);
  poses.delete(nav);
}

/**
 * Une rangée qui quitte la page est rendue telle quelle et oubliée · rien ne la
 * retient en mémoire. En navigation client, c'est le plus souvent un ANCÊTRE
 * qui part (la vue entière, `.wshead`) · les rangées sont cherchées dans tout
 * le sous-arbre retiré. Réinsérée, ou déplacée (un déplacement arrive en
 * retrait puis ajout, dans le même lot), elle est reprise comme une rangée
 * neuve · style, centrage, fondu, taille.
 */
function oublier(racine: Element, poses: Poses) {
  for (const nav of [racine, ...racine.querySelectorAll(SELECTEUR_RANGEE_ONGLETS)]) {
    const p = nav instanceof HTMLElement ? poses.get(nav) : undefined;
    if (p) restaurer(nav as HTMLElement, p, poses);
  }
}

export function useSousNavDefilante(actif: boolean) {
  useEffect(() => {
    if (!actif || typeof document === 'undefined') return;
    const poses: Poses = new Map();
    parcourir(document.body, poses);
    // Les écrans se remplacent sans recharger la page · chaque rangée retirée
    // est rendue et oubliée, chaque rangée ajoutée (ou déplacée) est reprise,
    // et chaque onglet ajouté à une rangée déjà suivie.
    const obs = typeof MutationObserver === 'undefined' ? null : new MutationObserver((lots) => {
      for (const l of lots) {
        l.removedNodes.forEach((n) => { if (n instanceof Element) oublier(n, poses); });
        l.addedNodes.forEach((n) => { if (n instanceof Element) parcourir(n, poses); });
        if (l.type === 'attributes') {
          // L'étape en cours a changé · sa rangée (déjà suivie) la ramène au centre.
          const el = l.target as Element;
          const nav = el.closest(SELECTEUR_RANGEE_ONGLETS);
          if (nav instanceof HTMLElement && poses.has(nav) && recentrerQuandActif(el.getAttribute('aria-current'))) centrer(nav);
          continue;
        }
        const suivie = l.target instanceof HTMLElement ? poses.get(l.target) : undefined;
        if (suivie) poserOnglets(l.target as HTMLElement, suivie);
      }
    });
    obs?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current'] });
    return () => { obs?.disconnect(); for (const [nav, p] of [...poses]) restaurer(nav, p, poses); };
  }, [actif]);
}
