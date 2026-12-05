'use client';

import { useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { MEDIA_ECRAN_COURT, STYLE_EN_TETE_COURT, STYLE_EN_TETE_TELEPHONE, STYLE_MOT_INSECABLE, outilsEnTete, partSolde, segmentsTitre, styleLienSeulTelephone, STYLE_CELLULE_LIEN_SEUL } from '@tiktrends/core';
import { useSpatial } from '../coquille/contexte';
import { Anneau, Ic, Lien, formatNombre } from './base';
import { Touche, useToucheVisible } from './touches';

/**
 * Les briques communes INTERACTIVES · elles lisent le contexte de la coquille.
 * Un module client n'exporte que des composants, des hooks ou des types
 * (garde `spatial-fondation`) · une fonction exportée d'ici, appelée depuis
 * une page serveur, échouerait en production.
 */

/** La pastille de crédits de l'en-tête · anneau = solde / dotation. */
export function PastilleCredits() {
  const { credits } = useSpatial();
  return (
    <Lien className="credit" id="credit" href="/billing" title="Forfaits & crédits">
      <Anneau part={credits.illimite ? 100 : partSolde(credits.solde, credits.dotation)} taille={28} />
      {credits.illimite ? '∞' : formatNombre(credits.solde)}
    </Lien>
  );
}

/**
 * L'en-tête d'une vue (`header.top`) · titre, sous-titre, et les outils de la
 * maquette : recherche (Ctrl K ou ⌘ K, lue dans la table), cloche, crédits, avatar. `outils="credits"` · la
 * variante courte de la maquette (Jarvis) : crédits et avatar seuls.
 *
 * Au téléphone (règles · `en-tete`, noyau), les outils restent sur la ligne du
 * titre au lieu d'occuper une rangée à eux · la recherche, masquée par la
 * feuille, revient en rond de 44 px (seul point d'entrée de la palette sans
 * clavier) · les crédits se regroupent dans le menu profil. Le bureau et le
 * rendu serveur ne changent pas.
 */
export function EnTete({ titre, sous, outils = 'complets' }: { titre: ReactNode; sous?: ReactNode; outils?: 'complets' | 'credits' }) {
  const { utilisateur, nonLues, ouvrirPalette, basculer, panneau } = useSpatial();
  // Lot 13 ter · la touche de la recherche, lue dans la table · Ctrl K, ⌘ K sur Mac (jamais coupée).
  const recherche = useToucheVisible('recherche');
  const telephone = useTelephone();
  const court = useEcranCourt();
  const montres = outilsEnTete(outils, telephone);
  // Téléphone en paysage · titre et sous-titre empilés à côté des outils, sur leur hauteur (`hauteur-courte`).
  const st = telephone ? (court ? STYLE_EN_TETE_COURT : STYLE_EN_TETE_TELEPHONE) : null;
  return (
    <header className="top" style={st?.entete}>
      <div className="ttl" style={st?.titre}>{sous != null && <small style={st?.sous}>{sous}</small>}<h1 style={st?.h1}>{telephone && typeof titre === 'string' ? <TitreSansCesureCourte titre={titre} /> : titre}</h1></div>
      <div className="tools" style={st?.outils}>
        {outils === 'complets' ? (
          <>
            {st
              ? <button className="search" type="button" id="srch" aria-label="Rechercher" aria-keyshortcuts={recherche?.aria} onClick={ouvrirPalette} style={st.recherche}><Ic n="search" s={false} /></button>
              : <button className="search" type="button" id="srch" aria-keyshortcuts={recherche?.aria} onClick={ouvrirPalette}><Ic n="search" />Rechercher<Touche t={recherche} nu /></button>}
            <button className="bell" id="bell" type="button" aria-haspopup="dialog" aria-expanded={panneau === 'notifs'} aria-label={nonLues ? `Notifications · ${nonLues} non lue${nonLues > 1 ? 's' : ''}` : 'Notifications'} onClick={() => basculer('notifs')}>
              <Ic n="bell" s={false} />{nonLues > 0 && <span className="nb">{nonLues > 99 ? '99+' : nonLues}</span>}
            </button>
            {montres.includes('credits') && <PastilleCredits />}
            <button className="me" id="me" type="button" aria-haspopup="dialog" aria-expanded={panneau === 'profil'} aria-label={`${utilisateur.nom || utilisateur.email}, profil`} onClick={() => basculer('profil')}>{utilisateur.initiales}</button>
          </>
        ) : (
          <>
            <PastilleCredits />
            <span className="me" aria-label={`${utilisateur.nom || utilisateur.email}, profil`}>{utilisateur.initiales}</span>
          </>
        )}
      </div>
    </header>
  );
}

/**
 * Le titre au téléphone · chaque mot de moins de 8 lettres dans un `<span>`
 * sans césure (`segmentsTitre`, noyau) · « Nou-veau », « Bon-jour » ne se
 * coupent plus, Safari compris (il ignore `hyphenate-limit-chars`). Les mots
 * longs gardent la césure du titre.
 */
function TitreSansCesureCourte({ titre }: { titre: string }) {
  return <>{segmentsTitre(titre).map((x, i) => (x.insecable ? <span key={i} data-insecable="" style={STYLE_MOT_INSECABLE}>{x.texte}</span> : x.texte))}</>;
}

/** Téléphone · le seuil de la maquette (`max-width:760px`). */
const MEDIA_TELEPHONE = '(max-width: 760px)';
function suivreTelephone(f: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(MEDIA_TELEPHONE);
  mq.addEventListener('change', f);
  return () => mq.removeEventListener('change', f);
}
/**
 * Vrai sur un écran de téléphone · pour un geste que la feuille de la maquette
 * (intouchable) ne sait pas adapter. Le rendu serveur vaut ordinateur (donc la
 * parité avec la maquette), la lecture suit au montage et aux rotations.
 */
export function useTelephone(): boolean {
  return useSyncExternalStore(suivreTelephone, () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(MEDIA_TELEPHONE).matches, () => false);
}

/**
 * Un lien SEUL sur sa ligne (ni dans une phrase, que la coquille étend, ni
 * bouton) · au téléphone, sa zone s'étend en hauteur jusqu'à 44 px à l'écran
 * (`styleLienSeulTelephone`, noyau) sans déplacer le texte ni la mise en page.
 * `ligne` · la hauteur de sa ligne mesurée au banc (`LIGNES_LIENS_SEULS`),
 * `zoom` · celui de sa vue. Au bureau et au rendu serveur · le lien de la
 * maquette, son style inchangé.
 */
export function LienSeul({ ligne, zoom, affichage, margeBas, style, ...lien }: ComponentProps<typeof Lien> & { ligne: number; zoom?: number; affichage?: 'inline-block' | 'inline-flex'; margeBas?: number }) {
  const telephone = useTelephone();
  return <Lien {...lien} data-lien-seul="" style={telephone ? { ...style, ...styleLienSeulTelephone(ligne, { zoom, affichage, margeBas }) } : style} />;
}

/**
 * La cellule de table (`.atr > span`) qui porte un `LienSeul` · la feuille la
 * rogne, et rognait la zone étendue du lien. Au téléphone, elle laisse
 * déborder (`STYLE_CELLULE_LIEN_SEUL`, noyau) ; au bureau et au rendu
 * serveur, la cellule de la maquette, sans style.
 */
export function CelluleLienSeul({ children }: { children: ReactNode }) {
  const telephone = useTelephone();
  return <span style={telephone ? STYLE_CELLULE_LIEN_SEUL : undefined}>{children}</span>;
}

function suivreEcranCourt(f: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(MEDIA_ECRAN_COURT);
  mq.addEventListener('change', f);
  return () => mq.removeEventListener('change', f);
}
/**
 * Vrai sur un téléphone en paysage (règle · `hauteur-courte`, noyau) · les
 * couches de la coquille se replient. Même compromis que `useTelephone` · le
 * rendu serveur vaut ordinateur, la lecture suit au montage et aux rotations.
 */
export function useEcranCourt(): boolean {
  return useSyncExternalStore(suivreEcranCourt, () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(MEDIA_ECRAN_COURT).matches, () => false);
}
