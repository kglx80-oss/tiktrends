/**
 * La page INTROUVABLE (404) · ce qu'elle dit et où elle renvoie. Pur.
 *
 * Relevé n° 2 (G-404) · `/nexiste-pas`, `/brands/<uuid inconnu>`,
 * `/support/<uuid inconnu>`, `/veille/formats/inconnu` servaient la page par
 * défaut de Next · « This page could not be found. », en anglais, texte noir
 * sur une carte grise, sans aucun lien pour repartir.
 *
 * Deux arbres, deux pages ·
 *  · `app/not-found.tsx` · une adresse qu'aucune page ne sert (non portée,
 *    hors coquille) · la personne est connectée ou non, le lien de retour le
 *    suit · l'Accueil si une session existe, la connexion sinon ;
 *  · `app/(spatial)/sp/not-found.tsx` · un écran porté qui ne trouve pas sa
 *    donnée (`notFound()` d'une marque, d'un ticket, d'un format inconnus) ·
 *    rendu DANS la coquille, qui a déjà exigé une session · l'Accueil.
 */

export interface PageIntrouvable {
  titre: string;
  texte: string;
  lien: { href: string; libelle: string };
}

export const TITRE_INTROUVABLE = 'Cette page n’existe pas';
export const TEXTE_INTROUVABLE = 'L’adresse est peut-être mal saisie, ou ce qu’elle montrait a été déplacé ou supprimé.';

/** Le retour utile · l'Accueil pour une personne connectée, la connexion sinon. */
export function pageIntrouvable(connecte: boolean): PageIntrouvable {
  return {
    titre: TITRE_INTROUVABLE,
    texte: TEXTE_INTROUVABLE,
    lien: connecte ? { href: '/dashboard', libelle: 'Revenir à l’accueil' } : { href: '/login', libelle: 'Aller à la connexion' },
  };
}
