// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { carteConfigurationMarque, champsModifiablesMarque, entreesRail, entreesRailEspace, libelleDataUrl, libelleLogoCharte, styleVisuelMarque } from '@tiktrends/core';

vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/brands/b1/identite',
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn() }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn() }));

const { FournisseurSpatial } = await import('../spatial/coquille/contexte');
const { Coquille } = await import('../spatial/coquille/Coquille');
const { Identite } = await import('../spatial/vues/marque/Identite');
const { Marque } = await import('../spatial/vues/marque/Marque');
const { sousNavMarque } = await import('../spatial/vues/marque/base');
type CtxSpatial = Parameters<typeof FournisseurSpatial>[0]['value'];
type DonneesCoquille = Parameters<typeof Coquille>[0]['donnees'];

/**
 * Fiche marque · aucune valeur longue ne fait exploser la hauteur ni la
 * largeur (banc local 2026-12-01 · groupe G6 ; recette du propriétaire #12 et
 * #14). On REND les écrans, on les monte sous la VRAIE feuille de la maquette
 * (`spatial.css`, figée) et on lit le texte et les styles calculés :
 *
 *  - Identité · un logo en image intégrée (`data:image/png;base64,…`, 5 150
 *    caractères comme au banc) n'est JAMAIS écrit en texte · ni à l'écran, ni
 *    dans un nom accessible, ni dans une bulle · il se nomme par son format et
 *    son poids (31 006 px de haut à 390 avant) ;
 *  - les valeurs de la fiche (`dl.kv2`, style visuel, liste des logos) passent
 *    à la ligne dans leur colonne ;
 *  - Vue d'ensemble · « Peut affirmer », le ton, « Ne doit jamais dire » · une
 *    pastille longue passe à la ligne et ne dépasse pas sa rangée (rognée net
 *    avant · `.pill{white-space:nowrap}` dans une tuile `overflow:hidden`) ;
 *  - rail ouvert · le nom long de la marque et « Fiche marque <nom> » finissent
 *    par une ellipse, et restent entiers dans le nom du lien et la bulle.
 */

const FEUILLE = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
beforeAll(() => {
  const st = document.createElement('style');
  st.textContent = FEUILLE;
  document.head.appendChild(st);
});
afterEach(() => { document.body.innerHTML = ''; });

const CTX: CtxSpatial = {
  utilisateur: { nom: 'T P', initiales: 'TP', email: 't@x.fr', role: 'Propriétaire' }, credits: { solde: 1, dotation: 1, illimite: false },
  nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
};
const monter = (n: React.ReactNode) => {
  document.body.innerHTML = renderToStaticMarkup(<FournisseurSpatial value={CTX}>{n}</FournisseurSpatial>);
  return document.body;
};
const action = async () => {};
const css = (e: Element) => getComputedStyle(e);

/** Une image intégrée de la taille de celle du banc (≈ 5 150 caractères), une charge base64 sans espace. */
const CHARGE = `iVBORw0KGgoAAAANSUhEUgAAAMgAAADICAYAAA${'QUFBQUFB'.repeat(636)}AA==`;
const LOGO_INTEGRE = `data:image/png;base64,${CHARGE}`;
const LOGO_SITE = 'https://cdn.shopify.com/s/files/1/0123/4567/8901/files/un-logo-au-nom-vraiment-tres-long-sans-espace_1200x1200.png?v=1690000000';

/** Tout ce qu'une personne peut lire ou entendre · le texte, et les attributs qui nomment ou décrivent. */
function lisible(racine: Element): string[] {
  const out = [racine.textContent ?? ''];
  racine.querySelectorAll('*').forEach((e) => {
    for (const a of ['aria-label', 'title', 'alt', 'aria-description', 'placeholder', 'value']) {
      const v = e.getAttribute(a);
      if (v && !(a === 'value' && e.getAttribute('type') === 'hidden')) out.push(v);
    }
  });
  return out;
}

