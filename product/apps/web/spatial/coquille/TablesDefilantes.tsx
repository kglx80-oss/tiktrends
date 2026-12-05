'use client';

import { useEffect } from 'react';
import { SELECTEUR_TABLES_DEFILANTES, bordsMasques, masqueFondu } from '@tiktrends/core';

/**
 * Les tables qui défilent de côté au téléphone (règles · `tables-defilantes`,
 * noyau). La coquille pose, AU TÉLÉPHONE SEULEMENT, un fondu sur le bord qui
 * cache encore des colonnes · le même que celui de la sous-navigation
 * (`bordsMasques`, `masqueFondu`). Il suit le défilement, disparaît quand la
 * table est au bout, et ne se pose jamais sur une table qui tient dans l'écran.
 *
 * La feuille de la maquette est intouchable · tout passe en ligne. Un écran
 * qui pose lui-même un masque garde le sien. Le rendu serveur et le bureau
 * n'en voient rien (`actif` faux) · quitter le format téléphone retire
 * exactement ce qui a été posé.
 */

const MASQUES = ['mask-image', '-webkit-mask-image'] as const;

type Pose = { fondu: () => void; taille: ResizeObserver | null };
type Poses = Map<HTMLElement, Pose>;

/** Le fondu sur les seuls bords qui cachent des colonnes · rien quand la table tient dans l'écran. */
function fondre(table: HTMLElement) {
  const masque = masqueFondu(bordsMasques({ defilement: table.scrollLeft, visible: table.clientWidth, totale: table.scrollWidth }), table.offsetWidth);
  for (const p of MASQUES) {
    if (masque) table.style.setProperty(p, masque);
    else table.style.removeProperty(p);
  }
}

function poser(table: Element, poses: Poses) {
  if (!(table instanceof HTMLElement) || poses.has(table)) return;
  // Un masque posé par l'écran lui appartient · la coquille ne le touche jamais.
  if (MASQUES.some((k) => table.style.getPropertyValue(k) !== '')) return;
  const fondu = () => fondre(table);
  // Une rotation, une police chargée, des lignes qui arrivent changent ce qui déborde.
  const taille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fondu);
  poses.set(table, { fondu, taille });
  fondu();
  table.addEventListener('scroll', fondu, { passive: true });
  taille?.observe(table);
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
    // oubliée, chaque table ajoutée est reprise, et une ligne ajoutée à une table
    // suivie (liste qui se charge) refait son fondu.
    const obs = typeof MutationObserver === 'undefined' ? null : new MutationObserver((lots) => {
      for (const l of lots) {
        l.removedNodes.forEach((n) => { if (n instanceof Element) oublier(n, poses); });
        l.addedNodes.forEach((n) => { if (n instanceof Element) parcourir(n, poses); });
        const suivie = l.target instanceof HTMLElement ? poses.get(l.target) : undefined;
        suivie?.fondu();
      }
    });
    obs?.observe(document.body, { childList: true, subtree: true });
    return () => { obs?.disconnect(); for (const [t, p] of [...poses]) restaurer(t, p, poses); };
  }, [actif]);
}
