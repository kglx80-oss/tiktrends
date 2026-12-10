/**
 * La porte des marques (`getPorteeMarques`, `lib/brands.ts`) telle que la voit
 * un test qui FIXE la marque active par un mock de `getActiveBrand` · un membre
 * SANS restriction · la marque active seule, ou toutes les marques sans
 * marque active (aucun filtre posé, la requête d'avant). Les membres
 * restreints sont éprouvés par les VRAIES lectures (`restrictions-marque-*`).
 */
export function porteeSansRestriction<T extends { id: string } | null>(active: T): { active: T; lisibles: 'toutes' | string[]; accessibles: string[]; atteignables: 'toutes' } {
  return { active, lisibles: active ? [active.id] : 'toutes', accessibles: active ? [active.id] : [], atteignables: 'toutes' };
}
