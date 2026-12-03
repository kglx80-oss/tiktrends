import { contrasteCouleurs, lireCouleurCss, SEUILS_CONTRASTE } from '../themes';

/**
 * Spatial · les écrans d'authentification (connexion, inscription, mot de
 * passe oublié, réinitialisation, invitation) portent la DA de l'outil · du
 * verre sombre dépoli posé sur un fond flouté.
 *
 * Ces écrans vivent HORS de l'arbre Spatial (ils chargent `globals.css`, jamais
 * `spatial.css` · garde `spatial-fondation`) et sans marque connectée, donc sans
 * créa à flouter. `AuthShell` pose le décor en style en ligne avec les valeurs
 * ci-dessous, recopiées de `spatial.css` (le fond `.bg2` de la coquille sans
 * créa, l'accent de `:root`, le verre, les arêtes, l'ombre, le flou, la police)
 * · la garde `spatial-connexion-aero` refuse tout écart avec la feuille.
 *
 * Deux surfaces sont plus sombres que le verre de la maquette (`--glass`, 10 %
 * de blanc) · c'est MESURÉ, pas un goût. Posé sur le halo d'accent le plus clair
 * du fond, le verre de la maquette laisse le gris tertiaire (`--fg3`) à 3,6:1 et
 * le rose d'accent à 2,5:1, sous le 4,5:1 du texte. La carte prend la teinte de
 * l'infobulle du rail (`#1b2433`, ici à 60 %), le panneau de pitch la même à
 * 50 % sous le lavis d'accent de `.tile`. Tableau mesuré dans
 * `test/spatial-connexion-aero.test.ts` (pire cas · halo à son pic, voile le
 * plus léger, le flou de l'arrière-plan ignoré, ce qui ne fait que le lisser).
 */

/** Les valeurs de la feuille, telles quelles (`spatial.css`). */
export const AERO_FEUILLE = {
  /** `--ink` · le fond de page et l'encre posée sur l'accent. */
  encre: '#0b1220',
  /** `--fg` · le texte principal. */
  texte: '#ffffff',
  /** `--fg2` · le texte secondaire. */
  texte2: '#ffffffb8',
  /** `--edge` · l'arête d'une fenêtre de verre. */
  arete: '#ffffff2e',
  /** `--edge2` · l'arête d'une tuile. */
  arete2: '#ffffff1f',
  /** `:root{--acc;--acc2}` · l'accent de la coquille hors section (le même que le logo du rail et le favicon). */
  accent: '#f43f73',
  accent2: '#ff8a3d',
  /** `--good`, `--bad` · statuts. */
  bon: '#7ef0b0',
  mauvais: '#ff9b9b',
  /** `--blur`, `--sh` · le dépoli et l'ombre d'une fenêtre. */
  flou: 'blur(40px) saturate(1.6)',
  ombre: '0 30px 60px -30px #00000099,inset 0 1px 0 #ffffff40',
  /** `--sf`, `--sfd` · la police système Apple. */
  police: '-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",Helvetica,Arial,sans-serif',
  policeTitre: '-apple-system,BlinkMacSystemFont,"SF Pro Display","Helvetica Neue",Helvetica,Arial,sans-serif',
  /** `.bg2` (bloc « chaque module a sa teinte ») avec l'accent de `:root` résolu · le fond de la coquille sans créa. */
  halos: 'radial-gradient(55% 45% at 8% 0%,color-mix(in srgb,#f43f73 40%,transparent),transparent 70%),'
    + 'radial-gradient(45% 45% at 98% 18%,color-mix(in srgb,#ff8a3d 32%,transparent),transparent 70%),'
    + 'radial-gradient(60% 55% at 45% 112%,#7c3aed40,transparent 70%),'
    + 'linear-gradient(180deg,#0b122040,#0b1220b3)',
} as const;

/** Les valeurs propres aux écrans de connexion · chacune mesurée (voir l'en-tête). */
export const AERO_CONNEXION = {
  /** Le verre de la carte formulaire · l'infobulle du rail (`#1b2433`) à 60 %. */
  verreCarte: '#1b243399',
  /** Le verre du panneau de pitch · la même teinte à 50 %, sous le lavis d'accent de `.tile`. */
  verrePitch: '#1b243380',
  /** Le texte tertiaire (méta, liens discrets) · 65 % de blanc, `--fg3` (50 %) tombe sous 4,5:1. */
  texte3: '#ffffffa6',
  /** Le texte d'accent (liens, mot mis en avant, anneau de focus) · l'accent éclairci, l'accent pur tombe à 2,5:1. */
  accentTexte: '#ffa3bd',
  /** Le fond d'un champ · `.field input` de la maquette. */
  fondChamp: '#0b122040',
  /** La bordure d'un champ · 45 % de blanc, l'arête de la maquette (`--edge2`) reste sous 3:1 (WCAG 1.4.11). */
  bordureChamp: '#ffffff73',
} as const;

