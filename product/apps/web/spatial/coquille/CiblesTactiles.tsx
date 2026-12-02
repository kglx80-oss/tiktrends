'use client';

import { useEffect } from 'react';
import { ATTRIBUT_ZONE_TACTILE, PRIMITIVES_TACTILES, PROPRIETES_PLANCHER, SELECTEUR_INTERACTIF, SELECTEUR_PLANCHER, ZOOM_VUE_SECTION, chevauchementsLien, plancherSousZoom, styleCibleTactile, styleHoteZone, styleLienEnLigne, styleZoneTactile } from '@tiktrends/core';

/**
 * Les cibles tactiles au téléphone (règles · `cibles-tactiles`, noyau).
 *
 * La feuille de la maquette est intouchable et les primitives (`.btn.sm`,
 * `.chip`, `.seg a`, cloche, avatar, interrupteurs…) sont écrites telles
 * quelles dans des centaines d'écrans, serveur compris · c'est donc la coquille
 * qui leur pose, AU TÉLÉPHONE SEULEMENT, le style en ligne qui les porte à
 * 44 px à l'écran (zoom de la vue compris). Un écran qui donne lui-même une
 * valeur en ligne à la même propriété garde la sienne.
 *
 * Une case dessinée (mode `zone`) ne change pas · c'est son enfant vide
 * `[data-zone-tactile]` qui reçoit la taille de la cible, centré sur elle.
 *
 * Deux reprises en plus (règles · `cibles-sous-zoom`, noyau) · le plancher
 * qu'un écran pose lui-même (`minHeight: 44`) est porté à la cible sous le
 * zoom de la vue, et un lien dans une phrase étend sa zone sans épaissir sa
 * ligne.
 *
 * Le rendu serveur et le bureau n'en voient rien (`actif` faux) · la parité
 * avec la maquette tient. Quitter le format téléphone (rotation, fenêtre
 * élargie) retire exactement ce qui a été posé.
 */

const TOUTES = PRIMITIVES_TACTILES.map((p) => p.selecteur).join(',');
/** Tout ce que la coquille peut toucher · primitives, planchers posés par un écran, liens. */
const CANDIDATS = `${TOUTES},${SELECTEUR_PLANCHER},a[href]`;
const ZONE = `:scope > [${ATTRIBUT_ZONE_TACTILE}]`;
type Style = Array<readonly [string, string]>;
const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const declarations = (s: Record<string, string>): Style => Object.entries(s).map(([k, v]) => [kebab(k), v] as const);
/** Les règles sous un zoom donné · calculées une fois par zoom rencontré. */
const parZoom = new Map<number, Array<{ selecteur: string; style: Style; zone: Style | null }>>();
function regles(zoom: number) {
  let r = parZoom.get(zoom);
  if (!r) {
    r = PRIMITIVES_TACTILES.map((p) => ({ selecteur: p.selecteur, style: declarations(styleCibleTactile(p, zoom)), zone: p.mode === 'zone' ? declarations(styleZoneTactile(zoom)) : null }));
    parZoom.set(zoom, r);
  }
  return r;
}
/** Le zoom de la maquette sur l'élément · seule la vue (`#win > .view`) est zoomée, pas les surcouches. */
const zoomDe = (el: Element) => (el.closest('#win > .view') ? ZOOM_VUE_SECTION[document.body.dataset.sec ?? ''] ?? 1 : 1);

/**
 * Ce que la coquille a posé, par élément · la propriété, la valeur d'AVANT
 * (vide · rien) et la valeur POSÉE. Au retrait, `avant` ne revient que si la
 * valeur courante est encore celle posée · une valeur réécrite depuis par
 * l'écran (nouveau rendu) reste la sienne.
 */
type Pose = { k: string; avant: string; pose: string };
type Poses = WeakMap<Element, Pose[]>;

/** Retient une propriété posée sur `cible` (la valeur posée est relue, longue, telle que le navigateur la garde). */
function retenir(cible: HTMLElement, k: string, avant: string, poses: Poses) {
  poses.set(cible, [...(poses.get(cible) ?? []), { k, avant, pose: cible.style.getPropertyValue(k) }]);
}

/** Pose ce qui manque en ligne sur `cible` et retient ce qui a été posé. */
function appliquer(cible: HTMLElement, style: Style, poses: Poses) {
  // Les propriétés présentes AVANT · un raccourci (`margin`, `border-width`) se
  // déplie en propriétés longues, ce sont elles qu'on retirera.
  const avant = new Set(Array.from(cible.style));
  for (const [k, v] of style) if (cible.style.getPropertyValue(k) === '') cible.style.setProperty(k, v);
  for (const k of Array.from(cible.style)) if (!avant.has(k)) retenir(cible, k, '', poses);
}

/** Le plancher que l'écran a posé lui-même (`minHeight: 44`) · porté à la cible sous le zoom, l'ancienne valeur retenue. */
function porterPlanchers(el: HTMLElement, zoom: number, poses: Poses) {
  for (const k of PROPRIETES_PLANCHER) {
    const avant = el.style.getPropertyValue(k);
    const v = plancherSousZoom(avant, zoom);
    if (!v) continue;
    el.style.setProperty(k, v);
    retenir(el, k, avant, poses);
  }
}

/** Un rembourrage ou une marge déjà en ligne · l'écran a réglé la boîte de ce lien, la coquille n'y touche pas. */
const BOITE_REGLEE = /(^|;)\s*(padding|margin)(-[a-z]+)?\s*:/;