function identite() {
  const VALEURS = { id: 'b1', name: 'Gruns', url: LOGO_SITE, description: 'd', usp: '', audience: 'a', competitors: '', colors: '' };
  const logos = [LOGO_INTEGRE, LOGO_SITE];
  return monter(
    <Identite
      sousNav={sousNavMarque('b1')} brandId="b1"
      favicon={{ brandId: 'b1', image: LOGO_INTEGRE, initiale: 'G', titre: 'Logo enregistré dans la charte', detail: 'd', recuperer: null, raisonRecuperer: null, importLogo: { logos, defaut: LOGO_INTEGRE, couleurs: [], polices: [], actions: null, raison: 'r' } }}
      sync={{ brandId: 'b1', site: 'un-domaine-sans-espace-vraiment-tres-tres-long-pour-tester.example', relancer: null, raison: 'r', cout: 5 }}
      identite={{ complet: true, lignes: [
        { dt: 'Nom', dd: { type: 'texte', texte: 'Gruns' } },
        { dt: 'Site officiel', dd: { type: 'texte', texte: 'un-domaine-sans-espace-vraiment-tres-tres-long-pour-tester.example' } },
        { dt: 'Tags', dd: { type: 'options', options: [{ texte: 'un tag très long qui ne tient pas sur une seule ligne de la tuile', on: true }] } },
      ] }}
      couleurs={[]} typo={[]} ton={{ complet: true, lignes: [] }}
      vocabulaire={[{ dt: 'Mots à utiliser', dd: { type: 'pastilles', classe: 'g', pastilles: ['une expression à utiliser bien plus longue que la tuile'] } }]}
      gestion={{
        nom: 'Gruns', champs: champsModifiablesMarque(VALEURS), edition: { action, valeurs: VALEURS },
        style: { ...styleVisuelMarque({ style: 'éditorial', aEviter: ['stock'] }), analyser: action, cout: 5, raison: null, corriger: action },
        // Le nom montré · la règle du noyau, comme la page (`cleObjetStockage` · aucune clé de stockage pour ces deux adresses).
        logos: { logos, defaut: LOGO_INTEGRE, apercus: { [LOGO_INTEGRE]: LOGO_INTEGRE, [LOGO_SITE]: LOGO_SITE },
          libelles: Object.fromEntries(logos.map((u) => [u, libelleLogoCharte(u, null)])), couleurs: [], polices: [], enregistrer: async () => ({ ok: true }) },
        sourcing: { prix: '5 crédits', proposer: null, ajouter: async () => ({ ok: true }), raison: 'r' },
        connexions: [], supprimer: action, retours: {},
      }}
    />,
  );
}

