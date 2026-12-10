import { marquesALire, type MarquesALire } from './marques-a-lire';

/**
 * L'accès PAR IDENTIFIANT · un objet demandé par son id (une image servie,
 * une archive, un fichier renommé, un dossier déplacé, une sauvegarde
 * recopiée) est-il atteignable par la session ?
 *
 * Pur. Le défaut réparé · les listes de la Bibliothèque passaient déjà par la
 * porte des marques (`marquesALire`), mais les routes et les actions qui
 * reçoivent un IDENTIFIANT ne filtraient que sur l'espace. Un membre restreint
 * à la marque A (`studio_member_brand_scopes`) qui connaissait l'id d'un objet
 * de la marque B le lisait, le téléchargeait ou le modifiait.
 *
 * La règle · celle des Studios (`objetDansPortee`), pour des objets qui
 * peuvent être COMMUNS :
 *  · aucune restriction · `'toutes'` · aucun filtre, la requête d'avant à
 *    l'octet près (droits acquis) ;
 *  · une restriction · les marques ACCESSIBLES (`marquesAccessibles`) ·
 *    une restriction qui ne vise aucune marque de l'espace ne rouvre rien.
 *
 * La marque ACTIVE n'entre pas dans la règle · elle choisit ce que l'écran
 * LISTE, pas ce que la session a le droit d'atteindre. Un membre sans
 * restriction qui ouvre, depuis la marque A1, le lien d'un fichier de A2 le
 * reçoit comme avant ; un membre restreint ne l'atteint jamais, quelle que
 * soit la marque active (cookie posé sur une marque interdite compris).
 */
export function marquesAtteignables(e: { marquesDuWorkspace: readonly string[]; restrictionsMarque: readonly string[] }): MarquesALire {
  return marquesALire({ active: null, marquesDuWorkspace: e.marquesDuWorkspace, restrictionsMarque: e.restrictionsMarque });
}

/**
 * Un objet lu par son id · atteignable si la session n'a aucune restriction,
 * s'il est COMMUN à l'espace (`brand_id` nul · bibliothèque, dossiers,
 * sauvegardes), ou si sa marque est atteignable. Un objet hors portée se
 * traite EXACTEMENT comme un id inconnu (même code, même phrase) · la réponse
 * ne dit jamais qu'il existe.
 */
export function objetAtteignable(brandId: string | null | undefined, atteignables: MarquesALire): boolean {
  if (atteignables === 'toutes') return true;
  if (brandId == null) return true;
  return atteignables.includes(brandId);
}
