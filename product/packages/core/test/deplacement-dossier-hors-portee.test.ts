import { describe, expect, it } from 'vitest';
import { validerDeplacementDossier, validerDeplacementDossiers, REFUS_DOSSIER, type DossierPlat } from '../src';

/**
 * Déplacer un dossier · un dossier HORS de la portée de la session
 * (restriction de marque) se refuse EXACTEMENT comme un dossier inconnu,
 * comme source et comme destination. Il reste dans l'arbre · un cycle se
 * voit à travers lui.
 */
const d = (id: string, o: Partial<DossierPlat> = {}): DossierPlat => ({ id, parentId: null, name: id, brandId: 'a1', locked: false, ...o });
const u = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe('déplacement · dossier hors portée', () => {
  it('source hors portée · la phrase d’un inconnu', () => {
    const arbre = [d('x', { brandId: 'a2', horsPortee: true })];
    expect(validerDeplacementDossier(arbre, 'x', null), 'un dossier hors portée se déplace').toEqual(validerDeplacementDossier([], 'x', null));
    expect(validerDeplacementDossier(arbre, 'x', null)).toEqual({ ok: false, raison: REFUS_DOSSIER.introuvable });
  });

  it('destination hors portée · la phrase d’une destination inconnue (et non « autre marque »)', () => {
    const arbre = [d('a'), d('x', { brandId: 'a2', horsPortee: true })];
    expect(validerDeplacementDossier(arbre, 'a', 'x'), 'une destination hors portée se distingue d’une inconnue').toEqual(validerDeplacementDossier([d('a')], 'a', 'x'));
    expect(validerDeplacementDossier(arbre, 'a', 'x')).toEqual({ ok: false, raison: REFUS_DOSSIER.destinationIntrouvable });
  });

  it('groupé · un dossier hors portée dans la sélection · la phrase d’un inconnu', () => {
    const arbre = [d(u(1)), d(u(2), { brandId: 'a2', horsPortee: true })];
    expect(validerDeplacementDossiers(arbre, [u(1), u(2)], null), 'une sélection avec un dossier hors portée se déplace').toEqual({ ok: false, raison: REFUS_DOSSIER.selectionIntrouvable });
  });

  it('témoin · un cycle se voit à travers un dossier hors portée', () => {
    // a ⊃ x (hors portée) ⊃ b · déplacer a sous b ferait un cycle.
    const arbre = [d('a'), d('x', { parentId: 'a', horsPortee: true }), d('b', { parentId: 'x' })];
    expect(validerDeplacementDossier(arbre, 'a', 'b')).toEqual({ ok: false, raison: REFUS_DOSSIER.descendant });
    expect(validerDeplacementDossier([d('a'), d('b')], 'a', 'b')).toEqual({ ok: true });
  });
});
