/**
 * Studios · la liste PUBLIQUE des styles du catalogue (lot L2) · ce que
 * l'étape Direction montre au client : identifiant, version, libellé et modes
 * admis. JAMAIS le texte (fragments, indications) · décision du propriétaire.
 *
 * SERVEUR SEULEMENT · ce module lit le catalogue, il n'est pas exporté par le
 * baril `@tiktrends/core` (gardé par `test/styles-hors-baril-graphe.test.ts`),
 * il s'importe via `apps/web/lib/studios/styles.ts` (`server-only`). La page
 * serveur passe la liste à l'écran en propriété · le composant client ne voit
 * que cette forme.
 */

import { CATALOGUE_STYLES } from './catalogue';
import type { StylePublic } from './resolution';

/** Les 22 styles, dans l'ordre du catalogue · champs publics seulement, recopiés un à un. */
export function stylesPublics(): StylePublic[] {
  return CATALOGUE_STYLES.map((s) => ({ id: s.id, version: s.version, libelle: s.libelle, modes: [...s.modes] }));
}
