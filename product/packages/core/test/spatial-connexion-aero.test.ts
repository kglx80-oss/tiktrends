import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AERO_FEUILLE, contrastesConnexion, contrasteCouleurs, fondsSousVerre } from '../src';

const SPATIAL = readFileSync(join(__dirname, '..', '..', '..', 'apps', 'web', 'spatial', 'spatial.css'), 'utf8');
const compact = (s: string) => s.replace(/\s+/g, '');

/**
 * Écrans de connexion · la DA Aero posée hors de l'arbre Spatial.
 *
 * 1 · parité · chaque valeur recopiée de `spatial.css` doit y figurer telle
 *     quelle · la feuille est gelée, mais une recopie fautive passerait inaperçue.
 * 2 · contraste MESURÉ au pire cas (halo à son pic, voile le plus léger), le
 *     02/12/2026 · minimum sur les trois halos :
 *
 * | texte                    | carte #1b243399 | pitch #1b243380 + lavis |
 * | ------------------------ | --------------- | ----------------------- |
 * | texte #ffffff            | 14,5            | 11,8                    |
 * | texte2 #ffffffb8 (--fg2) |  8,3            |  7,0                    |
 * | texte3 #ffffffa6         |  7,0            |  6,0                    |
 * | accentTexte #ffa3bd      |  7,7            |  6,3                    |
 * | bordure de champ #ffffff73 (interface, 3) | 4,2 | ·                 |
 * | erreur #ff9b9b sur son lavis | 5,8         | ·                       |
 * | réussite #7ef0b0 sur son lavis | 8,1       | ·                       |
 * | encre #0b1220 sur l'accent | 5,2 (#f43f73) · 8,0 (#ff8a3d)         |
 *
 * Le verre de la maquette (`--glass` #ffffff1a) sur les mêmes fonds · `--fg3`
 * 3,6:1 et l'accent pur 2,5:1 · d'où les deux verres plus sombres et le texte
 * d'accent éclairci.
 */

describe('Connexion Aero · les valeurs viennent de spatial.css', () => {
  it('chaque jeton recopié figure dans la feuille', () => {
    const attendus: Array<[string, string]> = [
      ['encre', `--ink:${AERO_FEUILLE.encre}`],
      ['texte', `--fg:${AERO_FEUILLE.texte}`],
      ['texte2', `--fg2:${AERO_FEUILLE.texte2}`],
      ['arete', `--edge:${AERO_FEUILLE.arete}`],
      ['arete2', `--edge2:${AERO_FEUILLE.arete2}`],
      ['accent', `:root{--acc:${AERO_FEUILLE.accent};--acc2:${AERO_FEUILLE.accent2};`],
      ['bon', `--good:${AERO_FEUILLE.bon}`],
      ['mauvais', `--bad:${AERO_FEUILLE.mauvais}`],
      ['flou', `--blur:${AERO_FEUILLE.flou}`],
      ['ombre', `--sh:${AERO_FEUILLE.ombre}`],
      ['police', `--sf:${AERO_FEUILLE.police}`],
      ['policeTitre', `--sfd:${AERO_FEUILLE.policeTitre}`],
    ];
    const feuille = compact(SPATIAL);
    for (const [nom, extrait] of attendus) expect(feuille, `${nom} · « ${extrait} » absent de spatial.css`).toContain(compact(extrait));
  });

  it('les halos sont le `.bg2` de la coquille, accent de :root résolu', () => {
    const bloc = /\.bg2\{background:\s*(radial-gradient\(55%[\s\S]*?)\}/.exec(SPATIAL);
    expect(bloc, 'bloc `.bg2` à halos introuvable dans spatial.css').not.toBeNull();
    const resolu = compact(bloc![1]!).replace(/var\(--acc\)/g, AERO_FEUILLE.accent).replace(/var\(--acc2\)/g, AERO_FEUILLE.accent2);
    expect(compact(AERO_FEUILLE.halos)).toBe(resolu);
  });
});

describe('Connexion Aero · contraste mesuré au pire halo', () => {
  it('chaque texte et la bordure des champs passent leur seuil WCAG', () => {
    const fautes = contrastesConnexion().filter((m) => m.ratio < m.seuil)
      .map((m) => `${m.surface} · ${m.texte} ${m.ratio.toFixed(2)}:1 < ${m.seuil}:1`);
    expect(fautes, `contraste insuffisant :\n${fautes.join('\n')}`).toEqual([]);
  });

  it('la mesure voit le défaut · le verre de la maquette laisse --fg3 et l’accent pur sous 4,5:1', () => {
    const fonds = fondsSousVerre('#ffffff1a');
    expect(Math.min(...fonds.map((f) => contrasteCouleurs('#ffffff80', f)))).toBeLessThan(4.5);
    expect(Math.min(...fonds.map((f) => contrasteCouleurs(AERO_FEUILLE.accent, f)))).toBeLessThan(4.5);
  });

  it('le tableau de l’en-tête est celui qu’on mesure (au dixième)', () => {
    const m = Object.fromEntries(contrastesConnexion().map((x) => [`${x.surface}/${x.texte}`, Math.round(x.ratio * 10) / 10]));
    expect(m).toMatchObject({
      'carte/texte': 14.5, 'carte/texte2': 8.3, 'carte/texte3': 7, 'carte/accentTexte': 7.7,
      'pitch/texte': 11.8, 'pitch/texte2': 7, 'pitch/texte3': 6, 'pitch/accentTexte': 6.3,
      'carte/bordureChamp': 4.2, 'carte/erreur': 5.8, 'carte/reussite': 8.1,
      'bouton #f43f73/encre': 5.2, 'bouton #ff8a3d/encre': 8,
    });
  });
});
