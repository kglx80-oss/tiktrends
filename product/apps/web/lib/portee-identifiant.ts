import 'server-only';
import { cache } from 'react';
import type { AnyColumn, SQL } from 'drizzle-orm';
import { db } from '@tiktrends/db';
import { marquesAtteignables, type MarquesALire } from '@tiktrends/core';
import { filtreMarquesLisibles, lireMarquesEspace, lireRestrictionsMarque } from './portee-socle';

/**
 * LA porte des accès PAR IDENTIFIANT hors Studios (routes qui servent des
 * octets ou du texte, archive, actions qui écrivent une ligne désignée par
 * son id), et la SEULE définition web des marques atteignables · les
 * écritures de la Veille la lisent aussi, par `getPorteeMarques().atteignables`.
 * La règle est au noyau (`marquesAtteignables`, `objetAtteignable`) · aucune
 * restriction = `'toutes'` (aucun filtre, la requête d'avant), sinon les
 * marques accessibles · les objets communs restent atteignables. La marque
 * active n'y entre pas (elle choisit ce que l'écran liste) · le cookie n'est
 * jamais lu ici.
 *
 * Les lectures sont celles de la session (`portee-socle`, mémorisées) · une
 * pour un membre sans restriction (ses restrictions, vides · la règle ne lit
 * alors pas les marques de l'espace), deux pour un membre restreint, aucune de
 * plus dans un rendu qui a déjà lu la marque active.
 *
 * SANS BASE · FERMÉ (`[]` · les objets communs seuls). Un accès par
 * identifiant ne s'ouvre jamais faute de pouvoir lire les restrictions. Aucun
 * écran n'en dépend · les routes et actions qui l'appellent refusent déjà
 * sans base, avant de le lire.
 */
export const getMarquesAtteignables = cache(async (workspaceId: string, userId: string): Promise<MarquesALire> => {
  if (!db) return [];
  const restrictionsMarque = await lireRestrictionsMarque(workspaceId, userId);
  const marquesDuWorkspace = restrictionsMarque.length ? (await lireMarquesEspace(workspaceId)).map((b) => b.id) : [];
  return marquesAtteignables({ marquesDuWorkspace, restrictionsMarque });
});

/**
 * Le filtre SQL des objets atteignables, sur une colonne `brand_id` qui
 * admet les objets COMMUNS (nulle) · `filtreMarquesLisibles` avec les communs,
 * tel quel · `'toutes'` → `undefined` (`and()` l'ignore, la requête est celle
 * d'avant) ; une liste → la marque dans la liste, ou commune ; une liste vide
 * → les communs seuls. Une ligne écartée ici n'est pas trouvée · la réponse
 * est celle d'un id inconnu.
 */
export function filtreAtteignables(colonne: AnyColumn, atteignables: MarquesALire): SQL | undefined {
  return filtreMarquesLisibles(colonne, atteignables, { communs: true });
}
