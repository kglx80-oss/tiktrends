import { describe, it, expect } from 'vitest';
import { ideeDuBriefPour } from '../lib/studios/image/idee-angle';
import { AD_DIRECTIONS } from '../lib/studios/directions';

/**
 * Le texte des directions est sorti du baril : `choisirDirection` le REÇOIT
 * du serveur. Garde de résultat · pour CHACUNE des 14 directions, l'idée relue
 * par le serveur reconnaît la direction nommée et porte sa lumière et sa
 * finition réelles (celles qui partent dans le résumé du brief).
 */
describe('directions · le serveur transmet le texte des directions à la reconnaissance', () => {
  it('chacune des 14 directions est reconnue, avec sa lumière et sa finition', async () => {
    expect(AD_DIRECTIONS).toHaveLength(14);
    for (const d of AD_DIRECTIONS) {
      const idee = await ideeDuBriefPour({ workspaceId: 'w', traceId: 't' } as never, 'pas-un-uuid', { styleIntent: `direction ${d.key}` } as never);
      expect(idee.direction, `« ${d.key} » · le serveur ne transmet plus cette direction à choisirDirection`).toEqual({ origine: 'direction', cle: d.key, libelle: d.label, lumiere: d.lumiere, finition: d.finition });
    }
  });
});
