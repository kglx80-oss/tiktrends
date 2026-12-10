import { marquesAccessibles } from './studios/portee';

/**
 * Les marques dont une lecture (ou une écriture qui retrouve une ligne) a le
 * droit de rendre les données · la règle de portée des écrans HORS Studios.
 *
 * Pur. Le défaut réparé · « Toutes les marques » (aucune marque active)
 * filtrait sur l'espace SEUL. Un membre restreint à la marque A
 * (`studio_member_brand_scopes`) voyait, téléchargeait et modifiait alors aussi
 * les données de la marque B, que `getActiveBrand` et les Studios lui
 * refusaient déjà.
 *
 * Trois cas, dans cet ordre :
 *  1. une marque active · elle seule, si elle est ACCESSIBLE (sinon aucune ·
 *     `getActiveBrand` ne rend déjà qu'une marque accessible, deux gardes
 *     valent mieux qu'une) ;
 *  2. aucune marque active ET aucune restriction · `'toutes'` · l'appelant ne
 *     pose AUCUN filtre de marque, la requête reste celle d'avant à l'octet
 *     près (droits acquis, performances inchangées) ;
 *  3. aucune marque active ET une restriction · les marques accessibles
 *     (`marquesAccessibles`, LA règle des Studios, réemployée telle quelle) ·
 *     une restriction qui ne vise aucune marque de l'espace ne rouvre rien
 *     (liste vide, jamais `'toutes'`).
 *
 * Les éléments COMMUNS (colonne `brand_id` nulle · bibliothèque, sauvegardes,
 * suivis) ne sont pas une marque · leur visibilité reste décidée par
 * l'appelant, comme avant (`filtreMarquesLisibles`, `apps/web/lib/portee-socle.ts`).
 *
 * Le rôle n'entre pas dans la règle · une restriction s'applique à qui elle
 * vise, comme dans `marquesAccessibles` et la garde des Studios.
 */
export type MarquesALire = 'toutes' | string[];

export interface EntreeMarquesALire {
  /** La marque active résolue (`getActiveBrand`), ou null (« Toutes les marques »). */
  active: string | null;
  /** Les marques de l'espace de la SESSION, relues en base. */
  marquesDuWorkspace: readonly string[];
  /** Les restrictions de marque de l'utilisateur · vide = aucune restriction. */
  restrictionsMarque: readonly string[];
}

export function marquesALire(e: EntreeMarquesALire): MarquesALire {
  const accessibles = marquesAccessibles(e);
  if (e.active !== null) return accessibles.includes(e.active) ? [e.active] : [];
  if (e.restrictionsMarque.length === 0) return 'toutes';
  return accessibles;
}
