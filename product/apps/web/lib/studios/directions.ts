import 'server-only';

/**
 * Les directions artistiques COMPLÈTES (scène, lumière, typographie,
 * disposition, finition), côté SERVEUR seulement.
 *
 * Leur texte est une consigne interne : il n'est pas exporté par le baril
 * `@tiktrends/core`, que Next transpile pour le navigateur (il partait dans
 * le JS public, `/login` et `/legal` compris). On l'importe ici par chemin
 * profond, derrière `server-only` · un composant client qui l'importerait
 * casse le build. Le baril garde les clés et les libellés
 * (`DIRECTIONS_PUBLIQUES`, `libelleDirection`).
 */
export * from '@tiktrends/core/src/ad-directions';
