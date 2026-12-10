// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { ECRANS_SPATIAUX, entreesRail, entreesRailEspace, pastilleAImporter, deriverRoutesCss, deriverThemeClairCss, routesColorees } from '@tiktrends/core';
import { parite, squelette, fragmentReference } from './spatial/parite';

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard', useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: async () => {} }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: async () => ({ items: [], unread: 0 }), markAllNotificationsRead: async () => {}, markNotificationRead: async () => {} }));

import { Coquille, type DonneesCoquille } from '../spatial/coquille/Coquille';
import { FournisseurSpatial, type CtxSpatial } from '../spatial/coquille/contexte';
import { Utilisation } from '../spatial/vues/reglages/Utilisation';

const WEB = join(__dirname, '..');
const lire = (p: string) => readFileSync(join(WEB, p), 'utf8');

/* ───────────────────────── 1 · le CSS est celui de la maquette ───────────────────────── */

describe('Spatial · la feuille de style est celle de la maquette, à l’octet près', () => {
  it('spatial.css = les blocs <style> du gabarit de la maquette, sans retouche', () => {
    const bundle = readFileSync(join(WEB, '..', '..', '..', 'docs', 'spatial', 'maquette', 'TikTrends_Spatial_hors_ligne.html'), 'utf8');
    const brut = /<script type="__bundler\/template">([\s\S]*?)<\/script>/.exec(bundle)![1]!.trim();
    const gabarit = JSON.parse(brut) as string;
    const blocs = [...gabarit.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
    const attendu = blocs.join('\n');
    const reel = lire('spatial/spatial.css').replace(/^\/\*[\s\S]*?\*\/\n/, '');
    expect(reel.length, 'taille du CSS Spatial').toBe(attendu.length);
    expect(reel === attendu, 'spatial.css a été modifié · le pixel perfect suppose le CSS de la maquette TEL QUEL').toBe(true);
  });

  it('spatial-routes.css = la dérivation EXACTE des règles à adresse « #route » · les couleurs des tuiles et anneaux suivent `data-route`', () => {
    const css = lire('spatial/spatial.css');
    expect(lire('spatial/spatial-routes.css'), 'feuille dérivée périmée · la régénérer par deriverRoutesCss(spatial.css)').toBe(deriverRoutesCss(css));
    expect(routesColorees(css)).toEqual(['formats', 'importer', 'jarvis', 'lots', 'marque', 'nouveau', 'radar', 'sauvegardes', 'studios', 'veille']);
    expect(lire('spatial/spatial-routes.css')).not.toContain('href=');
    // Aucune règle oubliée (ex. dans un @media) · autant de sélecteurs dérivés que d'originaux.
    const n = (t: string, re: RegExp) => (t.match(re) ?? []).length;
    expect(n(lire('spatial/spatial-routes.css'), /\[data-route="/g)).toBe(n(css, /\[href="#/g));
  });

  it('spatial-clair.css = la dérivation EXACTE du thème clair', () => {
    expect(lire('spatial/spatial-clair.css'), 'feuille du thème clair périmée · la régénérer par deriverThemeClairCss(spatial.css)').toBe(deriverThemeClairCss(lire('spatial/spatial.css')));
  });

  it('spatial-clair.css · aucune règle hors `html[data-theme="clair"]`, aucune propriété de mise en page', () => {
    const clair = lire('spatial/spatial-clair.css');
    const sansCom = clair.replace(/\/\*[\s\S]*?\*\//g, '');
    // Chaque sélecteur de chaque règle est sous le thème clair · en sombre, la feuille ne s'applique pas.
    const selecteurs = [...sansCom.matchAll(/(?:^|[}\n])\s*([^@{}\s][^{}]*)\{/g)].flatMap((m) => m[1]!.split(/,(?![^(]*\))/)).map((x) => x.trim());
    expect(selecteurs.length).toBeGreaterThan(500);
    expect(selecteurs.filter((x) => !x.startsWith('html[data-theme="clair"]')), 'règle appliquée hors du thème clair').toEqual([]);
    // Seules des propriétés de couleur (et leurs longues) · la mise en page n'existe qu'une fois, dans la maquette.
    const props = new Set([...sansCom.matchAll(/[{;]\s*([a-z-]+)\s*:/g)].map((m) => m[1]!));
    const miseEnPage = [...props].filter((p) => /^(display|position|inset|top|left|right|bottom|width|height|min-|max-|margin|padding|grid|flex|gap|order|font|line-height|letter-spacing|zoom|transform|translate|overflow|z-index|border-radius|aspect-ratio|align|justify|place|float|clear|visibility|opacity|content|transition|animation)/.test(p));
    expect(miseEnPage, 'propriété de mise en page dans la feuille du thème clair').toEqual([]);
  });
});

/* ───────────────────────── 2 · les deux interfaces ne se mélangent pas ───────────────────────── */

describe('Spatial · isolation des feuilles de style', () => {
  const imports = (src: string) => [...src.matchAll(/^import\s+['"]([^'"]+\.css)['"]/gm)].map((m) => m[1]);

  it('le layout racine ne charge AUCUNE feuille · chaque arbre apporte la sienne', () => {
    expect(imports(lire('app/layout.tsx'))).toEqual([]);
  });

  it('chaque segment public hors Spatial qui REND une page charge globals.css (sinon il perdrait ses styles)', () => {
    const app = join(WEB, 'app');
    // Un segment qui ne rend rien (filets de redirection `studio`, route `analytics`) n'a pas de feuille à charger.
    const pagesDe = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? pagesDe(p) : n === 'page.tsx' ? [readFileSync(p, 'utf8')] : []; });
    const rend = (n: string) => pagesDe(join(app, n)).some((src) => /return\s*\(?\s*</.test(src));
    const segments = readdirSync(app).filter((n) => statSync(join(app, n)).isDirectory() && !['actions', 'api', '(spatial)'].includes(n) && rend(n));
    // Mesuré au retrait de la coquille V5 · c, forgot, invite, legal, login, reset, signup, tarifs (8 ;
    // `(app)` et `onboarding` retirés, `studio` et `analytics` ne rendent rien).
    expect(segments.sort()).toEqual(['c', 'forgot', 'invite', 'legal', 'login', 'reset', 'signup', 'tarifs']);
    for (const s of segments) {
      const l = join('app', s, 'layout.tsx');
      expect(existsSync(join(WEB, l)), `${s} · layout.tsx manquant`).toBe(true);
      expect(imports(lire(l)), `${s} · globals.css non importé`).toContain('../globals.css');
    }
    expect(imports(lire('app/page.tsx')), 'page d’accueil publique').toContain('./globals.css');
  });

  it('l’arbre Spatial ne charge QUE le CSS de la maquette · jamais globals.css ni les jetons V5', () => {
    expect(imports(lire('app/(spatial)/layout.tsx'))).toEqual(['../../spatial/spatial.css', '../../spatial/spatial-routes.css', '../../spatial/spatial-clair.css']);
    const fichiers: string[] = [];
    const parcourir = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? parcourir(p) : /\.(tsx?|css)$/.test(n) && fichiers.push(p); } };
    parcourir(join(WEB, 'app', '(spatial)')); parcourir(join(WEB, 'spatial'));
    for (const f of fichiers) {
      const sources = [...readFileSync(f, 'utf8').matchAll(/^\s*import\s+(?:[^'"]*from\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]!);
      expect(sources.filter((x) => /globals\.css|tokens\.css|^@tiktrends\/ui/.test(x)), `${f} tire l’ancienne charte`).toEqual([]);
    }
  });
});

/* ───────────────────────── 2bis · frontière serveur / client ───────────────────────── */

describe('Spatial · un module client n’exporte que des composants, des hooks ou des types', () => {
  // Une fonction ou une constante exportée d'un module `'use client'` devient une
  // RÉFÉRENCE client · appelée depuis une page serveur, elle lève en production
  // (« Attempted to call X() from the server »), ce que les tests unitaires ne
  // voient pas. Défaut vu au banc le 27/10 (`formatNombre`).
  it('aucun export minuscule (hors hook `useX`) dans un fichier `use client` de spatial/', () => {
    const fichiers: string[] = [];
    const parcourir = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? parcourir(p) : /\.tsx?$/.test(n) && fichiers.push(p); } };
    parcourir(join(WEB, 'spatial'));
    const fautifs: string[] = [];
    for (const f of fichiers) {
      const src = readFileSync(f, 'utf8');
      if (!/^\s*['"]use client['"]/.test(src)) continue;
      for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:const|let|function)\s+([A-Za-z0-9_]+)/gm)) {
        if (!/^[A-Z]|^use[A-Z]/.test(m[1]!)) fautifs.push(`${f.split('/spatial/')[1]} · ${m[1]}`);
      }
      if (/^export\s+\*/m.test(src)) fautifs.push(`${f.split('/spatial/')[1]} · export *`);
    }
    expect(fautifs).toEqual([]);
  });
});

/* ───────────────────────── 3 · chaque écran porté a sa page, et seulement eux ───────────────────────── */

describe('Spatial · écrans portés ⇔ pages de l’arbre', () => {
  it('chaque chemin porté a sa page sous app/(spatial)/sp, et aucune page n’est orpheline', () => {
    const base = join(WEB, 'app', '(spatial)', 'sp');
    const pages: string[] = [];
    const parcourir = (d: string, chemin: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) parcourir(p, `${chemin}/${n}`); else if (n === 'page.tsx') pages.push(chemin || '/'); } };
    parcourir(base, '');
    expect(pages.sort()).toEqual(ECRANS_SPATIAUX.map((e) => e.chemin).sort());
  });
});

/* ───────────────────────── 4 · parité de structure ───────────────────────── */

const CTX: CtxSpatial = {
  utilisateur: { nom: 'Kevin Guilbaux', initiales: 'KG', email: 'k@x.fr', role: 'Propriétaire' },
  credits: { solde: 1240, dotation: 2000, illimite: false },
  nonLues: 4, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
};
const rendre = (n: React.ReactNode) => renderToStaticMarkup(<FournisseurSpatial value={CTX}>{n}</FournisseurSpatial>);

describe('Spatial · parité de structure avec la maquette', () => {
  it('le rail de la coquille reproduit celui de la maquette (même ordre, mêmes classes, mêmes icônes)', () => {
    const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
    const marque = { id: 'b1', nom: 'Neva' };
    const entrees = entreesRail({ ouverts, marque }).map((e) => (e.cle === 'resultats' ? { ...e, pastille: { classe: 'badge' as const, valeur: '', libelle: 'Un lot à conclure' } } : e));
    const espace = entreesRailEspace({ ouverts, marque }).map((e) => (e.cle === 'marque' ? { ...e, pastille: { classe: 'rbadge' as const, valeur: '6', libelle: '6 étapes à compléter' } } : e));
    const d: DonneesCoquille = {
      entrees, espace, marque: { ...marque, logoUrl: 'https://x/logo.png', imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }],
      peutGererMarques: true, admin: true, passer: { titre: 'Passer à Plus', sous: '7 000 crédits / mois' }, railOuvert: true,
      utilisateur: CTX.utilisateur, espaceNom: 'GLX', credits: CTX.credits, nonLues: 4, deconnexion: async () => {},
    };
    const servi = renderToStaticMarkup(<Coquille donnees={d}><div className="view" /></Coquille>);
    expect(servi, 'sans lot à importer, aucune pastille « à importer »').not.toContain('data-pastille-import');
    railEgalMaquette(servi);
  });

  it('la pastille « à importer » · UN lien juste sous Résultats, sa structure exacte · retirée, le rail est celui de la maquette', () => {
    const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
    const marque = { id: 'b1', nom: 'Neva' };
    const entrees = entreesRail({ ouverts, marque }).map((e) => (e.cle === 'resultats' ? { ...e, pastille: { classe: 'badge' as const, valeur: '', libelle: 'Un lot à conclure' } } : e));
    const d: DonneesCoquille = {
      entrees, espace: entreesRailEspace({ ouverts, marque }).map((e) => (e.cle === 'marque' ? { ...e, pastille: { classe: 'rbadge' as const, valeur: '6', libelle: '6 étapes à compléter' } } : e)), aImporter: pastilleAImporter({ n: 2, lots: [{ id: 'l2', numero: 2 }, { id: 'l1', numero: 1 }] }),
      marque: { ...marque, logoUrl: 'https://x/logo.png', imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }],
      peutGererMarques: true, admin: true, passer: { titre: 'Passer à Plus', sous: '7 000 crédits / mois' }, railOuvert: true,
      utilisateur: CTX.utilisateur, espaceNom: 'GLX', credits: CTX.credits, nonLues: 4, deconnexion: async () => {},
    };
    const t = document.createElement('template');
    t.innerHTML = renderToStaticMarkup(<Coquille donnees={d}><div className="view" /></Coquille>);
    // Écart DÉCLARÉ, hors maquette (la maquette n'a qu'une pastille par onglet, un point DANS Résultats ·
    // un lien ne s'imbrique pas dans un lien, et un point de 9 px n'est pas une cible de 44 px) · UNE entrée
    // du rail, juste après Résultats, `more-only` (la barre du téléphone garde ses onglets), structure d'une
    // entrée de la maquette (icône, libellé, bulle) et le compteur `rbadge` de Marque.
    const imp = [...t.content.querySelectorAll('nav.rail a[data-pastille-import]')];
    expect(imp.length, 'la pastille « à importer » n’est pas UNE entrée du rail').toBe(1);
    expect(imp[0]!.parentElement?.matches('nav.rail'), 'la pastille « à importer » n’est plus une entrée du rail').toBe(true);
    expect(imp[0]!.previousElementSibling?.getAttribute('data-r'), 'la pastille « à importer » a quitté sa place, juste sous Résultats').toBe('resultats');
    expect(imp[0]!.getAttribute('href')).toBe('/adsmap/import');
    expect(squelette(imp[0]!.outerHTML), 'la structure de la pastille « à importer » a changé · déclare-le').toEqual(squelette(
      '<a class="more-only"><svg class="i"><use href="#i-down"></use></svg><span class="lab"><strong></strong><small></small></span><span class="tip"></span><span class="rbadge"></span></a>',
    ));
    imp[0]!.remove();
    railEgalMaquette(t.innerHTML);
  });

  /** Le rail rendu, ses écarts déclarés retirés, contre celui de la maquette. */
  function railEgalMaquette(servi: string) {
    // Écart DÉCLARÉ, hors maquette (lot 13 · CA H07) · le bouton « Raccourcis clavier » du
    // rail, UN seul, même primitive que « Réduire le menu » (`.railtg`), juste avant
    // `#morebtn`. Retiré du rendu avant la comparaison · rien d'autre ne s'écarte.
    const t = document.createElement('template');
    t.innerHTML = servi;
    const aide = [...t.content.querySelectorAll('nav.rail > button#raccourcis-aide.railtg')];
    expect(aide.length, 'le bouton « Raccourcis clavier » du rail a disparu · retire cet écart').toBe(1);
    expect(aide[0]!.nextElementSibling?.id, 'le bouton « Raccourcis clavier » a quitté sa place (avant « Plus de modules »)').toBe('morebtn');
    aide[0]!.remove();
    // Écart DÉCLARÉ (lot 13 ter) · la touche « [ » de « Réduire le menu », lue dans la table, UN `<kbd>` dans son
    // libellé, à côté du texte (masqué rail réduit) · retiré avant la comparaison · aucune autre touche dans le rail.
    const kbd = [...t.content.querySelectorAll('nav.rail kbd')];
    expect(kbd.map((k) => `${k.closest('button')?.id} ${k.getAttribute('data-touche')} ${k.textContent}`), 'les touches du rail ont changé · retire ou déclare cet écart').toEqual(['railtg rail [']);
    expect(kbd[0]!.parentElement?.tagName, 'la touche du rail a quitté son libellé').toBe('STRONG');
    expect(kbd[0]!.parentElement?.parentElement?.className).toBe('lab');
    kbd.forEach((k) => k.remove());
    const html = t.innerHTML;
    const p = parite(html, '_coquille', {
      selecteur: 'nav.rail', ignorer: ['.brandrow .logo'],
      correctifs: [
        { selecteur: '.brandrow', style: ['width'], motif: 'barre mobile · la rangée de marque vide (width:100%) écrasait les onglets à 20 px' },
        { selecteur: '.brandrow .logo', style: ['color'], motif: 'contraste · l’initiale de la marque sur le corail · blanc 2,35:1 → encre du corail 5,44:1 (`encre-corail`)' },
        { selecteur: 'a.on[data-r] > .lab > small', style: ['color'], motif: 'contraste · sous-titre de l’entrée active sur l’encre sombre (Accueil, Studios, Bibliothèque · 11 px) · color-mix 75 % → encre pleine, 3,54 à 4,03 → 4,64 à 5,44:1 (`encre-corail`)' },
        // Rail ouvert, nom de marque long (banc · +296 px ; recette propriétaire #14) · coupé net par `.rail .lab{overflow:hidden}`, il finit par « … ».
        ...['.brandrow .lab > strong', '.brandrow .lab > small', 'a[data-r]:not(.rup) > .lab > strong', 'a[data-r]:not(.rup) > .lab > small']
          .map((selecteur) => ({ selecteur, style: ['overflow', 'text-overflow'], motif: 'rail ouvert · un libellé qui porte le nom de la marque finit par une ellipse au lieu d’être coupé net' })),
      ],
    });
    expect(p.rendu).toEqual(p.reference);
  }

  it('la garde voit un écart · retirer une entrée du rail la fait tomber', () => {
    const ref = squelette(fragmentReference('_coquille'), { selecteur: 'nav.rail' });
    const amputé = fragmentReference('_coquille').replace(/<a href="#veille"[\s\S]*?<\/a>/, '');
    expect(squelette(amputé, { selecteur: 'nav.rail' })).not.toEqual(ref);
  });

  it('« Crédits & factures » reproduit la maquette', () => {
    const html = rendre(
      <Utilisation
        sousNav={[{ href: '/settings', libelle: 'Espace' }, { href: '/team', libelle: 'Équipe' }, { href: '/partenaires', libelle: 'Partenaires' }, { href: '/connections', libelle: 'Connexions' }, { href: '/usage', libelle: 'Crédits & factures' }, { href: '/billing', libelle: 'Forfaits' }]}
        plan={{ nom: 'Plan Studio', dotation: 2000, solde: 1240, illimite: false, part: 62, detail: 'renouvellement le 1er novembre' }}
        peutChangerPlan
        semaines={Array.from({ length: 12 }, (_, i) => ({ hauteur: 30 + i, enCours: i === 11 }))}
        couts={[{ libelle: 'A', credits: 1 }, { libelle: 'B', credits: 4 }, { libelle: 'C', credits: 6 }, { libelle: 'D', credits: 10 }]}
        factures={['Octobre', 'Septembre', 'Août'].map((m, i) => ({ periode: m, detail: 'Plan Studio', montant: '149 €', statut: { libelle: i ? 'Payée' : 'À venir', classe: i ? 'g' as const : '' as const }, url: 'https://f/x.pdf' }))}
      />,
    );
    const p = parite(html, 'utilisation');
    expect(p.rendu).toEqual(p.reference);
  });
});

