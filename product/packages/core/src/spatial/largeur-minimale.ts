/**
 * La largeur INCOMPRESSIBLE d'une composition, lue dans ses styles en ligne
 * rendus · ce qu'il lui faut au minimum avant de déborder de l'écran. Pur, sans
 * navigateur · une garde de rendu peut refuser une régression de débordement
 * en CI, là où la mesure Chromium (locale) n'est pas lancée.
 *
 * Le modèle, volontairement étroit (celui des coquilles en styles en ligne) ·
 *  · `box-sizing: border-box` partout (le préambule de Tailwind le pose) · une
 *    base, un `width` ou un `min-width` comptent bordure et rembourrage ;
 *  · une boîte ne descend jamais sous son rembourrage + ses bordures ;
 *  · une base de flex compte quand l'élément ne rétrécit pas (`flex-shrink: 0`) ;
 *  · un contenu qui déborde de sa boîte déborde aussi de la page · un
 *    `min-width: 0` ne retire pas le contenu incompressible des enfants ;
 *  · une feuille (boîte dont on ne décrit pas les enfants) doit déclarer son
 *    `min-width` · sans lui, son minimum est la largeur de son contenu, qu'on
 *    ne connaît pas ici · elle compte alors pour l'infini (une faute à corriger,
 *    pas à deviner) ;
 *  · un conteneur flex sans `wrap` additionne ses enfants et ses écarts, un
 *    conteneur qui passe à la ligne (ou un bloc) prend le plus large ;
 *  · un élément `position: fixed | absolute` sort du flux et ne compte pas.
 * Les longueurs lues · `px`, `0`, `vw`, et `clamp()`, `min()`, `max()` de
 * celles-ci, évaluées pour un écran donné. Une valeur illisible compte pour
 * l'infini, avec sa raison.
 */

export type StylesEnLigne = Readonly<Record<string, string>>;

/** Une boîte de la composition · ses styles rendus et, si on la décrit, ses enfants. */
export interface BoiteRendue {
  nom: string;
  style: StylesEnLigne;
  enfants?: ReadonlyArray<BoiteRendue>;
}

export interface LargeurMinimale {
  largeur: number;
  /** Une ligne par boîte · ce qui fixe son minimum. */
  detail: string[];
}

/** Lit un attribut `style` rendu (`a:b;c:d`) · les `;` entre parenthèses restent dans la valeur. */
export function lireStyleEnLigne(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let prof = 0;
  let cour = '';
  const pousser = () => {
    const i = cour.indexOf(':');
    if (i > 0) out[cour.slice(0, i).trim().toLowerCase()] = cour.slice(i + 1).trim();
    cour = '';
  };
  for (const c of s) {
    if (c === '(') prof++;
    if (c === ')') prof--;
    if (c === ';' && prof === 0) pousser();
    else cour += c;
  }
  pousser();
  return out;
}

/** Découpe aux séparateurs de premier niveau (hors parenthèses). */
function decouper(s: string, sep: RegExp): string[] {
  const out: string[] = [];
  let prof = 0;
  let cour = '';
  for (const c of s) {
    if (c === '(') prof++;
    if (c === ')') prof--;
    if (prof === 0 && sep.test(c)) {
      if (cour.trim()) out.push(cour.trim());
      cour = '';
    } else cour += c;
  }
  if (cour.trim()) out.push(cour.trim());
  return out;
}

/** Une longueur CSS en px pour un écran de `ecran` px · `null` si illisible. */
export function longueurPx(v: string, ecran: number): number | null {
  const s = v.trim().toLowerCase();
  if (s === '0') return 0;
  const n = /^(-?[\d.]+)(px|vw)$/.exec(s);
  if (n) return n[2] === 'px' ? Number(n[1]) : (Number(n[1]) * ecran) / 100;
  const f = /^(clamp|min|max)\((.*)\)$/.exec(s);
  if (f) {
    const args = decouper(f[2]!, /,/).map((a) => longueurPx(a, ecran));
    if (args.some((a) => a === null)) return null;
    const x = args as number[];
    if (f[1] === 'min') return Math.min(...x);
    if (f[1] === 'max') return Math.max(...x);
    if (x.length !== 3) return null;
    return Math.max(x[0]!, Math.min(x[1]!, x[2]!));
  }
  return null;
}

