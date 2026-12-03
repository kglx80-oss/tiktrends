import { describe, it, expect } from 'vitest';
import { ideeDuBriefPour } from '../lib/studios/image/idee-angle';
import { directionByKey } from '../lib/studios/directions';

/**
 * Le texte des directions est sorti du baril : `choisirDirection` le REÇOIT
 * du serveur. Garde de résultat · l'idée relue par le serveur reconnaît la
 * direction nommée et porte sa lumière et sa finition réelles (celles qui
 * partent dans le résumé du brief), pas un candidat vide.
 */
describe('directions · le serveur transmet le texte des directions à la reconnaissance', () => {
  it('« Nuit cinématique » est reconnue, avec la lumière et la finition de la direction', async () => {
    const idee = await ideeDuBriefPour({ workspaceId: 'w', traceId: 't' } as never, 'pas-un-uuid', { styleIntent: 'Nuit cinématique, contre-jour' } as never);
    const d = directionByKey('cinematic')!;
    expect(idee.direction, 'le serveur ne transmet plus les directions à choisirDirection').toEqual({ origine: 'direction', cle: 'cinematic', libelle: d.label, lumiere: d.lumiere, finition: d.finition });
  });
});