/* ───────────────────────── l'ancienne interface est retirée ───────────────────────── */

/** Les adresses publiques servies par une page HORS de l'arbre Spatial (groupes transparents, `api` exclu). */
function adressesHorsSpatial(): string[] {
  const out: string[] = [];
  const app = join(WEB, 'app');
  const parcourir = (d: string, segs: string[]) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (n !== '(spatial)' && n !== 'api') parcourir(p, /^\(.*\)$/.test(n) ? segs : [...segs, n]); }
      else if (/^page\.tsx?$/.test(n)) out.push('/' + segs.join('/'));
    }
  };
  parcourir(app, []);
  return out;
}
/** Les écrans portés qui gardent une page hors Spatial · le middleware les réécrit, cette page serait morte. */
const pagesHorsSpatialRestantes = (liste: ReadonlyArray<{ chemin: string }>) => {
  const hors = new Set(adressesHorsSpatial());
  return liste.filter((e) => hors.has(e.chemin)).map((e) => e.chemin);
};

describe('Spatial · l’ancienne interface (V5) est retirée', () => {
  it('le groupe `(app)` n’existe plus · aucune page, aucun layout de l’ancienne coquille', () => {
    expect(existsSync(join(WEB, 'app', '(app)')), 'app/(app) réapparaît').toBe(false);
    expect(existsSync(join(WEB, 'components', 'AppShell.tsx')), 'la coquille V5 réapparaît').toBe(false);
  });
  it('la garde voit une page restante · un filet de redirection hors Spatial, jamais une page d’écran porté', () => {
    expect(adressesHorsSpatial()).toContain('/studio/ads');
    expect(adressesHorsSpatial()).not.toContain('/studio/projets/[id]');
    expect(pagesHorsSpatialRestantes([{ chemin: '/studio/ads' }, { chemin: '/credits' }])).toEqual(['/studio/ads']);
  });
  it('aucun lien vers l’ancienne interface (`?ui=`) ni lecture du cookie `tt_ui` dans le code servi', () => {
    const fichiers: string[] = [];
    const parcourir = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? parcourir(p) : /\.tsx?$/.test(n) && fichiers.push(p); } };
    for (const r of ['app', 'spatial', 'lib', 'components']) parcourir(join(WEB, r));
    fichiers.push(join(WEB, 'middleware.ts'));
    const sansCommentaires = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const fautifs = fichiers.filter((f) => /[?&]ui=(v5|spatial)|\btt_ui\b/.test(sansCommentaires(readFileSync(f, 'utf8'))));
    expect(fichiers.length, 'le parcours ne lit rien').toBeGreaterThan(300);
    expect(fautifs.map((f) => f.slice(WEB.length + 1))).toEqual([]);
  });
  it('aucun écran porté ne garde une page hors de l’arbre Spatial', () => {
    expect(pagesHorsSpatialRestantes(ECRANS_SPATIAUX), 'écran porté · supprimer sa page hors Spatial (le middleware le sert toujours par Spatial)').toEqual([]);
  });
});