describe('Identité · un logo en image intégrée n’est jamais écrit en texte', () => {
  it('le base64 du logo n’apparaît ni à l’écran, ni dans un nom accessible, ni dans une bulle · seule l’image le montre', () => {
    const page = identite();
    const fuite = lisible(page).filter((t) => t.includes(CHARGE.slice(0, 40)) || t.includes('base64'));
    expect(fuite.map((t) => `${t.slice(0, 60)}… (${t.length} caractères)`), 'la data URL du logo est écrite en texte (31 006 px de haut à 390 au banc)').toEqual([]);
    // L'aperçu, lui, est bien l'image intégrée · le logo se VOIT.
    const logos = page.querySelector('[data-geste="logos"]')!;
    expect([...logos.querySelectorAll('img')].map((i) => i.getAttribute('src')), 'l’aperçu du logo intégré a disparu').toContain(LOGO_INTEGRE);
  });

  it('le logo intégré se nomme par son format et son poids, à l’écran et dans « Retirer le logo … »', () => {
    const logos = identite().querySelector('[data-geste="logos"]')!;
    const noms = [...logos.querySelectorAll('.npr strong')].map((s) => s.textContent);
    expect(noms[0]).toBe('Logo intégré · PNG · 4 Ko');
    expect(noms[0]).toBe(libelleDataUrl(LOGO_INTEGRE, 'Logo intégré'));
    expect([...logos.querySelectorAll('button[aria-label^="Retirer le logo"]')].map((b) => b.getAttribute('aria-label'))[0]).toBe('Retirer le logo Logo intégré · PNG · 4 Ko');
    // Une adresse externe reste ENTIÈRE (aucune information retirée) · c'est l'affichage qui la passe à la ligne.
    expect(noms[1]).toBe(LOGO_SITE.replace(/^https:\/\//, ''));
  });

  it('les valeurs de la fiche passent à la ligne dans leur colonne · aucune ne pousse ni ne déborde', () => {
    const page = identite();
    const npr = page.querySelector('[data-geste="logos"] .npr > div')!;
    expect(css(npr).minWidth, 'la colonne du nom d’un logo ne rétrécit pas (`.npr>div{flex:1}` sans `min-width:0`)').toMatch(/^0(px)?$/);
    expect(css(npr.querySelector('strong')!).overflowWrap).toBe('anywhere');
    // À 360, la pastille « Par défaut » et « Retirer » laissaient 35 px au nom et élargissaient la tuile (« Logos de la charte » rogné) ·
    // la rangée passe à la ligne sous 140 px pour le nom.
    expect(css(npr.parentElement!).flexWrap, 'la rangée d’un logo ne passe pas à la ligne · le nom est écrasé au téléphone').toBe('wrap');
    expect(css(npr).flexBasis).toBe('140px');
    const dd = [...page.querySelectorAll('dl.kv2 > dd')];
    expect(dd.length).toBeGreaterThan(3);
    expect(dd.filter((d) => css(d).overflowWrap !== 'anywhere').map((d) => d.previousElementSibling?.textContent), 'une valeur de `dl.kv2` ne passe pas à la ligne').toEqual([]);
    const pastilles = [...page.querySelectorAll('dl.kv2 > dd > .opt2, dl.kv2 > dd > .pill')];
    expect(pastilles.length).toBe(2);
    expect(pastilles.filter((x) => css(x).whiteSpace === 'nowrap' || css(x).maxWidth !== '100%').map((x) => x.textContent), 'une pastille de valeur reste sur une ligne, plus large que sa rangée').toEqual([]);
    expect(css(page.querySelector('.favt')!).overflowWrap, 'le titre du favicon (domaine) ne passe pas à la ligne').toBe('anywhere');
    const site = [...page.querySelectorAll('strong')].find((s) => s.textContent?.includes('lecture du site'))!;
    expect(css(site.parentElement!).overflowWrap, 'le domaine du site (lecture à la demande) ne passe pas à la ligne').toBe('anywhere');
  });
});

describe('Vue d’ensemble · les pastilles passent à la ligne au lieu d’être rognées', () => {
  it('« Peut affirmer », le ton et « Ne doit jamais dire » · la feuille met `nowrap`, la pastille d’une valeur passe à la ligne, jamais plus large que sa tuile', () => {
    const carte = carteConfigurationMarque({ manquesFiche: 0, metaConnecte: true, concurrentsSuivis: 1, concurrentsRenseignes: 1, sauvegardes: 1, lotsLances: 1, personnes: 1 }, 'b1');
    const LONG = 'Un sérum à 3 actifs qui remplace trois produits de la routine du soir, sans parfum ajouté';
    const page = monter(
      <Marque
        sousNav={sousNavMarque('b1')} brandId="b1" nom="Maison Solène"
        favicon={{ brandId: 'b1', image: null, initiale: 'M', titre: 't', detail: 'd', recuperer: null, raisonRecuperer: null, importLogo: { logos: [], defaut: null, couleurs: [], polices: [], actions: null, raison: 'r' } }}
        configuration={{ etapes: carte.etapes, faites: carte.faites, total: carte.total, part: carte.part }} questionnaire={null}
        sync={{ brandId: 'b1', site: 'a.fr', relancer: null, raison: 'r', cout: 5 }}
        aCompleter={[]} remplir={{ action: null, cout: 5, raison: 'r' }} edition={{ action: null, valeurs: {} }}
        couleurs={[]} ton={['chaleureux et précis, jamais condescendant, toujours concret']}
        produit={{ nom: 'Crème de nuit réparatrice au bakuchiol (édition limitée)', image: null, detail: '39,00 €' }}
        affirmer={[LONG, 'Testé sous contrôle dermatologique']} interdits={['un mot à éviter bien plus long que la tuile qui le porte']}
        audiences={[{ initiale: 'P', teinte: '#111', nom: 'Parents-d’enfants-de-4-à-10-ans-qui-découvrent-la-marque', detail: null, etiquette: null }]}
        assets={[]} ajoutAssets={{ televerser: async () => ({ ok: true as const }), raison: null }} retours={{}}
      />,
    );
    // La feuille rogne bien ici · si la maquette changeait, la garde le dirait.
    expect(css(page.querySelector('.brand > .tile')!).overflow, 'la tuile de la maquette ne rogne plus · revoir cette garde').toBe('hidden');
    const pastilles = [...page.querySelectorAll('.brand .chips > .pill')];
    expect(pastilles.map((x) => x.textContent)).toEqual(['chaleureux et précis, jamais condescendant, toujours concret', LONG, 'Testé sous contrôle dermatologique', 'un mot à éviter bien plus long que la tuile qui le porte']);
    expect(pastilles.filter((x) => css(x).whiteSpace === 'nowrap').map((x) => x.textContent), 'pastille sur une seule ligne · rognée net au bord de la tuile (+105 px à 1440, +117 à 390 au banc)').toEqual([]);
    expect(pastilles.filter((x) => css(x).maxWidth !== '100%').map((x) => x.textContent), 'pastille plus large que sa rangée').toEqual([]);
    for (const sel of ['.prod > div', '.aud > div']) {
      const e = page.querySelector(sel)!;
      expect([css(e).minWidth, css(e).overflowWrap], `${sel} · le nom ne passe pas à la ligne à côté de son image`).toEqual(['0px', 'anywhere']);
    }
  });
});

describe('Rail ouvert · un nom de marque long finit par une ellipse, entier pour qui le demande', () => {
  const NOM = 'Les Ateliers Extraordinairement Longs du Nord-Pas-de-Calais & Compagnie';
  function rail() {
    const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
    const marque = { id: 'b1', nom: NOM };
    const d: DonneesCoquille = {
      entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
      marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [marque], peutGererMarques: true, admin: false, passer: null, railOuvert: true,
      utilisateur: CTX.utilisateur, espaceNom: 'GLX', credits: CTX.credits, nonLues: 0, deconnexion: async () => {},
    };
    document.body.innerHTML = renderToStaticMarkup(<Coquille donnees={d}><div className="view" /></Coquille>);
    return document.querySelector('nav.rail')!;
  }

  it('« Fiche marque <nom> » et le nom de la rangée de marque · ellipse dans `.lab` (180 px, `overflow:hidden`)', () => {
    const r = rail();
    const lien = r.querySelector('a[href="/brands/b1"]')!;
    const lignes = [...r.querySelectorAll('.brandrow .lab > strong, .brandrow .lab > small'), ...lien.querySelectorAll('.lab > strong, .lab > small')];
    expect(lignes.map((l) => l.textContent)).toEqual([NOM, 'Changer de marque', 'Marque', `Fiche marque ${NOM}`]);
    // La feuille borne le libellé et le coupe · si la maquette changeait, la garde le dirait.
    expect(css(lien.querySelector('.lab')!).overflow).toBe('hidden');
    expect(lignes.filter((l) => css(l).textOverflow !== 'ellipsis' || css(l).overflow !== 'hidden').map((l) => l.textContent), 'libellé du rail coupé net, sans ellipse (+296 px au banc)').toEqual([]);
  });

  it('le libellé entier reste lisible · dans la bulle du libellé et dans le nom du lien et du bouton de marque', () => {
    const r = rail();
    const lien = r.querySelector('a[href="/brands/b1"]')!;
    expect(lien.querySelector('.lab')!.getAttribute('title')).toBe(`Marque · Fiche marque ${NOM}`);
    expect(r.querySelector('.brandrow .lab')!.getAttribute('title')).toBe(NOM);
    expect(lien.textContent).toContain(`Fiche marque ${NOM}`);
    expect(r.querySelector('#brandsw')!.getAttribute('aria-label')).toBe(`Changer de marque · ${NOM}`);
  });
});