/** Gauche + droite d'un raccourci à 1 à 4 valeurs (`padding`), surchargé par les côtés explicites. */
function horizontal(style: StylesEnLigne, prop: 'padding', ecran: number): number | null {
  // 1 valeur · partout ; 2 ou 3 · la 2e est l'horizontale ; 4 · haut, droite, bas, gauche.
  const parts = style[prop] ? decouper(style[prop]!, /\s/) : [];
  const g = style[`${prop}-left`] ?? (parts.length ? (parts.length >= 4 ? parts[3] : parts.length >= 2 ? parts[1] : parts[0]) : '0');
  const d = style[`${prop}-right`] ?? (parts.length ? (parts.length >= 2 ? parts[1] : parts[0]) : '0');
  const a = longueurPx(g!, ecran);
  const b = longueurPx(d!, ecran);
  return a === null || b === null ? null : a + b;
}

/** Les bordures gauche et droite · le premier jeton de longueur du raccourci `border`. */
function bordures(style: StylesEnLigne, ecran: number): number {
  const largeurDe = (v: string | undefined) => {
    if (!v || v === 'none' || v === '0') return 0;
    for (const t of decouper(v, /\s/)) {
      const l = longueurPx(t, ecran);
      if (l !== null) return l;
    }
    return 0;
  };
  const tout = largeurDe(style.border);
  const g = style['border-left'] !== undefined ? largeurDe(style['border-left']) : tout;
  const d = style['border-right'] !== undefined ? largeurDe(style['border-right']) : tout;
  return g + d;
}

/** `flex` → [rétrécit ?, base en px ou null]. */
function flexDe(style: StylesEnLigne, ecran: number): { retrecit: boolean; base: number | null } {
  let retrecit = true;
  let base: number | null = null;
  if (style.flex) {
    const p = decouper(style.flex, /\s/);
    if (p.length === 3) { retrecit = Number(p[1]) !== 0; base = longueurPx(p[2]!, ecran); }
    if (p.length === 1 && p[0] === 'none') retrecit = false;
  }
  if (style['flex-shrink'] !== undefined) retrecit = Number(style['flex-shrink']) !== 0;
  if (style['flex-basis'] !== undefined) base = longueurPx(style['flex-basis'], ecran);
  return { retrecit, base };
}

const horsFlux = (b: BoiteRendue) => /^(fixed|absolute)$/.test(b.style.position ?? '');

/**
 * La largeur incompressible de `boite` pour un écran de `ecran` px, et le
 * détail de ce qui la fixe (une ligne par boîte qui pèse).
 */
export function largeurMinimale(boite: BoiteRendue, ecran: number): LargeurMinimale {
  const detail: string[] = [];
  const calc = (b: BoiteRendue): number => {
    const s = b.style;
    const pad = horizontal(s, 'padding', ecran);
    if (pad === null) { detail.push(`${b.nom} · rembourrage illisible « ${s.padding} »`); return Infinity; }
    const bord = bordures(s, ecran);
    const enfants = (b.enfants ?? []).filter((e) => !horsFlux(e));
    let contenu: number;
    if (b.enfants) {
      const flex = /flex/.test(s.display ?? '');
      const passeALaLigne = /^wrap/.test(s['flex-wrap'] ?? '');
      const mins = enfants.map(calc);
      if (flex && !passeALaLigne && !/column/.test(s['flex-direction'] ?? '')) {
        const ecart = s.gap ?? s['column-gap'];
        const e = ecart ? longueurPx(decouper(ecart, /\s/).slice(-1)[0]!, ecran) : 0;
        if (e === null) { detail.push(`${b.nom} · écart illisible « ${ecart} »`); return Infinity; }
        contenu = mins.reduce((a, x) => a + x, 0) + e * Math.max(0, mins.length - 1);
      } else contenu = Math.max(0, ...mins);
    } else if (s['min-width'] !== undefined) {
      contenu = 0;
    } else {
      detail.push(`${b.nom} · pas de min-width · son minimum est la largeur de son contenu, inconnue`);
      return Infinity;
    }
    const lu = (prop: 'min-width' | 'width') => {
      const v = s[prop];
      if (v === undefined || /%$|^auto$/.test(v)) return 0;
      const l = longueurPx(v, ecran);
      if (l === null) detail.push(`${b.nom} · ${prop} illisible « ${v} »`);
      return l ?? Infinity;
    };
    const { retrecit, base } = flexDe(s, ecran);
    const parts: Array<[string, number]> = [
      ['rembourrage et bordures + contenu', pad + bord + contenu],
      ['min-width', lu('min-width')],
      ['width', lu('width')],
      ['base de flex sans rétrécir', !retrecit && base !== null ? base : 0],
    ];
    const [raison, l] = parts.reduce((a, x) => (x[1] > a[1] ? x : a));
    detail.push(`${b.nom} · ${Math.round(l)} px (${raison})`);
    return l;
  };
  return { largeur: calc(boite), detail };
}
