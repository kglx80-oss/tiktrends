/**
 * Spatial · l'EN-TÊTE d'une vue au téléphone (`header.top`) et le champ de la
 * palette ⌘K. Pur.
 *
 * Ce que la maquette fait à 390 px (banc, 114 routes, groupe G2) · le titre et
 * son sous-titre, puis les outils (recherche, cloche, crédits, avatar) passent
 * à la ligne SOUS le titre, alignés à droite, sur une rangée à eux (~60 px de
 * haut). La recherche, elle, est masquée (`.search{display:none}` sous 760 px)
 * · la palette n'est plus atteignable qu'au clavier, c'est-à-dire jamais au
 * téléphone.
 *
 * Les outils ne tiennent pas tous sur la ligne du titre · mesuré à 300 px de
 * vue (360 d'écran) et 330 (390) ·
 *
 * | outils sur la ligne du titre          | largeur | reste au titre (360 · 390) |
 * | ------------------------------------- | ------- | -------------------------- |
 * | recherche, cloche, crédits, avatar    | 242 px  | 48 · 78 px                 |
 * | recherche, cloche, avatar             | 144 px  | 146 · 176 px               |
 *
 * Avec les crédits, un titre de 25 px tient 3 à 6 lettres par ligne · sans, une
 * ligne pour « Bonjour Alex », deux au plus pour les titres longs. Les crédits
 * se REGROUPENT donc dans le menu profil, au téléphone seulement (même
 * pastille, même lien vers les forfaits, un geste de plus) · le bureau ne
 * change pas.
 *
 * Hauteur de l'en-tête mesurée au banc (application construite, Chromium) ·
 *
 * | écran                         | avant  | après |
 * | ----------------------------- | ------ | ----- |
 * | Accueil, Studios · 390        | 121 px | 70 px |
 * | Tour de contrôle · 390 et 360 | 121 px | 82 px |
 * | Studios · 360                 | 142 px | 91 px |
 * | Jarvis (variante courte)      | 142 px | 91 px |
 * | tout écran · 1440             | 63 px  | 63 px |
 *
 * Compromis assumé · un SAUT à l'hydratation. Le rendu serveur ne connaît pas
 * l'écran · il sert l'en-tête du bureau (la parité avec la maquette), et le
 * format téléphone n'est lu qu'au montage (`useTelephone`, `matchMedia`).
 * Au premier affichage d'une page chargée à froid, l'en-tête passe donc de
 * 121 à 70 px et le contenu remonte d'environ 51 px, une fois. C'est le même
 * mécanisme, et le même compromis, que les cibles tactiles (`cibles-tactiles`,
 * posées par la coquille au montage). Une navigation dans l'application ne
 * saute pas (la coquille est déjà montée). L'éviter demanderait de connaître
 * l'écran côté serveur (Client Hints) · hors de ce lot.
 *
 * Le titre reprend la taille que la maquette lui donne au téléphone
 * (`@media (max-width:760px){… .top h1{font-size:25px} …}`) · une règle posée
 * PLUS LOIN dans la feuille (`.top h1{font-size:32.5px}`, sans media) la
 * masque, par l'ordre de la cascade. La garde web relit les deux règles.
 */

export type VarianteOutilsEnTete = 'complets' | 'credits';
export type OutilEnTete = 'recherche' | 'cloche' | 'credits' | 'profil';

/**
 * Les outils de l'en-tête, dans l'ordre · `credits` · la variante courte de la
 * maquette (Jarvis) · crédits et avatar affiché, partout (deux pastilles
 * tiennent sur la ligne du titre).
 */
export function outilsEnTete(variante: VarianteOutilsEnTete, telephone: boolean): readonly OutilEnTete[] {
  if (variante === 'credits') return ['credits', 'profil'];
  return telephone ? ['recherche', 'cloche', 'profil'] : ['recherche', 'cloche', 'credits', 'profil'];
}

/** Les crédits vivent dans le menu profil quand l'en-tête complet ne les porte pas (téléphone). */
export function creditsDansMenuProfil(telephone: boolean): boolean {
  return !outilsEnTete('complets', telephone).includes('credits');
}

/** La taille du titre au téléphone · la règle mobile de la maquette (px). */
export const TITRE_EN_TETE_TELEPHONE_PX = 25;

