import { describe, it, expect } from 'vitest';
import {
  CATALOGUE_STYLES, blocStyle, empreinteStyle, styleParId, styleAdmis, violationsCatalogueStyles, MODES_STYLE,
  type StyleCreatif,
} from '../src/studios/styles/catalogue';
import { AD_DIRECTIONS, directionPrompt, directionScenePrompt } from '../src/ad-directions';

/** Les 14 clés des directions, telles que les recettes produites et les essais d'ambiance les consignent. */
const CLES_HISTORIQUES = [
  'studio', 'lifestyle', 'editorial', 'nature', 'bold', 'cinematic', 'flatlay', 'energy',
  'preuve', 'temoignage', 'comparatif', 'promo', 'main', 'affiche',
];
const RECETTES_PACK = ['photo_clean', 'clay_playful', 'paper_layers', 'three_d_soft', 'editorial_flat', 'retro_cartoon', 'ugc_natural', 'technical_demo'];

/** Une ligne qui dicte un registre typographique ou une disposition de copie. */
const LIGNE_TYPO = /^(Typography|Layout)\s*:/im;

describe('L1 · catalogue unique des styles', () => {
  it('les clés sont uniques et les 14 clés historiques sont présentes, plus les 8 recettes du pack', () => {
    const ids = CATALOGUE_STYLES.map((s) => s.id);
    expect(new Set(ids).size, 'clé de style en double dans le catalogue').toBe(ids.length);
    for (const k of CLES_HISTORIQUES) expect(ids, `clé historique « ${k} » absente du catalogue`).toContain(k);
    for (const k of RECETTES_PACK) expect(ids, `recette « ${k} » absente du catalogue`).toContain(k);
    expect(ids.length).toBe(22);
    expect(violationsCatalogueStyles(CATALOGUE_STYLES)).toEqual([]);
  });

  it('aucun fragment vide · chaque fragment présent porte du texte', () => {
    for (const s of CATALOGUE_STYLES) {
      for (const [nom, val] of Object.entries(s.fragments)) {
        expect(typeof val === 'string' && val.trim().length > 0, `style « ${s.id} » : fragment ${nom} vide`).toBe(true);
      }
    }
  });

  it('le bloc d’une direction en entière est EXACTEMENT ses cinq fragments, et sans typo en calques et en image clé', () => {
    for (const d of AD_DIRECTIONS) {
      const s = styleParId(d.key)!;
      expect(blocStyle(s, 'entiere')).toBe(directionPrompt(d));
      expect(blocStyle(s, 'calques')).toBe(directionScenePrompt(d));
      expect(blocStyle(s, 'image_cle')).toBe(directionScenePrompt(d));
    }
  });

  it('le bloc calques (et image clé) ne contient jamais de consigne de typographie ni de disposition', () => {
    for (const s of CATALOGUE_STYLES) {
      for (const m of ['calques', 'image_cle'] as const) {
        const b = blocStyle(s, m);
        expect(b, `style « ${s.id} » non admis en ${m}`).not.toBeNull();
        expect(LIGNE_TYPO.test(b!), `style « ${s.id} » : consigne de typographie dans le bloc ${m}`).toBe(false);
        if (s.fragments.typo) expect(b!.includes(s.fragments.typo), `style « ${s.id} » : registre typographique dans le bloc ${m}`).toBe(false);
        if (s.fragments.disposition) expect(b!.includes(s.fragments.disposition), `style « ${s.id} » : disposition dans le bloc ${m}`).toBe(false);
      }
    }
  });

  it('en entière, la typographie et la disposition reviennent · une recette (sans typo) n’y est pas admise', () => {
    const s = styleParId('editorial')!;
    const b = blocStyle(s, 'entiere')!;
    expect(b).toContain(`Typography: ${s.fragments.typo}`);
    expect(b).toContain(`Layout: ${s.fragments.disposition}`);
    const r = styleParId('clay_playful')!;
    expect(styleAdmis(r, 'entiere')).toBe(false);
    expect(blocStyle(r, 'entiere')).toBeNull();
    expect(blocStyle(r, 'calques')).toBe('Scene: décor simple aux formes arrondies\nLighting: lumière douce et ombres courtes\nFinish: pâte modelée mate, volumes légèrement irréguliers');
  });

  it('l’empreinte est déterministe et change dès qu’un fragment change', () => {
    const s = styleParId('cinematic')!;
    const copie: StyleCreatif = JSON.parse(JSON.stringify(s));
    expect(empreinteStyle(copie)).toBe(empreinteStyle(s));
    expect(empreinteStyle(s)).toMatch(/^[a-f0-9]{64}$/);
    for (const k of ['scene', 'lumiere', 'finition', 'typo', 'disposition'] as const) {
      const m: StyleCreatif = { ...s, fragments: { ...s.fragments, [k]: `${s.fragments[k]} ` } };
      expect(empreinteStyle(m), `empreinte inchangée quand le fragment ${k} change`).not.toBe(empreinteStyle(s));
    }
    expect(empreinteStyle({ ...s, version: '1.0.1' })).not.toBe(empreinteStyle(s));
    expect(empreinteStyle({ ...s, modes: ['calques'] })).not.toBe(empreinteStyle(s));
    const empreintes = new Set(CATALOGUE_STYLES.map(empreinteStyle));
    expect(empreintes.size).toBe(CATALOGUE_STYLES.length);
  });

  it('le bloc ne dépend que du style et du mode · même entrée, même bloc, aucune donnée de plan (style figé au niveau du projet)', () => {
    expect(blocStyle.length, 'blocStyle prend une entrée de plus que (style, mode)').toBe(2);
    for (const s of CATALOGUE_STYLES) {
      for (const m of s.modes) {
        const copie: StyleCreatif = JSON.parse(JSON.stringify(s));
        expect(blocStyle(copie, m), `style « ${s.id} » : bloc ${m} non déterministe`).toBe(blocStyle(s, m));
      }
    }
  });

  it('aucune marque déposée dans le catalogue · « briques », jamais « LEGO »', () => {
    const texte = JSON.stringify(CATALOGUE_STYLES);
    expect(/\blego\b/i.test(texte), 'marque déposée « LEGO » dans le catalogue des styles').toBe(false);
  });

  it('la règle de validation rejette ce qu’elle doit rejeter', () => {
    const s = styleParId('studio')!;
    expect(violationsCatalogueStyles([s, s])).toContain('style « studio » : clé en double');
    expect(violationsCatalogueStyles([{ ...s, fragments: { ...s.fragments, lumiere: '  ' } }])).toContain('style « studio » : fragment lumiere vide');
    const sansTypo = { ...s, fragments: { scene: s.fragments.scene, lumiere: s.fragments.lumiere, finition: s.fragments.finition } };
    expect(violationsCatalogueStyles([sansTypo])).toContain('style « studio » : admis en entiere sans les fragments que ce mode exige');
    expect(MODES_STYLE).toEqual(['entiere', 'calques', 'image_cle']);
    expect(styleParId('inconnu')).toBeNull();
    expect(styleParId(null)).toBeNull();
  });
});
