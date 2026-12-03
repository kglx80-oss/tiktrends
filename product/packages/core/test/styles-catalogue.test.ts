import { describe, it, expect } from 'vitest';
import {
  CATALOGUE_STYLES, blocStyle, empreinteStyle, formeEmpreinteStyle, styleParId, styleAdmis, violationsCatalogueStyles, MODES_STYLE, VERSIONS_DIRECTIONS,
  type StyleCreatif,
} from '../src/studios/styles/catalogue';
import { AD_DIRECTIONS, directionPrompt, directionScenePrompt } from '../src/ad-directions';
import { empreinteContenu } from '../src/studios/version';

/** Les 14 clés des directions, telles que les recettes produites et les essais d'ambiance les consignent. */
const CLES_HISTORIQUES = [
  'studio', 'lifestyle', 'editorial', 'nature', 'bold', 'cinematic', 'flatlay', 'energy',
  'preuve', 'temoignage', 'comparatif', 'promo', 'main', 'affiche',
];
const RECETTES_PACK = ['photo_clean', 'clay_playful', 'paper_layers', 'three_d_soft', 'editorial_flat', 'retro_cartoon', 'ugc_natural', 'technical_demo'];

/**
 * Les empreintes CONSIGNÉES, une par (id, version) · une retouche du texte
 * d'un style (fragment, gabarit du bloc, modes) change son empreinte : elle
 * n'est admise qu'en montant SA version et en consignant la nouvelle ligne ici.
 */
const EMPREINTES_CONSIGNEES: Readonly<Record<string, string>> = {
  'studio@1.0.0': '249a324daf55b51b17a6021accefb7dacc86df30858012f5ad6f26b2dbcdc38b',
  'lifestyle@1.0.0': '4a0a8f7c45752eacf7dd920eb8676c7495a9d238b9bdef598b5fa2e31350307a',
  'editorial@1.0.0': '85d9354920f06d6e76713f8d2dcd21e0ec347c4abfc7bc6d7f162e255c80f90d',
  'nature@1.0.0': '6e006b7e6d96fc4dde85c804fbb22e42666c8c29e867d6768a3e9600d0b30815',
  'bold@1.0.0': '93ebe9bf31dc73628201abf9acc83c4c07e6617c45e8cdd61a2aa84ff80a314e',
  'cinematic@1.0.0': '5adb6951ffa33e608e859cc6b65de8882c60495d6cc3c934b11fc2a9373f60ba',
  'flatlay@1.0.0': '3320bce7e2d1728e0de4762cb7c4a8f73d897d7cdf163634904d0388e3a1c09d',
  'energy@1.0.0': 'a4df55d590beec04bc130aa82bf71b5cf9e76fd428a52ec47ebfe373f163ae0d',
  'preuve@1.0.0': 'aa51a7fa68ce0f63600af32ab496cc45dd20f58863e87d0700ea2fa78c6aff07',
  'temoignage@1.0.0': 'c4e4b0816053ec6aea9359b491bec88e9373320ef40c62002bf98fcaa832178e',
  'comparatif@1.0.0': '039df4257a4a770f859eb27f78f0e8d8ee4544100e2f0babe4c759f03aca3291',
  'promo@1.0.0': '5e64066f63d7703daecb2de6fadc1fcc320c575d9427789edfce12e589e40333',
  'main@1.0.0': 'bed76a6d9f3bdc361ef38d7198f756dbf5b2ab682e5345f84f73b5e3af1d7e09',
  'affiche@1.0.0': 'f0df8e5597795b23709514ad47b7bb1a6821c01f52f40b456a20f779015ef8d1',
  'photo_clean@1.0.0': '50adb51534cf0bb37a9eae432c0996add2593306fd9fa8a6ef840b58b5bc48d9',
  'clay_playful@1.0.0': '8d27fec51bf18656c8d6d09e0c97d5213e391964aacda49e3b7f599964927b34',
  'paper_layers@1.0.0': '3bec44b0405e1d03f46eb8100aa720fd69dd8b0c29fcea8b4de878aea445561d',
  'three_d_soft@1.0.0': '83626fbd52d058bb993dbcdcd459ca0047fcf862c53d9f4890155cdb7902f870',
  'editorial_flat@1.0.0': '296033ca14a729738619d2df968db530f63d168042a93a553092af7b1e0a6476',
  'retro_cartoon@1.0.0': '1d03c6146d6b97bd138048b9c47aa518df9e620889d12689549172364806dd53',
  'ugc_natural@1.0.0': '2e746dddc52c7f878f306c056c89020e50ef3c00d4683fc4bf16da3ab937623e',
  'technical_demo@1.0.0': '72ce8dc10a3eff388812a734b4f953f90c1fae3cd0871bf3d8f20eb4ced537df',
};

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

  it('aucune marque déposée dans le catalogue · « briques », jamais la marque (singulier ou pluriel)', () => {
    // Le motif est construit sans écrire la marque en clair dans le dépôt.
    const marque = new RegExp(`\\b${['l', 'e', 'g', 'o'].join('')}s?\\b`, 'i');
    expect(marque.test('des briques façon ' + ['L', 'E', 'G', 'O', 'S'].join('')), 'le motif ne reconnaît pas le pluriel').toBe(true);
    const texte = JSON.stringify(CATALOGUE_STYLES);
    expect(marque.test(texte), 'marque déposée dans le catalogue des styles').toBe(false);
  });

  it('toute retouche du texte d’un style monte sa version · empreinte consignée par (id, version)', () => {
    for (const s of CATALOGUE_STYLES) {
      const cle = `${s.id}@${s.version}`;
      expect(EMPREINTES_CONSIGNEES[cle], `style « ${cle} » : version non consignée · ajoute son empreinte à EMPREINTES_CONSIGNEES`).toBeDefined();
      expect(empreinteStyle(s), `style « ${cle} » : texte modifié sans monter sa version`).toBe(EMPREINTES_CONSIGNEES[cle]);
    }
  });

  it('l’empreinte hache le texte RÉELLEMENT envoyé · la forme hachée porte blocStyle(s, m) pour chaque mode admis (sans la table)', () => {
    for (const s of CATALOGUE_STYLES) {
      const forme = formeEmpreinteStyle(s);
      expect(empreinteStyle(s), `style « ${s.id} » : l’empreinte ne hache pas la forme exposée`).toBe(empreinteContenu(forme));
      for (const m of s.modes) {
        expect(forme.blocs.some(([mode, bloc]) => mode === m && bloc === blocStyle(s, m)), `style « ${s.id} » : le bloc ${m} envoyé n’est pas dans la forme hachée`).toBe(true);
      }
      expect(forme.blocs.map(([mode]) => mode)).toEqual([...s.modes]);
    }
  });

  it('chaque direction a SA version, écrite en littéral · ni direction sans version, ni version orpheline', () => {
    expect(Object.keys(VERSIONS_DIRECTIONS).sort(), 'VERSIONS_DIRECTIONS ne couvre pas exactement AD_DIRECTIONS').toEqual(AD_DIRECTIONS.map((d) => d.key).sort());
  });

  it('l’empreinte couvre le gabarit du bloc · un libellé ou un séparateur changé la change', () => {
    const s = styleParId('studio')!;
    expect(empreinteStyle(s)).toBe(EMPREINTES_CONSIGNEES['studio@1.0.0']);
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
