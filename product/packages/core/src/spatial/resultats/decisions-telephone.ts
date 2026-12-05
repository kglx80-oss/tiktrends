/**
 * « À décider » (`/adsmap/decisions`) au TÉLÉPHONE · une décision par bloc
 * empilé. Pur.
 *
 * La ligne d'une décision reprend `.tl .ev` de la maquette · une grille
 * `auto minmax(0,1fr) auto` (`spatial.css`, figée), sans règle téléphone. La
 * pastille de type et les trois gestes gardent leur largeur, le titre prend ce
 * qui reste. Mesuré au banc (main 6cb383ab, Chromium, décisions du semis) ·
 *
 * MESURE_DECISIONS
 *
 * Au téléphone, la ligne passe en UNE colonne · la pastille, puis le titre et
 * son action sur toute la largeur, puis les gestes, alignés à gauche comme le
 * texte. L'ordre de lecture reste celui du document. Le bureau et le rendu
 * serveur ne reçoivent rien · la grille de la maquette tient.
 */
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
