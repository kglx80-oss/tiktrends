import { describe, expect, it } from 'vitest';
import { LARGEUR_MIN_TABLE_TELEPHONE, SELECTEUR_TABLES_DEFILANTES, TABLES_DEFILANTES, styleTableDefilante, styleTableTelephone } from '../src';

describe('Tables défilantes au téléphone (règles)', () => {
  it('une table sans ligne ne défile pas · son message tient dans l’écran ; avec des lignes, le style défilant tel quel', () => {
    expect(styleTableTelephone(LARGEUR_MIN_TABLE_TELEPHONE.equipe, 0), 'une table vide garde une piste de 700 px').toBeUndefined();
    expect(styleTableTelephone(LARGEUR_MIN_TABLE_TELEPHONE.equipe, 1)).toEqual(styleTableDefilante(LARGEUR_MIN_TABLE_TELEPHONE.equipe));
    expect(styleTableTelephone(700, 12)).toEqual({ overflowX: 'auto', gridTemplateColumns: 'minmax(700px, 1fr)' });
  });

  it('les tables suivies par la coquille · `.atable` (style en ligne), `.amx` (feuille), `.vtl` (frise vidéo), chacune avec sa raison', () => {
    expect(TABLES_DEFILANTES.map((t) => t.selecteur)).toEqual(['.atable', '.amx', '.vtl']);
    for (const t of TABLES_DEFILANTES) expect(t.motif.length, `${t.selecteur} sans motif`).toBeGreaterThan(20);
    expect(SELECTEUR_TABLES_DEFILANTES).toBe('.atable, .amx, .vtl');
  });
});
