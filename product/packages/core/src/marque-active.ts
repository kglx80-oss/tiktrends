/**
 * La marque active · quelle marque l'écran sert, à partir du cookie `tt_brand`
 * et des marques ACCESSIBLES à l'utilisateur dans l'espace de sa session.
 *
 * Pur. Trois cas, dans cet ordre :
 *  1. le cookie désigne une marque accessible → cette marque (le choix fait) ;
 *  2. AUCUN cookie (absent ou vide · une connexion neuve) et l'utilisateur
 *     n'a accès qu'à UNE marque → celle-là · il n'y a rien à choisir ;
 *  3. sinon → aucune · zéro ou plusieurs marques, ou un cookie PRÉSENT qui ne
 *     désigne aucune marque accessible (autre espace, marque restreinte ou
 *     supprimée depuis, valeur forgée). On ne devine JAMAIS parmi plusieurs
 *     marques, et un choix périmé n'est jamais remplacé en silence · sinon une
 *     action d'écriture sans `brandId` (connecteurs, réglages, Jarvis) agirait
 *     sur une AUTRE marque que celle choisie · elle refuse « Sélectionne une
 *     marque active. », comme avant.
 *
 * Relevé de #1179 · le cookie n'est posé qu'au premier choix d'une marque ;
 * une connexion neuve sur un espace à une seule marque affichait « Aucune
 * marque active » alors qu'il n'y avait qu'une réponse possible.
 *
 * `accessibles` vient de `marquesAccessibles` (portée Studios) · les marques de
 * l'espace de la SESSION, restrictions de marque comprises. Jamais une liste
 * prise du client, jamais les marques de tout l'espace sans les droits.
 */

export interface EntreeMarqueActive {
  /** Les marques accessibles à l'utilisateur dans l'espace de sa session (`marquesAccessibles`). */
  accessibles: readonly string[];
  /** La valeur du cookie `tt_brand`, telle que reçue · absente, vide ou quelconque. */
  cookie: string | null | undefined;
}

export function marqueActiveResolue({ accessibles, cookie }: EntreeMarqueActive): string | null {
  const marques = [...new Set(accessibles)];
  if (cookie) return marques.includes(cookie) ? cookie : null;
  return marques.length === 1 ? marques[0]! : null;
}
