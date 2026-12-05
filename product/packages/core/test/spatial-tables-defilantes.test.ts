import { describe, expect, it } from 'vitest';
import { FONDU_BORD_PX, LARGEUR_MIN_TABLE_TELEPHONE, SELECTEUR_SURCOUCHE_DANS_TABLE, SELECTEUR_TABLES_DEFILANTES, TABLES_DEFILANTES, defileDeCote, masqueTable, styleTableDefilante, styleTableTelephone } from '../src';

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

  it('le masque d’une table · seulement si elle DÉFILE (`auto`, `scroll`), déborde, et ne contient aucune surcouche ouverte (relecture de #1194)', () => {
    const base = { defilement: 0, visible: 294, totale: 700, largeur: 294, surcouche: false };
    expect(masqueTable({ ...base, overflowX: 'auto' }), 'au début · fondu à droite').toBe(`linear-gradient(to right, #000 0px, #000 ${294 - FONDU_BORD_PX}px, transparent 294px)`);
    expect(masqueTable({ ...base, overflowX: 'scroll' })).not.toBeNull();
    for (const o of ['visible', 'hidden', 'clip', '']) expect(masqueTable({ ...base, overflowX: o }), `overflow-x ${o || 'vide'} · la table ne défile pas`).toBeNull();
    expect(masqueTable({ ...base, overflowX: 'auto', surcouche: true }), 'une fenêtre fixe ouverte dans la table serait découpée par le masque').toBeNull();
    expect(masqueTable({ ...base, overflowX: 'auto', totale: 294 }), 'la table tient dans l’écran').toBeNull();
    expect([defileDeCote('auto'), defileDeCote('scroll'), defileDeCote('visible')]).toEqual([true, true, false]);
    expect(SELECTEUR_SURCOUCHE_DANS_TABLE).toBe('.paywrap, [aria-modal="true"]');
  });
});