/**
 * Un lien DANS une phrase · en ligne, à côté d'un texte de son parent (le
 * critère du banc, WCAG 2.5.8), et dont l'écran n'a réglé ni rembourrage ni
 * marge.
 */
const lienEnLigne = (el: HTMLElement) => el instanceof HTMLAnchorElement && !!el.closest('#win > .view') && getComputedStyle(el).display === 'inline'
  && !BOITE_REGLEE.test(el.getAttribute('style') ?? '')
  && [...(el.parentElement?.childNodes ?? [])].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');

const COTES = [['haut', 'margin-top'], ['bas', 'margin-bottom'], ['gauche', 'margin-left'], ['droite', 'margin-right']] as const;

/**
 * Étend la zone d'un lien dans une phrase · mesuré une fois passé en bloc en
 * ligne, zoom de la vue retiré. Puis aucun contrôle voisin n'est recouvert · de
 * chaque côté mordu, la marge négative recule d'autant (la zone garde sa taille).
 * Seules les marges que la coquille vient de poser (rien avant) sont reprises.
 *
 * Effet voulu et connu · en `inline-block`, le lien devient insécable au
 * téléphone · un lien long qui se coupait sur deux lignes passe entier à la
 * ligne suivante (« voir toutes les marques », Studios).
 */
function etendreLien(el: HTMLElement, zoom: number, poses: Poses) {
  appliquer(el, [['display', 'inline-block']], poses);
  const texte = el.getBoundingClientRect();
  if (!texte.width || !texte.height) return;
  appliquer(el, declarations(styleLienEnLigne(texte.height / zoom, texte.width / zoom, zoom)), poses);
  const voisins = [...(el.closest('#win > .view')?.querySelectorAll(SELECTEUR_INTERACTIF) ?? [])]
    .filter((v) => v !== el && !v.contains(el) && !el.contains(v)).map((v) => v.getBoundingClientRect()).filter((b) => b.width && b.height);
  const mord = chevauchementsLien(el.getBoundingClientRect(), texte, voisins);
  for (const [cote, k] of COTES) {
    const pose = poses.get(el)?.find((x) => x.k === k && x.avant === '');
    if (!mord[cote] || !pose) continue;
    const marge = Math.abs(Number.parseFloat(el.style.getPropertyValue(k)) || 0);
    el.style.setProperty(k, `-${Math.max(0, marge - Math.ceil(mord[cote] / zoom))}px`);
    pose.pose = el.style.getPropertyValue(k);
  }
}

function poser(el: Element, poses: Poses) {
  if (poses.has(el) || !(el instanceof HTMLElement)) return;
  const interactif = el.matches(SELECTEUR_INTERACTIF);
  // Un `<label>` porte la cible d'une case à cocher · son plancher compte aussi.
  if (!interactif && el.tagName !== 'LABEL') return;
  const primitive = interactif && el.matches(TOUTES);
  const lien = interactif && !primitive && lienEnLigne(el);
  // Un lien pas encore mis en page (caché à l'insertion) · rien posé, rien marqué · il sera repris au prochain passage.
  if (lien) { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; }
  poses.set(el, []);
  const zoom = zoomDe(el);
  porterPlanchers(el, zoom, poses);
  if (lien) etendreLien(el, zoom, poses);
  if (!primitive) return;
  const zone = el.querySelector(ZONE);
  for (const r of regles(zoom)) {
    if (!el.matches(r.selecteur)) continue;
    appliquer(el, r.style, poses);
    if (!r.zone || !(zone instanceof HTMLElement)) continue;
    appliquer(zone, r.zone, poses);
    appliquer(el, declarations(styleHoteZone(getComputedStyle(el).position)), poses);
  }
}

function parcourir(racine: ParentNode, poses: Poses) {
  if (racine instanceof Element && racine.matches(CANDIDATS)) poser(racine, poses);
  racine.querySelectorAll(CANDIDATS).forEach((el) => poser(el, poses));
}

function retirer(poses: Poses) {
  document.querySelectorAll(CANDIDATS).forEach((el) => {
    for (const c of [el, el.querySelector(ZONE)]) {
      const props = c && poses.get(c);
      // À rebours · une valeur reprise à l'écran retrouve la sienne ; une valeur réécrite depuis n'est plus la nôtre.
      if (!props || !(c instanceof HTMLElement)) continue;
      for (const { k, avant, pose } of [...props].reverse()) {
        if (c.style.getPropertyValue(k) !== pose) continue;
        if (avant) c.style.setProperty(k, avant); else c.style.removeProperty(k);
      }
    }
  });
}

export function useCiblesTactiles(actif: boolean) {
  useEffect(() => {
    if (!actif || typeof document === 'undefined') return;
    let poses: Poses = new WeakMap();
    parcourir(document.body, poses);
    // Les écrans se remplacent sans recharger la page (navigation client,
    // surcouches, listes qui se chargent) · chaque nœud ajouté est repris. Un
    // changement de section change le zoom de la vue · tout est reposé.
    const obs = typeof MutationObserver === 'undefined' ? null : new MutationObserver((lots) => {
      if (lots.some((l) => l.type === 'attributes')) { retirer(poses); poses = new WeakMap(); parcourir(document.body, poses); return; }
      for (const l of lots) l.addedNodes.forEach((n) => { if (n instanceof Element) parcourir(n, poses); });
    });
    obs?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sec'] });
    return () => { obs?.disconnect(); retirer(poses); };
  }, [actif]);
}
