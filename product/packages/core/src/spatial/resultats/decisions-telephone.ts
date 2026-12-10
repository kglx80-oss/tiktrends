/**
 * « À décider » (`/adsmap/decisions`) au TÉLÉPHONE · une décision par bloc
 * empilé. Pur.
 *
 * La ligne d'une décision reprend `.tl .ev` de la maquette · une grille
 * `auto minmax(0,1fr) auto` (`spatial.css`, figée), sans règle téléphone. La
 * pastille de type et les trois gestes gardent leur largeur, le titre prend ce
 * qui reste. Mesuré au banc (Chromium, deux décisions du semis, compte admin,
 * largeurs À L'ÉCRAN sous le zoom 0,95 de Résultats) · avant · main 6cb383ab ;
 * après · ce module, branche fusionnée avec main 080da39d ·
 *
 * | écran     | colonne du titre | lignes « Valider le verdict de B2 v1 » | lignes « Angle jamais testé : « nous contre eux » » |
 * | --------- | ---------------- | -------------------------------------- | --------------------------------------------------- |
 * | 390 avant | 0 px             | 5                                      | 7                                                   |
 * | 390 après | 296 px           | 1                                      | 1                                                   |
 * | 360 avant | 0 px             | 5                                      | 7                                                   |
 * | 360 après | 266 px           | 1                                      | 1                                                   |
 * | 1440      | 560 et 680 px    | 1                                      | 1 (identique avant et après, au pixel)              |
 *
 * La pastille garde 111 à 115 px, les gestes 128 à 162 px · dans la grille de
 * la maquette, la colonne du titre (`minmax(0,1fr)`) tombait à zéro.
 *
 * Au téléphone, la ligne passe en UNE colonne · la pastille, puis le titre et
 * son action sur toute la largeur, puis les gestes, alignés à gauche comme le
 * texte. L'ordre de lecture reste celui du document. Le bureau et le rendu
 * serveur ne reçoivent rien · la grille de la maquette tient.
 */
/** Le tableau mesuré ci-dessus, en données · la garde web le relit (colonne du titre en px, lignes de chaque titre). */
export const MESURE_DECISIONS_TELEPHONE = {
  390: { avant: { colonneTitre: 0, lignesTitre: [5, 7] }, apres: { colonneTitre: 296, lignesTitre: [1, 1] } },
  360: { avant: { colonneTitre: 0, lignesTitre: [5, 7] }, apres: { colonneTitre: 266, lignesTitre: [1, 1] } },
} as const;

export const STYLE_DECISION_TELEPHONE = {
  /** La ligne `.ev` · une seule colonne qui ne déborde jamais (`minmax(0, 1fr)`). */
  ligne: { gridTemplateColumns: 'minmax(0, 1fr)' },
  /** La pastille de type · sa largeur de texte, pas toute la ligne. */
  pastille: { justifySelf: 'start' },
  /** Les gestes · sous le titre, alignés sur lui. */
  gestes: { justifyContent: 'flex-start' },
} as const satisfies Record<string, Readonly<Record<string, string>>>;

/** Le style d'une partie de la ligne · rien au bureau (la maquette), la colonne unique au téléphone. */
export function styleDecision(partie: keyof typeof STYLE_DECISION_TELEPHONE, telephone: boolean): Readonly<Record<string, string>> | undefined {
  return telephone ? STYLE_DECISION_TELEPHONE[partie] : undefined;
}