/**
 * Le plus court mot que la césure peut couper (`hyphenate-limit-chars`). La
 * maquette équilibre le titre (`text-wrap:balance`) · avec `hyphens:auto`, le
 * navigateur coupait un mot qui TIENT dans la colonne pour égaliser les
 * lignes · « Nou- / veau projet » à 390 et 360 (relevé n° 2), et l'Accueil
 * « Bon- / jour Kevin » (« Bonjour Marie » aussi) à 360, « Bon- / jour Bo » à
 * 320 · tous les titres passent par cette règle (`EnTete`). Mesuré au banc
 * (main 6cb383ab, Chromium, les 70 écrans sans paramètre, 320, 360 et 390 px) ·
 * un mot de 7 lettres à 25 px fait ≈ 98 px, la colonne la plus étroite 107
 * (320 px) · un mot de moins de 8 lettres tient toujours, il ne se coupe donc
 * plus · « Bonjour » non plus, quel que soit le prénom (Kevin, Kévin,
 * Marie, Bo, Alex, Léa, Fondateur, Guillaume essayés à 320, 360 et 390).
 * Avec 8 · à 390, seul « Nouveau projet » change (« Nouveau /
 * projet ») ; à 360 et 320, cinq autres titres se répartissent autrement sur
 * leurs lignes (« Pubs du / moment » au lieu de « Pubs / du moment »), et les
 * mots longs se coupent toujours (« Apprentissages », « Connaissances »,
 * « Interrupteurs ») · aucun titre ne déborde de sa colonne, avant comme après.
 */
export const MOT_SECABLE_MIN_LETTRES = 8;

/**
 * Safari (donc tout iPhone) ignore `hyphenate-limit-chars` · « Nou-veau » et
 * « Bon-jour » y restaient coupés (relecture de #1190). La règle qui marche
 * partout · au téléphone, `EnTete` enveloppe chaque mot de moins de
 * `MOT_SECABLE_MIN_LETTRES` lettres dans un `<span>` sans césure
 * (`STYLE_MOT_INSECABLE`) ; les mots longs gardent `hyphens:auto` (ils ne
 * tiennent pas toujours dans la colonne). `hyphenate-limit-chars` reste posé
 * sur le titre, en filet, sans qu'on compte dessus.
 */
export const STYLE_MOT_INSECABLE = { hyphens: 'manual', WebkitHyphens: 'manual' } as const satisfies Readonly<Record<string, string>>;

export interface SegmentTitre {
  texte: string;
  /** Un mot de moins de `MOT_SECABLE_MIN_LETTRES` lettres · jamais coupé par la césure. */
  insecable: boolean;
}

/** Les lettres d'un mot (apostrophes, chiffres et ponctuation ne comptent pas), en graphèmes normalisés. */
const lettres = (mot: string) => [...mot.normalize('NFC')].filter((c) => /\p{L}/u.test(c)).length;

/**
 * Le titre découpé pour le rendu au téléphone · les blancs sont gardés tels
 * quels, chaque mot court est un segment `insecable`, le reste est regroupé.
 * `segmentsTitre(t).map((x) => x.texte).join('')` redonne `t`.
 */
export function segmentsTitre(titre: string): SegmentTitre[] {
  const out: SegmentTitre[] = [];
  for (const morceau of titre.split(/(\s+)/)) {
    if (!morceau) continue;
    const n = /\s/.test(morceau) ? 0 : lettres(morceau);
    const insecable = n > 0 && n < MOT_SECABLE_MIN_LETTRES;
    const dernier = out[out.length - 1];
    if (!insecable && dernier && !dernier.insecable) dernier.texte += morceau;
    else out.push({ texte: morceau, insecable });
  }
  return out;
}

