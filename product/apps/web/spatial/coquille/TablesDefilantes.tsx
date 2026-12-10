'use client';

import { useEffect } from 'react';
import { SELECTEUR_SURCOUCHE_DANS_TABLE, SELECTEUR_TABLES_DEFILANTES, masqueTable } from '@tiktrends/core';

/**
 * Les tables qui défilent de côté au téléphone (règles · `tables-defilantes`,
 * noyau). La coquille pose, AU TÉLÉPHONE SEULEMENT, un fondu sur le bord qui
 * cache encore des colonnes · le même que celui de la sous-navigation
 * (`bordsMasques`, `masqueFondu`). Il suit le défilement, disparaît quand la
 * table est au bout, et ne se pose jamais sur une table qui tient dans l'écran.
 *
 * Pas de fondu sur une table qui ne défile pas (`overflow-x` ni `auto` ni
 * `scroll`), ni tant qu'une surcouche (fenêtre fixe, dialogue) est ouverte
 * DANS la table · un masque découpe aussi les descendants fixes (règle ·
 * `masqueTable`, noyau).
 *
 * La feuille de la maquette est intouchable · tout passe en ligne. Un écran
 * qui pose lui-même un masque garde le sien. Le rendu serveur et le bureau
 * n'en voient rien (`actif` faux) · quitter le format téléphone retire
 * exactement ce qui a été posé.
 */

const MASQUES = ['mask-image', '-webkit-mask-image'] as const;

type Pose = { fondu: () => void; taille: ResizeObserver | null; pose: string | null };
type Poses = Map<HTMLElement, Pose>;

/**
 * Le fondu sur les seuls bords qui cachent des colonnes · rien quand la table
 * tient dans l'écran, ne défile pas, ou contient une surcouche ouverte. N'écrit
 * que si le masque CHANGE · l'observateur suit l'attribut `style`, une
 * écriture identique le relancerait sans fin.
 */
function fondre(table: HTMLElement, p: Pose) {
  const masque = masqueTable({
    overflowX: getComputedStyle(table).overflowX, defilement: table.scrollLeft, visible: table.clientWidth, totale: table.scrollWidth,
    largeur: table.offsetWidth, surcouche: table.querySelector(SELECTEUR_SURCOUCHE_DANS_TABLE) !== null,
  });
  if (masque === p.pose) return;
  p.pose = masque;
  for (const k of MASQUES) {
    if (masque) table.style.setProperty(k, masque);
    else table.style.removeProperty(k);
  }
}

function poser(table: Element, poses: Poses) {
  if (!(table instanceof HTMLElement) || poses.has(table)) return;
  // Un masque posé par l'écran lui appartient · la coquille ne le touche jamais.
  if (MASQUES.some((k) => table.style.getPropertyValue(k) !== '')) return;
  const p: Pose = { fondu: () => fondre(table, p), taille: null, pose: null };
  const fondu = p.fondu;
  // Une rotation, une police chargée, des lignes qui arrivent changent ce qui déborde.
  p.taille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fondu);
  poses.set(table, p);
  fondu();
  table.addEventListener('scroll', fondu, { passive: true });
  p.taille?.observe(table);
}

function parcourir(racine: ParentNode, poses: Poses) {
  if (racine instanceof Element && racine.matches(SELECTEUR_TABLES_DEFILANTES)) poser(racine, poses);
  racine.querySelectorAll(SELECTEUR_TABLES_DEFILANTES).forEach((t) => poser(t, poses));
}

/** Retire le fondu posé et cesse de suivre la table. */
function restaurer(table: HTMLElement, p: Pose, poses: Poses) {
  table.removeEventListener('scroll', p.fondu);
  p.taille?.disconnect();
  for (const k of MASQUES) table.style.removeProperty(k);
  poses.delete(table);
}

/** Une table qui quitte la page (souvent avec un ancêtre · la vue entière) est rendue et oubliée. */
function oublier(racine: Element, poses: Poses) {
  for (const t of [racine, ...racine.querySelectorAll(SELECTEUR_TABLES_DEFILANTES)]) {
    const p = t instanceof HTMLElement ? poses.get(t) : undefined;
    if (p) restaurer(t as HTMLElement, p, poses);
  }
}

export function useTablesDefilantes(actif: boolean) {
  useEffect(() => {
    if (!actif || typeof document === 'undefined') return;
    const poses: Poses = new Map();
    parcourir(document.body, poses);
    // Les écrans se remplacent sans recharger la page · chaque table retirée est
    // oubliée, chaque table ajoutée est reprise. Tout changement DANS une table
    // suivie (ligne qui arrive, largeur posée en ligne · la frise vidéo,
    // surcouche qui s'ouvre ou se ferme) refait son fondu, une fois par lot.
    const obs = typeof MutationObserver === 'undefined' ? null : new MutationObserver((lots) => {
      const touchees = new Set<HTMLElement>();
      for (const l of lots) {
        l.removedNodes.forEach((n) => { if (n instanceof Element) oublier(n, poses); });
        l.addedNodes.forEach((n) => { if (n instanceof Element) parcourir(n, poses); });
        const t = l.target instanceof Element ? l.target.closest(SELECTEUR_TABLES_DEFILANTES) : null;
        if (t instanceof HTMLElement) touchees.add(t);
      }
      for (const t of touchees) poses.get(t)?.fondu();
    });
    obs?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    return () => { obs?.disconnect(); for (const [t, p] of [...poses]) restaurer(t, p, poses); };
  }, [actif]);
}
