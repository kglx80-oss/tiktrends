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
 * plus dans un rendu qui a déjà lu la marque active. Le calcul est
 * `atteignablesDepuis`.
 *
 * SANS BASE · FERMÉ (`[]` · les objets communs seuls). Un accès par
 * identifiant ne s'ouvre jamais faute de pouvoir lire les restrictions. Aucun
 * écran n'en dépend · les routes et actions qui l'appellent refusent déjà
 * sans base, avant de le lire.
 */
export const getMarquesAtteignables = cache(async (workspaceId: string, userId: string): Promise<MarquesALire> => {
  const restrictions = await lireRestrictionsMarque(workspaceId, userId);
  const espace = restrictions.length ? await lireMarquesEspace(workspaceId) : [];
  return atteignablesDepuis({ espace, restrictions });
});

/**
 * LE calcul des marques atteignables, sur des lectures DÉJÀ faites · aucune
 * requête. Les deux portes passent par lui · `getMarquesAtteignables` (accès
 * par identifiant) et `getPorteeMarques` (`lib/brands.ts`), qui réemploie
 * ainsi les lectures qu'il vient de faire au lieu d'en relancer une ou deux
 * hors rendu (action, route · `cache` n'y mémorise rien). Garde
 * `atteignables-une-regle` · aucune autre porte n'appelle la règle du noyau.
 *
 * Sans base, `[]` · FERMÉ, la seule place où cette décision est écrite.
 */
export function atteignablesDepuis(lu: { espace: readonly { id: string }[]; restrictions: readonly string[] }): MarquesALire {
  if (!db) return [];
  return marquesAtteignables({ marquesDuWorkspace: lu.espace.map((b) => b.id), restrictionsMarque: lu.restrictions });
}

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
