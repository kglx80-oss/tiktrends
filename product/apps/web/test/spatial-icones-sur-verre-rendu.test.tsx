// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import {
  DEPARTS_SPATIAL, ICONES_SUR_VERRE, LIVRABLES_SPATIAL, contrasteCouleurs, encreSurAccent,
  type EtatNouveauProjet, type SectionSpatiale,
} from '@tiktrends/core';

/**
 * Spatial · une icône qui hérite de l'encre `--on` mais que la feuille pose sur le VERRE (`encre-corail`).
 *
 * Le motif (relecture de #1198, F1 et F2) · `.ico{background:dégradé;color:var(--on)}` porte l'encre ;
 * une règle plus forte (`.pickc .ico{background:#ffffff26}`) remplace le FOND sans remplacer la COULEUR ;
 * le trait (`svg.i{stroke:currentColor}`) garde l'encre du dégradé, sur le verre. Sous une encre sombre,
 * trait sombre sur verre sombre · 1,63:1 calculé sur « Nouveau projet », 12,08 en blanc avant #1198.
 *
 *  1 · la feuille est LUE · chaque porteur d'encre `--on` dont une règle plus forte repeint le fond sans
 *      reprendre l'encre doit figurer dans `ICONES_SUR_VERRE` (sélecteur, section, statut) · la liste ne
 *      peut pas grandir ;
 *  2 · chaque entrée `corrigee` a un TÉMOIN rendu · l'écran réel, l'encre lue sur l'élément (style en
 *      ligne, sinon la feuille, sinon l'encre de la section), le fond COMPOSÉ des couches de la feuille
 *      (verre de l'icône, carte, fenêtre) sur les deux extrêmes de l'image floutée (noir, blanc) · ≥ 3:1
 *      (élément graphique, WCAG 1.4.11), sombre et clair.
 */

const WEB = join(__dirname, '..');
const CSS_SOMBRE = readFileSync(join(WEB, 'spatial/spatial.css'), 'utf8');
const CSS_CLAIR = readFileSync(join(WEB, 'spatial/spatial-clair.css'), 'utf8');
const CLAIR = 'html[data-theme="clair"]';
const GRAPHIQUE = 3;
type Theme = 'sombre' | 'clair';

/* ───────────────────────── la feuille, lue comme le navigateur ───────────────────────── */