/* ───────────────────────── pages · props obligatoires (contrainte PageProps de Next) ───────────────────────── */

describe('Spatial · une page ne déclare jamais ses props optionnelles', () => {
  // `export default async function P({ searchParams }: {...} = {})` passe le
  // typecheck du dépôt mais casse `next build` (« does not satisfy the
  // constraint 'PageProps' ») · vu sur six pages Admin de la vague 3, avant CI.
  const defautOptionnel = (src: string) => /^export default (?:async )?function \w*\([^)]*\}\s*=\s*\{\}\s*\)/m.test(src);
  it('la règle voit le défaut', () => {
    expect(defautOptionnel('export default async function P({ a }: { a?: 1 } = {}) {}')).toBe(true);
    expect(defautOptionnel('export default async function P({ a }: { a?: 1 }) {}')).toBe(false);
  });
  it('aucune page de l’arbre Spatial', () => {
    const pages: string[] = [];
    const parcourir = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? parcourir(p) : /^page\.tsx?$/.test(n) && pages.push(p); } };
    parcourir(join(WEB, 'app', '(spatial)'));
    expect(pages.length).toBeGreaterThan(50);
    expect(pages.filter((p) => defautOptionnel(readFileSync(p, 'utf8'))).map((p) => p.slice(WEB.length + 1))).toEqual([]);
  });
});
