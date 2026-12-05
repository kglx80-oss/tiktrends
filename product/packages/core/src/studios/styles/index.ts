/**
 * Studios · le catalogue unique des styles créatifs (directions et recettes).
 *
 * VOLONTAIREMENT HORS DU BARIL `@tiktrends/core` : le catalogue est évalué au
 * chargement (`.map`, `new Map`), et Next transpile le noyau pour le
 * navigateur · exporté depuis le baril, le texte des styles partait dans le
 * JS client de toutes les pages. Le serveur l'importe par chemin profond,
 * via `apps/web/lib/studios/styles.ts` (`server-only`). Garde :
 * `apps/web/test/styles-hors-baril.test.ts`.
 *
 * `forme.ts` et `resolution.ts` sont SANS TEXTE (ils ne lisent pas le
 * catalogue) · eux seuls sont aussi dans le baril.
 */
export * from './catalogue';
export * from './fige';
export * from './forme';
export * from './publics';
export * from './resolution';