interface Regle { sel: string; decls: Record<string, string>; ordre: number }
const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
function regles(css: string, base = 0): Regle[] {
  const out: Regle[] = [];
  let i = base;
  for (const m of sansCommentaires(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls: Record<string, string> = {};
    for (const d of m[2]!.split(';')) { const k = d.indexOf(':'); if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim(); }
    for (const sel of m[1]!.split(',').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)) out.push({ sel, decls, ordre: i++ });
  }
  return out;
}
/** Spécificité (a, b, c) en un nombre · `:not()`/`:is()` comptent leur argument, une pseudo-classe compte comme une classe. */
function specificite(sel: string): number {
  const s = sel.replace(/::?[\w-]+(\([^)]*\))?/g, (x) => (x.startsWith('::') ? ' ' : /^:(not|is)\(/.test(x) ? x.slice(x.indexOf('(') + 1, -1) : '.p'));
  const a = (s.match(/#[\w-]+/g) ?? []).length;
  const b = (s.match(/\.[\w-]+|\[[^\]]+\]/g) ?? []).length;
  const c = (s.replace(/\[[^\]]+\]/g, '').match(/(^|[\s>+~])[a-z][\w-]*/gi) ?? []).length;
  return a * 10000 + b * 100 + c;
}
const REGLES: Record<Theme, Regle[]> = {
  sombre: regles(CSS_SOMBRE).filter((r) => !r.sel.startsWith(CLAIR)),
  clair: [...regles(CSS_SOMBRE), ...regles(CSS_CLAIR, 1e6)],
};
const coeur = (sel: string) => (sel.startsWith(CLAIR + ' ') ? sel.slice(CLAIR.length + 1) : sel);
const dernierCompose = (sel: string) => sel.split(/[\s>+~]+/).filter(Boolean).pop() ?? '';
const jetons = (comp: string): string[] => [...(comp.match(/^[a-z][\w-]*|\.[\w-]+|\[[^\]]+\]|#[\w-]+|:[\w-]+(\([^)]*\))?/gi) ?? [])];
const classesEtAttributs = (sel: string): string[] => [...(sel.match(/\.[\w-]+|\[[^\]]+\]/g) ?? [])];
const fond = (d: Record<string, string>) => d.background ?? d['background-image'] ?? d['background-color'];
const accent = (v: string) => /var\(--(acc|acc2|q1|q2)\b/.test(v);
const porteEncre = (d: Record<string, string>) => /^var\(--on\b/.test(d.color ?? '') && accent(fond(d) ?? '');

/**
 * Les sélecteurs qui REPEIGNENT le fond d'un porteur d'encre `--on` sans reprendre l'encre · plus forts
 * que le porteur (ou aussi forts et plus loin), visant le même élément (toutes ses classes et tous ses
 * attributs, son dernier composé), et qu'aucune règle plus forte ne rend au dégradé ou à une encre propre.
 */
function fondsRepeintsSansEncre(rs: Regle[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const plusForte = (r: Regle, t: Regle) => specificite(r.sel) > specificite(t.sel) || (specificite(r.sel) === specificite(t.sel) && r.ordre > t.ordre);
  for (const p of rs.filter((r) => porteEncre(r.decls))) {
    const jp = jetons(dernierCompose(coeur(p.sel)));
    for (const t of rs) {
      if (t === p || !fond(t.decls) || accent(fond(t.decls)!) || t.decls.color) continue;
      if (!jp.every((j) => jetons(dernierCompose(coeur(t.sel))).includes(j))) continue;
      if (!classesEtAttributs(coeur(p.sel)).every((j) => classesEtAttributs(coeur(t.sel)).includes(j))) continue;
      if (!plusForte(t, p)) continue;
      const reprise = rs.some((r) => r !== t && coeur(r.sel).endsWith(coeur(t.sel)) && plusForte(r, t)
        && ((r.decls.color && !/var\(--on\b/.test(r.decls.color)) || accent(fond(r.decls) ?? '')));
      if (reprise) continue;
      const k = coeur(t.sel);
      if (!out.has(k)) out.set(k, new Set());
      out.get(k)!.add(coeur(p.sel));
    }
  }
  return out;
}

/* ───────────────────────── couleurs et composition ───────────────────────── */

type Rgba = [number, number, number, number];
/** Les variables d'un thème et d'une section, style en ligne de `<body>` compris (`--on`). */
function variables(theme: Theme, section: SectionSpatiale): Record<string, string> {
  const v: Record<string, string> = {};
  const lire = (rs: Regle[], sel: string) => { for (const r of rs) if (r.sel === sel) for (const [k, x] of Object.entries(r.decls)) if (k.startsWith('--')) v[k.slice(2)] = x; };
  lire(REGLES.sombre, ':root');
  lire(REGLES.sombre, `body[data-sec=${section}]`);
  if (theme === 'clair') { lire(REGLES.clair, CLAIR); lire(REGLES.clair, `${CLAIR} body[data-sec=${section}]`); }
  const encre = encreSurAccent(section);
  if (encre) v.on = encre;
  return v;
}
function couleur(expr: string, vars: Record<string, string>): Rgba {
  const e = expr.trim();
  const v = /^var\(--([\w-]+)(?:\s*,\s*(.+))?\)$/.exec(e);
  if (v) return couleur(vars[v[1]!] ?? v[2]!, vars);
  const h = /^#([0-9a-f]{3,8})$/i.exec(e);
  if (h) {
    const x = h[1]!.length <= 4 ? [...h[1]!].map((c) => c + c).join('') : h[1]!;
    return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16), x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1];
  }
  const m = /^color-mix\(in srgb\s*,\s*(.+?)\s+(\d+(?:\.\d+)?)%\s*,\s*(.+)\)$/.exec(e);
  if (m) {
    // CSS Color 5 · mélange PRÉMULTIPLIÉ, alpha au prorata.
    const p = Number(m[2]) / 100, a = couleur(m[1]!, vars), b = couleur(m[3]!, vars);
    const al = a[3] * p + b[3] * (1 - p);
    const c = [0, 1, 2].map((i) => (al ? (a[i]! * a[3] * p + b[i]! * b[3] * (1 - p)) / al : 0));
    return [c[0]!, c[1]!, c[2]!, al];
  }
  throw new Error(`couleur illisible · ${e}`);
}
const sur = ([r, g, b, a]: Rgba, [R, G, B]: Rgba): Rgba => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
const hex = ([r, g, b]: Rgba) => `#${[r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** La dernière valeur d'une propriété pour un sélecteur exact, la règle du thème clair l'emportant (plus spécifique). */
function valeur(theme: Theme, sel: string, props: string[]): string | null {
  let gagnant: { spec: number; ordre: number; v: string } | null = null;
  const cibles = theme === 'clair' ? [sel, `${CLAIR} ${sel}`] : [sel];
  for (const r of REGLES[theme]) {
    if (!cibles.includes(r.sel)) continue;
    for (const p of props) {
      const v = r.decls[p];
      if (v === undefined) continue;
      const spec = specificite(r.sel);
      if (!gagnant || spec > gagnant.spec || (spec === gagnant.spec && r.ordre >= gagnant.ordre)) gagnant = { spec, ordre: r.ordre, v };
    }
  }
  return gagnant?.v ?? null;
}

/* ───────────────────────── l'écran réel · « Nouveau projet » ───────────────────────── */

vi.mock('next/navigation', () => ({ usePathname: () => '/studio/projets/nouveau', useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn(), creerProjet: vi.fn() }));
vi.mock('../app/actions/studios/departs-assistant', () => ({ lireDepartAssistant: vi.fn(), listerDepartsAssistant: vi.fn(async () => ({ ok: true, choix: [] })) }));
vi.mock('../app/actions/studios/produit', () => ({ epinglerProduit: vi.fn(), lireProduitProjet: vi.fn(), importerPhotoProduit: vi.fn(), associerReference: vi.fn(), retirerReference: vi.fn(), trancherComposants: vi.fn() }));
vi.mock('../app/actions/studios/execution', () => ({ annulerJob: vi.fn() }));
vi.mock('../app/actions/studios/image', () => ({ lireParcoursImage: vi.fn(), compilerConsigneImage: vi.fn(), retenirConsigneImage: vi.fn(), demanderDevisImage: vi.fn(), approuverEtLancerImage: vi.fn() }));
vi.mock('../app/actions/studios/lot-formats', () => ({ preparerLotFormats: vi.fn() }));
vi.mock('../app/actions/studios/lot-images', () => ({ preparerLotImages: vi.fn(), approuverLotImages: vi.fn() }));
vi.mock('../app/actions/studios/variantes', () => ({ listerVariantes: vi.fn(), creerVariante: vi.fn() }));
vi.mock('../app/actions/studios/sources', () => ({ ajouterSourcesAuProjet: vi.fn(), lireProjetDetail: vi.fn(), preparerCreation: vi.fn(), proposerHypotheses: vi.fn() }));
vi.mock('../app/actions/studios/propositions', () => ({ inspecterProposition: vi.fn(), listerPropositions: vi.fn(), proposerBrief: vi.fn(), creerPropositionManuelle: vi.fn(), appliquerProposition: vi.fn(), rejeterProposition: vi.fn() }));

const { NouveauProjet } = await import('../spatial/vues/studios/NouveauProjet');
const { avecSpatial } = await import('./spatial/fournisseur');

const marque = { id: 'b1', nom: 'Neva' };
const etat: EtatNouveauProjet = { etat: 'pret', marque, libelle: 'Nouveau projet' };
const nouveauProjet = () => (
  <NouveauProjet sous="Studios · Neva" etat={etat} marques={[{ id: 'b1', nom: 'Neva', active: true }]} ajouterMarque={null}
    initial={{ type: 'ads', titre: 'Projet · Neva', intention: '', etape: 'start' }}
    titresParDefaut={{ ads: 'Projet · Neva', image: 'Image', video: 'Vidéo', text: 'Textes' }} personas={[]} produits={[]}
    contexte={{ depart: null, references: [], notes: [], repris: [], retourVeille: null }} />
);

/** Les témoins rendus des entrées corrigées · l'écran, les icônes, la carte qui les porte et le verre de la fenêtre. */
interface Temoin { rendu: () => ReactElement; icone: string; carte: string; carteActive: string; fenetre: string; attendues: number }
const TEMOINS: Record<string, Temoin> = {
  '.pickc .ico|studios': { rendu: nouveauProjet, icone: '.pickc .ico', carte: '.pickc', carteActive: '.pickc[aria-pressed=true]', fenetre: '.win.glass', attendues: LIVRABLES_SPATIAL.length + DEPARTS_SPATIAL.length },
};

/** Le pire rapport d'une icône rendue · son encre (en ligne, sinon la feuille, sinon la section) sur le fond composé, noir et blanc dessous. */
function mesurerTemoin(t: Temoin, section: SectionSpatiale, theme: Theme) {
  const tpl = document.createElement('template');
  tpl.innerHTML = renderToStaticMarkup(avecSpatial(t.rendu()));
  const icones = [...tpl.content.querySelectorAll<HTMLElement>(t.icone)];
  const vars = variables(theme, section);
  const mesures = icones.map((ico) => {
    const active = ico.closest('[aria-pressed=true]') !== null;
    const exprEncre = ico.style.color || valeur(theme, t.icone, ['color']) || valeur(theme, '.ico', ['color'])!;
    const encre = couleur(exprEncre, vars);
    const couches = [valeur(theme, t.fenetre, ['background', 'background-color'])!, valeur(theme, active ? t.carteActive : t.carte, ['background', 'background-color'])!, valeur(theme, t.icone, ['background', 'background-color'])!];
    const ratios = (['#000000', '#ffffff'] as const).map((base) => {
      const f = couches.reduce<Rgba>((acc, c) => sur(couleur(c, vars), acc), couleur(base, vars));
      return contrasteCouleurs(hex(sur(encre, f)), hex(f));
    });
    return { exprEncre, couches, ratio: Math.min(...ratios) };
  });
  return { icones, mesures };
}

/* ───────────────────────── les gardes ───────────────────────── */

/** La liste déclarée, figée ici en clair · elle ne peut pas grandir sans que ce test change. */
const ATTENDU: ReadonlyArray<[string, SectionSpatiale, 'corrigee' | 'dette']> = [
  ['.pickc .ico', 'studios', 'corrigee'],
  ['.pickc .ico', 'jarvis', 'dette'],
  ['.feed .it .ico', 'accueil', 'dette'],
  ['.obpts .ico', 'accueil', 'dette'],
  ['.obopt .ico', 'accueil', 'dette'],
];

describe('Spatial · une encre `--on` dont la feuille repeint le fond en verre · déclarée, ou corrigée au rendu', () => {
  it('le détecteur voit le motif · et seulement lui (une règle qui reprend l’encre, ou rend le dégradé, ne compte pas)', () => {
    const base = regles('.ico{background:linear-gradient(135deg,var(--acc),var(--acc2));color:var(--on)}');
    expect([...fondsRepeintsSansEncre([...base, ...regles('.zz .ico{background:#ffffff26}', 10)]).keys()]).toEqual(['.zz .ico']);
    expect([...fondsRepeintsSansEncre([...base, ...regles('.zz .ico{background:#ffffff26;color:var(--fg)}', 10)]).keys()]).toEqual([]);
    expect([...fondsRepeintsSansEncre([...base, ...regles('.zz .ico{background:#ffffff26}.zz .ico{color:#fff}', 10)]).keys()]).toEqual([]);
    expect([...fondsRepeintsSansEncre([...base, ...regles('.zz .ico{background:#ffffff26}.zz .ico{background:linear-gradient(135deg,var(--acc),var(--acc2))}', 10)]).keys()]).toEqual([]);
    // Moins forte que le porteur (même spécificité, AVANT lui) · le dégradé l'emporte.
    expect([...fondsRepeintsSansEncre([...regles('.ico{background:#fff1}'), ...regles('.ico{background:linear-gradient(135deg,var(--acc),var(--acc2));color:var(--on)}', 10)]).keys()]).toEqual([]);
  });

  it('chaque sélecteur trouvé dans `spatial.css` et `spatial-clair.css` est déclaré dans `ICONES_SUR_VERRE`, et rien d’autre', () => {
    const trouves = new Set([...fondsRepeintsSansEncre(REGLES.sombre).keys(), ...fondsRepeintsSansEncre(REGLES.clair).keys()]);
    const declares = new Set(ICONES_SUR_VERRE.map((e) => e.selecteur));
    expect([...trouves].filter((s) => !declares.has(s)), 'une règle repeint le fond d’un porteur d’encre `--on` sans reprendre l’encre · corrige-la (style en ligne du noyau) ou déclare-la').toEqual([]);
    expect([...declares].filter((s) => !trouves.has(s)), 'une entrée ne correspond plus à la feuille · retire-la').toEqual([]);
  });

  it('la liste déclarée est figée · trois sections, une entrée corrigée, quatre dettes', () => {
    expect(ICONES_SUR_VERRE.map((e) => [e.selecteur, e.section, e.statut])).toEqual(ATTENDU);
    for (const e of ICONES_SUR_VERRE) expect(e.motif.length, `${e.selecteur} · ${e.section} · motif vide`).toBeGreaterThan(20);
  });

  for (const e of ICONES_SUR_VERRE.filter((x) => x.statut === 'corrigee')) {
    for (const theme of ['sombre', 'clair'] as const) {
      it(`${theme} · ${e.selecteur} (${e.section}) · corrigée · le témoin rendu passe ${GRAPHIQUE}:1 sur son fond composé`, () => {
        const t = TEMOINS[`${e.selecteur}|${e.section}`];
        expect(t, `entrée corrigée sans témoin rendu · ${e.selecteur} (${e.section})`).toBeTruthy();
        const { icones, mesures } = mesurerTemoin(t!, e.section, theme);
        expect(icones.length, `${e.selecteur} · icônes rendues`).toBe(t!.attendues);
        for (const m of mesures) {
          expect(m.ratio, `${theme} · ${e.section} · ${e.selecteur} · encre ${m.exprEncre} sur ${m.couches.join(' / ')} fait ${m.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(GRAPHIQUE);
        }
      });
    }
  }
});