/** Le fond le plus clair qu'un texte puisse avoir sous lui · un halo à son pic, puis le voile le plus léger. */
const HALOS_PIC = ['#f43f7366', '#ff8a3d52', '#7c3aed40'] as const;
const VOILE_MIN = '#0b122040';

function poser(dessus: string, fond: string): string {
  const [r, g, b, a] = lireCouleurCss(dessus);
  const [fr, fg, fb] = lireCouleurCss(fond);
  const m = (x: number, y: number) => Math.round(x * a + y * (1 - a));
  return `rgb(${m(r, fr)},${m(g, fg)},${m(b, fb)})`;
}

/** Les fonds opaques que l'œil voit sous une surface de verre, un par halo. */
export function fondsSousVerre(verre: string): string[] {
  return HALOS_PIC.map((h) => poser(verre, poser(VOILE_MIN, poser(h, AERO_FEUILLE.encre))));
}

export interface MesureContraste { surface: string; texte: string; ratio: number; seuil: number }

/**
 * Chaque texte (ou bordure de contrôle) des écrans de connexion, mesuré sur sa
 * surface au pire halo. Le seuil est celui de sa nature (texte 4,5, interface 3).
 */
export function contrastesConnexion(): MesureContraste[] {
  const carte = AERO_CONNEXION.verreCarte;
  const pitch = AERO_CONNEXION.verrePitch;
  const textes: Array<[string, string, number]> = [
    ['texte', AERO_FEUILLE.texte, SEUILS_CONTRASTE.texte],
    ['texte2', AERO_FEUILLE.texte2, SEUILS_CONTRASTE.texte],
    ['texte3', AERO_CONNEXION.texte3, SEUILS_CONTRASTE.texte],
    ['accentTexte', AERO_CONNEXION.accentTexte, SEUILS_CONTRASTE.texte],
  ];
  const out: MesureContraste[] = [];
  for (const [surface, verre] of [['carte', carte], ['pitch', pitch]] as const) {
    // Le lavis d'accent de `.tile` (16 % de l'accent dans l'angle) se pose sur le verre du pitch.
    const fonds = fondsSousVerre(verre).map((f) => (surface === 'pitch' ? poser('#f43f7329', f) : f));
    for (const [nom, couleur, seuil] of textes) {
      out.push({ surface, texte: nom, seuil, ratio: Math.min(...fonds.map((f) => contrasteCouleurs(couleur, f))) });
    }
  }
  const fondsCarte = fondsSousVerre(carte);
  out.push({ surface: 'carte', texte: 'bordureChamp', seuil: SEUILS_CONTRASTE.interface, ratio: Math.min(...fondsCarte.map((f) => contrasteCouleurs(AERO_CONNEXION.bordureChamp, f))) });
  // Le message d'erreur et celui de réussite · leur texte sur leur propre lavis (10 %).
  out.push({ surface: 'carte', texte: 'erreur', seuil: SEUILS_CONTRASTE.texte, ratio: Math.min(...fondsCarte.map((f) => contrasteCouleurs(AERO_FEUILLE.mauvais, poser(`${AERO_FEUILLE.mauvais}1a`, f)))) });
  out.push({ surface: 'carte', texte: 'reussite', seuil: SEUILS_CONTRASTE.texte, ratio: Math.min(...fondsCarte.map((f) => contrasteCouleurs(AERO_FEUILLE.bon, poser(`${AERO_FEUILLE.bon}1a`, f)))) });
  // Le bouton principal · l'encre sur chaque bout du dégradé d'accent.
  for (const bout of [AERO_FEUILLE.accent, AERO_FEUILLE.accent2]) {
    out.push({ surface: `bouton ${bout}`, texte: 'encre', seuil: SEUILS_CONTRASTE.texte, ratio: contrasteCouleurs(AERO_FEUILLE.encre, bout) });
  }
  return out;
}
