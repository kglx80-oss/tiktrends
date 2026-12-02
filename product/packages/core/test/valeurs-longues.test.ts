import { describe, expect, it } from 'vitest';
import { LONGUEUR_MAX_LIBELLE_INTEGRE, estDataUrl, libelleDataUrl, libelleLogoCharte } from '../src';

/**
 * Fiche marque · une image intégrée (`data:…`) ne s'écrit jamais en texte
 * (banc 2026-12-01 · le logo en base64 de 5 150 caractères faisait 31 006 px
 * de haut à 390). Elle se nomme par sa nature, son format, son poids ; le
 * libellé est borné quelle que soit la taille de l'image.
 */
const PNG = `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMgAAADICAYAAA${'QUFBQUFB'.repeat(636)}AA==`;

describe('estDataUrl', () => {
  it('reconnaît une data URL, casse et espaces de tête compris', () => {
    expect(estDataUrl(PNG)).toBe(true);
    expect(estDataUrl('  DATA:image/svg+xml,<svg/>')).toBe(true);
  });
  it('une adresse, un nom, une valeur vide · non', () => {
    for (const v of ['https://site.fr/logo.png', 'logo.png', 'Les données de la marque', 'metadata:x', '', null, undefined]) expect(estDataUrl(v), String(v)).toBe(false);
  });
});

describe('libelleDataUrl', () => {
  it('format en capitales et poids décodé · « Logo intégré · PNG · 4 Ko » pour le logo du banc', () => {
    expect(libelleDataUrl(PNG, 'Logo intégré')).toBe('Logo intégré · PNG · 4 Ko');
    expect(libelleDataUrl(PNG)).toBe('Image intégrée · PNG · 4 Ko');
  });
  it('le poids base64 retire le remplissage · 4 caractères = 3 octets', () => {
    const mo = `data:image/jpeg;base64,${'AAAA'.repeat(700_000)}`; // 2 100 000 octets décodés
    expect(libelleDataUrl(mo)).toBe('Image intégrée · JPEG · 2,0 Mo');
  });
  it('un SVG en texte · « SVG », poids du texte décodé', () => {
    expect(libelleDataUrl('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E')).toBe('Image intégrée · SVG · 1 Ko');
  });
  it('une entête illisible ou un type étrange · la nature seule, ou sans format', () => {
    expect(libelleDataUrl('data:sans-virgule', 'Logo intégré')).toBe('Logo intégré');
    expect(libelleDataUrl(`data:image/${'x'.repeat(40)};base64,AAAA`, 'Logo intégré')).toBe('Logo intégré · 1 Ko');
    expect(libelleDataUrl('data:,coucou')).toBe('Image intégrée · 1 Ko');
  });
  it('borné · jamais plus de LONGUEUR_MAX_LIBELLE_INTEGRE caractères, jamais le contenu', () => {
    for (const v of [PNG, `data:image/png;base64,${'A'.repeat(4_000_000)}`, `data:${'a/'.repeat(500)};base64,AAAA`, `data:image/${'x'.repeat(200)};base64,AAAA`, `data:image/svg+xml,${'%3C'.repeat(1_000_000)}`]) {
      for (const l of [libelleDataUrl(v, 'Logo intégré'), libelleDataUrl(v)]) {
        expect(l.length).toBeLessThanOrEqual(LONGUEUR_MAX_LIBELLE_INTEGRE);
        expect(l).not.toMatch(/base64|AAAA|iVBOR|xxxx|%3C/);
      }
    }
  });
});

describe('libelleLogoCharte · un logo intégré se nomme sans son base64', () => {
  it('sans clé de stockage (une data URL n’en a jamais) · « Logo intégré · PNG · 4 Ko »', () => {
    expect(libelleLogoCharte(PNG, null)).toBe('Logo intégré · PNG · 4 Ko');
    expect(libelleLogoCharte(PNG, undefined)).toBe('Logo intégré · PNG · 4 Ko');
  });
  it('une adresse externe reste entière, sans schéma (aucune information retirée)', () => {
    const u = 'https://cdn.shopify.com/s/files/1/0123/4567/8901/files/un-logo-au-nom-vraiment-tres-long_1200x1200.png?v=1690000000';
    expect(libelleLogoCharte(u, null)).toBe(u.slice('https://'.length));
  });
});
