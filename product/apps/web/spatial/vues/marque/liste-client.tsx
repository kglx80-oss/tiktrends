'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { CIBLE_TACTILE_PX, colonnesGrilleMarques, styleGrilleMarques, styleLienEnLigne, type CarteMarque } from '@tiktrends/core';
import { useSpatial } from '../../coquille/contexte';
import { Ic, useTelephone } from '../../communs';

/**
 * « Rendre active » · la marque active de l'espace, par l'action EXISTANTE
 * (`setActiveBrand`, cookie de portée vérifiée côté serveur), puis l'écran se
 * relit. Le toast ne dit « c'est fait » qu'au retour sans erreur.
 */
export function RendreActive({ id, nom, choisir }: { id: string; nom: string; choisir: (id: string) => Promise<void> }) {
  const { toast } = useSpatial();
  const router = useRouter();
  const [encours, demarrer] = useTransition();
  return (
    <button type="button" className="btn sm pri" disabled={encours} aria-label={`Rendre « ${nom} » active`}
      onClick={() => demarrer(async () => {
        try { await choisir(id); toast(`${nom} est la marque active`); router.refresh(); } catch { toast('La marque n’a pas pu être changée. Réessaie.'); }
      })}>
      <Ic n="check" />{encours ? 'Changement…' : 'Rendre active'}
    </button>
  );
}

/** La ligne du site d'une carte de marque · `small` à 11,5 px, 13 px de haut (mesuré au banc, 390 et 360). */
const LIGNE_SITE_PX = 13;

/**
 * Le site d'une marque, SEUL dans sa ligne de la carte (`small`) · ni lien de
 * phrase (la coquille n'étend que ceux-là), ni bouton · 185 × 13 au téléphone
 * (relevé n° 2). Au téléphone, sa zone s'étend en hauteur jusqu'à la cible
 * (rembourrage et marge négative, `styleLienEnLigne`) · le texte ne bouge pas,
 * la carte non plus. Au bureau, le lien de la maquette, sans style.
 */
export function LienSite({ domaine, children }: { domaine: string; children: ReactNode }) {
  const telephone = useTelephone();
  return (
    <a href={`https://${domaine}`} target="_blank" rel="noopener noreferrer nofollow" data-site=""
      style={telephone ? { display: 'inline-block', ...styleLienEnLigne(LIGNE_SITE_PX, CIBLE_TACTILE_PX) } : undefined}>{children}</a>
  );
}

/**
 * La grille de marques (`.brands`) · liste `/brands` et Réglages › Espace.
 * La feuille de la maquette (figée) la tient à 3 colonnes à toute largeur ·
 * ~110 px par carte à 390. La grille MESURE sa largeur (au montage, puis à
 * chaque rotation ou redimensionnement) et passe à 1 ou 2 colonnes selon la
 * règle du noyau (`colonnesGrilleMarques`). Aux 3 colonnes de la maquette ·
 * aucun style posé (bureau, rendu serveur · la parité tient).
 *
 * Compromis assumé, le même que l'en-tête et les cibles tactiles · le rendu
 * serveur ne connaît pas la largeur, la grille du téléphone se pose au montage.
 */
export function GrilleMarques({ carte, children }: { carte: CarteMarque; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [colonnes, setColonnes] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const lire = () => setColonnes(colonnesGrilleMarques(el.clientWidth, carte));
    lire();
    if (typeof ResizeObserver === 'undefined') return;
    const taille = new ResizeObserver(lire);
    taille.observe(el);
    return () => taille.disconnect();
  }, [carte]);
  return <div className="brands" ref={ref} style={colonnes == null ? undefined : styleGrilleMarques(colonnes) ?? undefined}>{children}</div>;
}