describe('Spatial · « Nouveau projet » · icônes de « Livrable » et « Point de départ » (F1 de #1198)', () => {
  for (const theme of ['sombre', 'clair'] as const) {
    it(`${theme} · chaque icône des cartes passe ${GRAPHIQUE}:1 sur le verre, carte choisie ou non`, () => {
      const { icones, mesures } = mesurerTemoin(TEMOINS['.pickc .ico|studios']!, 'studios', theme);
      expect(icones.length).toBe(LIVRABLES_SPATIAL.length + DEPARTS_SPATIAL.length);
      expect(icones.some((i) => i.closest('[aria-pressed=true]')) && icones.some((i) => i.closest('[aria-pressed=false]')), 'cartes choisies et non choisies').toBe(true);
      const pire = Math.min(...mesures.map((m) => m.ratio));
      expect(pire, `${theme} · pire icône · ${pire.toFixed(2)}:1`).toBeGreaterThanOrEqual(GRAPHIQUE);
    });
  }

  it('hors des sections à l’encre sombre, la feuille reste maîtresse · aucune couleur en ligne', async () => {
    const { styleIconeSurVerre } = await import('@tiktrends/core');
    expect(styleIconeSurVerre('studios')).toEqual({ color: 'var(--fg)' });
    for (const s of ['veille', 'jarvis', 'resultats', 'marque', 'reglages', 'admin', 'mcp'] as const) expect(styleIconeSurVerre(s), s).toBeUndefined();
  });
});
