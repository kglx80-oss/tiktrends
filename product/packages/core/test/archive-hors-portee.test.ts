import { describe, expect, it } from 'vitest';
import { selectionArchive, RAISONS_ARCHIVE, type LigneArchive } from '../src';

/**
 * Archive · un fichier HORS de la portée de la session (restriction de
 * marque) demandé par son id est refusé EXACTEMENT comme un inconnu · même
 * raison, aucun oracle d'existence. Dans un dossier, il n'entre jamais.
 */
const ligne = (id: string, o: Partial<LigneArchive> = {}): LigneArchive => ({ id, nom: `${id}.png`, tailleOctets: 10, supprime: false, dossierId: null, ...o });

describe('selectionArchive · fichier demandé hors portée', () => {
  it('demandé par son id · refusé comme un id inconnu', () => {
    const horsPortee = selectionArchive({ fichiers: ['b2'], dossiers: [] }, [ligne('b2', { horsPortee: true })], []);
    const inconnu = selectionArchive({ fichiers: ['b2'], dossiers: [] }, [], []);
    expect(horsPortee, 'un fichier hors portée demandé par son id entre dans l’archive').toEqual({ ok: false, raison: RAISONS_ARCHIVE.introuvable });
    expect(horsPortee).toEqual(inconnu);
  });

  it('mêlé à un fichier permis · refus total, rien ne sort', () => {
    const r = selectionArchive({ fichiers: ['a1', 'b2'], dossiers: [] }, [ligne('a1'), ligne('b2', { horsPortee: true })], []);
    expect(r).toEqual({ ok: false, raison: RAISONS_ARCHIVE.introuvable });
  });

  it('témoin · un fichier dans la portée sort', () => {
    const r = selectionArchive({ fichiers: ['a1'], dossiers: [] }, [ligne('a1', { horsPortee: false })], []);
    expect(r.ok && r.fichiers.map((f) => f.id)).toEqual(['a1']);
  });

  it('dans un dossier demandé · un fichier hors portée n’entre pas', () => {
    const d = { id: 'd', parentId: null, supprime: false, nom: 'D' };
    const r = selectionArchive({ fichiers: [], dossiers: ['d'] }, [ligne('a1', { dossierId: 'd' }), ligne('b2', { dossierId: 'd', horsPortee: true })], [d]);
    expect(r.ok && r.fichiers.map((f) => f.id), 'un fichier hors portée rangé dans un dossier sort dans l’archive').toEqual(['a1']);
  });
});
