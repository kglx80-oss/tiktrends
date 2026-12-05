import { describe, expect, it } from 'vitest';
import { pageIntrouvable } from '../src';

/** La page introuvable · le retour suit la session, le texte est en français (relevé n° 2, G-404). */
describe('pageIntrouvable', () => {
  it('connecté · retour à l’Accueil ; sans session · à la connexion', () => {
    expect(pageIntrouvable(true).lien).toEqual({ href: '/dashboard', libelle: 'Revenir à l’accueil' });
    expect(pageIntrouvable(false).lien).toEqual({ href: '/login', libelle: 'Aller à la connexion' });
  });

  it('les mêmes mots dans les deux cas, en français, sans tiret cadratin', () => {
    for (const c of [true, false]) {
      const p = pageIntrouvable(c);
      expect(p.titre).toBe('Cette page n’existe pas');
      expect(`${p.titre} ${p.texte} ${p.lien.libelle}`).not.toMatch(/—|not found|page could/i);
    }
  });
});
