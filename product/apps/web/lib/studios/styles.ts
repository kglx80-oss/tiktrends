import 'server-only';

/**
 * Studios · le catalogue des styles créatifs, côté SERVEUR seulement.
 *
 * Le texte d'un style est une consigne interne (décision du propriétaire :
 * il reste secret, seuls son nom et sa version peuvent être montrés). Le
 * catalogue n'est donc pas exporté par le baril `@tiktrends/core`, que Next
 * transpile pour le navigateur : on l'importe ici par chemin profond, derrière
 * `server-only` · un composant client qui l'importerait casse le build.
 */
export * from '@tiktrends/core/src/studios/styles';