/**
 * Les styles en ligne de l'en-tête au téléphone (propriétés React). Le bureau
 * et le rendu serveur n'en reçoivent aucun · la parité avec la maquette tient.
 * L'en-tête devient une grille de deux colonnes ·
 *
 *   [ titre ················ | outils ]
 *   [ sous-titre, toute la largeur    ]
 *
 *  · `entete` · la grille · la colonne du titre prend la place qui reste et
 *    peut rétrécir (`minmax(0, 1fr)`, sans quoi un titre long pousse les
 *    outils hors de la vue) ; les outils gardent leur largeur ;
 *  · `titre` · la boîte `.ttl` s'efface (`display:contents`) · titre et
 *    sous-titre deviennent deux cases de la grille. Sans cela, le sous-titre
 *    restait dans la colonne étroite du titre (mesuré au banc à 390 · « Tour de
 *    contrôle · vue d'ensemble » sur deux lignes, 20 px de gagnés seulement) ;
 *  · `h1` · ligne 1, colonne 1, centré sur les outils, à la taille mobile de la
 *    maquette. Un titre d'un seul long mot ne tient pas dans la colonne (≈ 146 px
 *    à 360, ≈ 106 à 320 · « Apprentissages » fait 183 px à 25 px, « Hypothèses »
 *    141, « Concurrents » 145, mesuré) · il se COUPE AVEC UN TRAIT D'UNION
 *    (`hyphens:auto`, dictionnaire de la langue du document, `lang="fr"` ;
 *    `-webkit-hyphens` pour Safari avant 17). `overflow-wrap:break-word` reste
 *    en filet · un mot hors dictionnaire (nom de projet saisi) se coupe sans
 *    trait plutôt que de déborder sur les outils ; `sous` · ligne 2, toute la
 *    largeur ;
 *  · `outils` · ligne 1, colonne 2, écart serré ;
 *  · `recherche` · le bouton de la maquette (`.search`, couleurs des deux
 *    thèmes comprises) réduit à son icône, un rond · l'icône prend l'encre
 *    principale (`--fg`), celle de la cloche. Sa TAILLE n'est pas posée ici ·
 *    `.search` est une primitive tactile (`cibles-tactiles`), la coquille lui
 *    donne sa cible (`min-width` et `min-height`, qui remplacent aussi le
 *    `min-width:210px` de la feuille) sous le zoom de la vue · 44 px à l'écran,
 *    Veille comprise (une taille fixe de 44 n'y faisait que 39,6, mesuré).
 */
export const STYLE_EN_TETE_TELEPHONE = {
  entete: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: '10px', rowGap: '6px', alignItems: 'center' },
  titre: { display: 'contents' },
  h1: { gridColumn: '1', gridRow: '1', fontSize: `${TITRE_EN_TETE_TELEPHONE_PX}px`, hyphens: 'auto', WebkitHyphens: 'auto', hyphenateLimitChars: `${MOT_SECABLE_MIN_LETTRES}`, overflowWrap: 'break-word' },
  sous: { gridColumn: '1 / -1', gridRow: '2' },
  outils: { gridColumn: '2', gridRow: '1', gap: '6px' },
  recherche: {
    display: 'grid', placeContent: 'center', padding: '0', borderRadius: '50%', color: 'var(--fg)',
  },
} as const satisfies Record<string, Readonly<Record<string, string>>>;

/**
 * Le champ de la palette · l'indication de la maquette ne tient pas au
 * téléphone. Mesuré au banc (Chromium, `500 16.5px` de la feuille, police de
 * repli) · place offerte au texte du champ ·
 *
 * | écran  | place  | « Rechercher une page, un projet, une action… » (355 px) | « Page, projet ou action… » (187 px) |
 * | ------ | ------ | -------------------------------------------------------- | ------------------------------------ |
 * | 320 px | 238 px | coupée                                                   | 79 %                                 |
 * | 360 px | 278 px | coupée                                                   | 67 %                                 |
 * | 390 px | 308 px | coupée                                                   | 61 %                                 |
 *
 * Le nom du champ (`aria-label`) reste « Rechercher » · seule l'indication
 * visible change, au téléphone seulement.
 */
export const INDICATION_PALETTE = 'Rechercher une page, un projet, une action…';
export const INDICATION_PALETTE_TELEPHONE = 'Page, projet ou action…';
/** La plus longue indication qui tient à 320 px avec 20 % de marge · 238 × 0,8 ÷ 8,1 px par signe (moyenne mesurée sur les cinq candidates). */
export const INDICATION_PALETTE_TELEPHONE_MAX_SIGNES = 23;

export function indicationPalette(telephone: boolean): string {
  return telephone ? INDICATION_PALETTE_TELEPHONE : INDICATION_PALETTE;
}
