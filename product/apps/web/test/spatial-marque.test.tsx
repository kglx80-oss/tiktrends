// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { carteConfigurationMarque, lireReglesMarque, ajouterRegleMarque } from '@tiktrends/core';
import { parite, type CorrectifParite } from './spatial/parite';

vi.mock('next/navigation', () => ({
  usePathname: () => '/brands/b1',
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { FournisseurSpatial, type CtxSpatial } from '../spatial/coquille/contexte';
import { Marque } from '../spatial/vues/marque/Marque';
import { Identite } from '../spatial/vues/marque/Identite';
import { Offre, TITRE_PRODUIT_MIN } from '../spatial/vues/marque/Offre';
import { Personas } from '../spatial/vues/marque/Personas';
import { Regles } from '../spatial/vues/marque/Regles';
import { sousNavMarque, type PropsFaviconMarque, type PropsSyncSite } from '../spatial/vues/marque/base';

/**
 * Parité de structure des cinq écrans de la fiche Marque avec la maquette
 * (`docs/spatial/reference/<route>.html`). Les props reproduisent les MÊMES
 * nombres d'éléments que le fragment · les textes, eux, sont libres (la
 * parité les ignore, nos données sont réelles).
 */

const CTX: CtxSpatial = {
  utilisateur: { nom: 'Test Personne', initiales: 'TP', email: 't@x.fr', role: 'Propriétaire' },
  credits: { solde: 120, dotation: 200, illimite: false },
  nonLues: 4, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {},
};
// React 19 précède le balisage d'un `<link rel=preload>` par image · ce
// n'est pas l'écran, on le retire avant la comparaison.
const rendre = (n: React.ReactNode) => renderToStaticMarkup(<FournisseurSpatial value={CTX}>{n}</FournisseurSpatial>).replace(/^(?:<link[^>]*>)+/, '');
const action = async () => {};
const appel = async () => ({});

const favicon: PropsFaviconMarque = { brandId: 'b1', image: null, initiale: 'A', titre: 't', detail: 'd', recuperer: appel, raisonRecuperer: null, importLogo: { logos: [], defaut: null, couleurs: [], polices: [], actions: null, raison: 'r' } };
const sync: PropsSyncSite = { brandId: 'b1', site: 'a.fr', relancer: action, raison: null, cout: 5 };
const nav = sousNavMarque('b1');

/**
 * Écarts DÉCLARÉS · valeurs longues (banc 2026-12-01, recette propriétaire #12) ·
 * la feuille de la maquette pose `.pill{white-space:nowrap}` dans des tuiles
 * `overflow:hidden`, et des colonnes flexibles sans `min-width:0` · une valeur
 * saisie longue y était rognée net (« Peut affirmer », +105 px à 1440, +117 à
 * 390) ou poussait sa colonne. Chaque correctif est un style en ligne, posé
 * aux seules places qui portent une valeur de la fiche.
 */
const PASTILLE = ['white-space', 'max-width', 'overflow-wrap'];
const VALEURS_LONGUES = {
  sync: { selecteur: 'section.tile > div[style*="320px"]', style: ['overflow-wrap'], motif: 'le domaine du site, sans espace, passe à la ligne' },
  favicon: { selecteur: '.favt', style: ['overflow-wrap'], motif: '« Récupéré depuis <domaine> » passe à la ligne' },
  dd: { selecteur: 'dl.kv2 > dd', style: ['overflow-wrap'], motif: 'une valeur sans espace (adresse, domaine) passe à la ligne dans sa colonne' },
  options: { selecteur: 'dl.kv2 > dd > .opt2', style: PASTILLE, motif: 'un tag, une langue, un ton long passe à la ligne, jamais plus large que sa rangée' },
  pastillesKv: { selecteur: 'dl.kv2 > dd > .pill', style: PASTILLE, motif: 'un mot à utiliser / éviter long passe à la ligne' },
  chips: { selecteur: '.brand .chips > .pill', style: PASTILLE, motif: '« Peut affirmer » · la promesse était rognée net au bord de la tuile' },
  produit: { selecteur: '.prod > div', style: ['min-width', 'overflow-wrap'], motif: 'le nom du produit phare passe à la ligne à côté de sa photo' },
  audience: { selecteur: '.aud > div', style: ['min-width', 'overflow-wrap'], motif: 'le nom d’un persona passe à la ligne à côté de son initiale' },
  produits: { selecteur: '.grid2 > section.tile:first-child .prow', style: ['flex-wrap'], motif: 'au téléphone, le nom du produit tombait à 15 px de large et chevauchait son état (+44 px à 360) · l’état et le retrait passent à la ligne' },
} satisfies Record<string, CorrectifParite>;
const C = VALEURS_LONGUES;
/**
 * Écart DÉCLARÉ · contraste (banc vague 2 · 1,83:1) · le statut du persona choisi
 * (`small.faint`, `--fg3` à 11 px) sur le dégradé du bouton pressé · il prend
 * l'encre du bouton (`color:inherit`, `--on`), 6,79:1 au pire arrêt.
 */
const STATUT_PERSONA_ACTIF: CorrectifParite = { selecteur: '[aria-label="Persona"] > button[aria-pressed="true"] > small', style: ['color'], motif: '« Validé » du persona choisi lisible sur le dégradé · 1,83:1 → 6,79:1' };
const CORRECTIFS_MARQUE = [C.sync, C.favicon, C.chips, C.produit, C.audience];
const CORRECTIFS_IDENTITE = [C.sync, C.favicon, C.dd, C.options, C.pastillesKv];
const CORRECTIFS_OFFRE = [C.sync, C.dd, C.options, C.pastillesKv, C.produits];

describe('Spatial · Marque · parité de structure avec la maquette', () => {
  it('« Marque » (vue d’ensemble) reproduit la maquette', () => {
    const carte = carteConfigurationMarque({ manquesFiche: 5, metaConnecte: false, concurrentsSuivis: 0, concurrentsRenseignes: 2, sauvegardes: 0, lotsLances: 0, personnes: 1 }, 'b1');
    const html = rendre(
      <Marque
        sousNav={nav} brandId="b1" nom="A" favicon={favicon}
        configuration={{ etapes: carte.etapes, faites: carte.faites, total: carte.total, part: carte.part }}
        questionnaire="/onboarding?redo=1" sync={sync}
        aCompleter={['img', 'tag', 'cal', 'chat', 'bulb'].map((icone, i) => ({ cle: `c${i}`, titre: 't', detail: 'd', icone, cible: i % 2 ? { type: 'lien' as const, href: '/x' } : { type: 'champ' as const, champ: 'usp' as const, saisie: 'texte' as const } }))}
        remplir={{ action, cout: 5, raison: null }}
        edition={{ action, valeurs: { id: 'b1' } }}
        couleurs={['#111', '#222', '#333', '#444']} ton={['a', 'b', 'c']}
        produit={{ nom: 'p', image: 'https://x/p.png', detail: 'd' }}
        affirmer={['a', 'b', 'c']} interdits={['a', 'b']}
        audiences={[{ initiale: 'A', teinte: '#111', nom: 'a', detail: 'd', etiquette: 'Proposé' }, { initiale: 'B', teinte: '#222', nom: 'b', detail: 'd', etiquette: null }]}
        assets={[1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: `a${i}`, src: `/api/asset/a${i}` }))}
        ajoutAssets={{ televerser: async () => ({ ok: true as const }), raison: null }}
        retours={{}}
      />,
    );
    // `.favv` · la maquette dessine un SVG fictif, l'écran montre la vraie image (logo ou favicon du site).
    const p = parite(html, 'marque', { ignorer: ['.favv'], correctifs: CORRECTIFS_MARQUE });
    expect(p.rendu).toEqual(p.reference);
  });

  it('« Identité » reproduit la maquette', () => {
    const opts = (...on: number[]) => ({ type: 'options' as const, options: on.map((o, i) => ({ texte: `o${i}`, on: o === 1 })) });
    const html = rendre(
      <Identite
        sousNav={nav} brandId="b1" favicon={favicon} sync={sync}
        identite={{ complet: true, lignes: [
          { dt: 'Nom', dd: { type: 'texte', texte: 'A' } }, { dt: 'Site', dd: { type: 'texte', texte: 'a.fr' } },
          { dt: 'Secteur', dd: opts(1, 0, 0) }, { dt: 'Tags', dd: opts(1, 1, 1) }, { dt: 'Langues', dd: opts(1, 1) },
          { dt: 'Logo', dd: { type: 'logo', image: null, initiale: 'A', legende: 'l' } },
        ] }}
        couleurs={['#111', '#222', '#333', '#444'].map((code) => ({ code }))}
        typo={[{ dt: 'a', dd: { type: 'texte', texte: 'x' } }, { dt: 'b', dd: { type: 'texte', texte: 'y' } }]}
        ton={{ complet: true, lignes: [{ dt: 'a', dd: opts(1, 0, 1, 0, 1, 0) }, { dt: 'b', dd: opts(1, 0) }, { dt: 'c', dd: opts(1, 0, 0) }] }}
        vocabulaire={[{ dt: 'a', dd: { type: 'pastilles', classe: 'g', pastilles: ['a', 'b', 'c', 'd'] } }, { dt: 'b', dd: { type: 'pastilles', classe: 'r', pastilles: ['a', 'b', 'c'] } }]}
      />,
    );
    const p = parite(html, 'identite', { ignorer: ['.favv'], correctifs: CORRECTIFS_IDENTITE });
    expect(p.rendu).toEqual(p.reference);
  });

  it('« Offre » reproduit la maquette', () => {
    const html = rendre(
      <Offre
        sousNav={nav} brandId="b1" sync={sync}
        produits={[1, 2, 3].map((i) => ({ id: `p${i}`, nom: 'p', image: 'https://x/p.png', detail: 'd', complet: i === 1 }))}
        aCompleter="2 fiches à compléter"
        detail={{ nom: 'p', lignes: [
          { dt: 'Prix', dd: { type: 'texte', texte: '1 €' } },
          { dt: 'Tranche', dd: { type: 'options', options: [{ texte: 'a', on: false }, { texte: 'b', on: true }, { texte: 'c', on: false }] } },
          { dt: 'Peut', dd: { type: 'pastilles', classe: 'g', pastilles: ['a', 'b', 'c'] } },
          { dt: 'Jamais', dd: { type: 'pastilles', classe: 'r', pastilles: ['a', 'b'] } },
        ] }}
        ajouter={action} shopify={null} retours={{}}
      />,
    );
    // `.prow` · la maquette simule trois produits avec UNE image teintée par
    // des filtres CSS (`filter:hue-rotate`) · nos lignes montrent la vraie photo.
    // 3e tuile · « Offres & conditions » n'a aucune table · l'écran dit l'état
    // vide au lieu des trois offres d'exemple (la tuile elle-même est comparée).
    const p = parite(html, 'offre', { ignorer: ['.prow', '.grid2 > section:nth-child(3)'], correctifs: CORRECTIFS_OFFRE });
    expect(p.rendu).toEqual(p.reference);
  });

  /**
   * Lot 9 bis V5 · écart DÉCLARÉ · « Offres & conditions » est lue en base · la
   * tuile reprend la grille de la maquette (une `.prow` par offre, puis une par
   * condition essentielle manquante) et la tuile elle-même est comparée, avec
   * ses enfants. Les ajouts (`[data-offres]`) n'existent qu'à trois places ·
   * les gestes d'une offre DANS son `.t`, « Nouvelle offre » juste après la
   * grille, et la tuile « Allégations » en dernier enfant de la grille de la
   * fiche, juste après celle des offres. Ailleurs, en double, ou absents quand
   * ils sont passés, la parité tombe.
   *
   * « Dans les tests » d'une offre (`[data-offres="tests"]`) · seulement dans
   * le `.t` d'une offre, JUSTE AVANT ses gestes, une fois par offre au plus ·
   * `tests` · combien la page en a passé (0 · aucun n'est admis).
   */
  function sansOffres(html: string, tests = 0): string {
    const t = document.createElement('template');
    t.innerHTML = html;
    const tuile = t.content.querySelector('section[aria-label="Offres de la marque"]');
    const gestes = [...t.content.querySelectorAll('[data-offres="gestes"]')];
    const nouvelle = [...t.content.querySelectorAll('[data-offres="nouvelle"]')];
    const allegations = [...t.content.querySelectorAll('[data-offres="allegations"]')];
    const dansLesTests = [...t.content.querySelectorAll('[data-offres="tests"]')];
    const autres = [...t.content.querySelectorAll('[data-offres]')].filter((e) => !['gestes', 'nouvelle', 'allegations', 'tests'].includes(e.getAttribute('data-offres')!));
    if (!tuile || autres.length || nouvelle.length !== 1 || allegations.length !== 1 || !gestes.length || dansLesTests.length !== tests) return html;
    if (!gestes.every((g) => g.parentElement!.matches('.prow > .t') && tuile.contains(g) && !g.nextElementSibling)) return html;
    if (!dansLesTests.every((d) => d.parentElement!.matches('.prow > .t') && d.nextElementSibling?.matches('[data-offres="gestes"]') && tuile.contains(d))) return html;
    if (nouvelle[0]!.parentElement !== tuile || !nouvelle[0]!.previousElementSibling?.matches('.grid3')) return html;
    const a = allegations[0]!;
    if (!a.parentElement!.matches('.grid2') || a.parentElement!.lastElementChild !== a || a.previousElementSibling !== tuile) return html;
    [...dansLesTests, ...gestes, ...nouvelle, ...allegations].forEach((e) => e.remove());
    return t.innerHTML;
  }

  it('lot 9 bis · « Offres & conditions » lue en base (offres, condition manquante) et « Allégations » gardent la parité · la tuile est comparée, seuls les ajouts déclarés, à leur place', () => {
    const geste = { enregistrer: async () => ({ ok: true as const, id: 'x' }), archiver: async () => ({ ok: true as const, id: 'x' }), raison: null };
    const offre = (i: number, active: boolean) => ({ id: `o${i}`, intitule: `Offre ${i}`, detail: 'Remise · −20 %', active, editable: { id: `o${i}`, intitule: `Offre ${i}`, type: 'remise', conditions: '−20 %' }, creerPub: { href: active ? '/studio/projets/nouveau?type=ads&offre=x' : null, raison: active ? null : 'r' } });
    const html = rendre(
      <Offre
        sousNav={nav} brandId="b1" sync={sync}
        produits={[1, 2, 3].map((i) => ({ id: `p${i}`, nom: 'p', image: 'https://x/p.png', detail: 'd', complet: i === 1 }))}
        aCompleter="2 fiches à compléter"
        detail={{ nom: 'p', lignes: [
          { dt: 'Prix', dd: { type: 'texte', texte: '1 €' } },
          { dt: 'Tranche', dd: { type: 'options', options: [{ texte: 'a', on: false }, { texte: 'b', on: true }, { texte: 'c', on: false }] } },
          { dt: 'Peut', dd: { type: 'pastilles', classe: 'g', pastilles: ['a', 'b', 'c'] } },
          { dt: 'Jamais', dd: { type: 'pastilles', classe: 'r', pastilles: ['a', 'b'] } },
        ] }}
        ajouter={action} shopify={null} retours={{}}
        offres={{ liste: [offre(1, false), offre(2, true)], manque: 'Garantie manquante', manquantes: [{ type: 'garantie', libelle: 'Garantie' }], gestes: geste }}
        allegations={{ liste: [{ id: 'a1', texte: 'Hydrate 24 h', preuve: null, statut: 'a_prouver', libelleStatut: 'À prouver', signal: 's', archivee: false, editable: { id: 'a1', texte: 'Hydrate 24 h', preuve: null, statut: 'a_prouver' } }], gestes: geste }}
      />,
    );
    expect(html.split('data-offres="gestes"').length - 1, 'les gestes d’une offre manquent').toBe(2);
    const nettoye = sansOffres(html);
    expect(nettoye, 'un ajout du lot 9 bis manque, est en trop ou hors de sa place').not.toBe(html);
    // `.prow` · leurs enfants (photo produit, gestes) restent ignorés comme avant · la tuile des offres, elle, est comparée.
    const p = parite(nettoye, 'offre', { ignorer: ['.prow'], correctifs: CORRECTIFS_OFFRE });
    expect(p.rendu).toEqual(p.reference);
  });

  it('« Dans les tests » d’une offre (lots, lecture, gestes) et la règle sous la grille gardent la parité · seulement dans le `.t`, juste avant ses gestes', () => {
    const geste = { enregistrer: async () => ({ ok: true as const, id: 'x' }), archiver: async () => ({ ok: true as const, id: 'x' }), raison: null };
    const gestesOffre = {
      groupe: 'offre' as const, id: 'o2', nom: 'Offre 2', libelles: { iterer: 'Itérer sur cette offre', hypothese: 'Créer une hypothèse', titre: 'Créer une hypothèse · Offre 2' },
      iterer: { href: null, adId: null, raison: 'r' }, hypothese: { depart: { parties: { si: 'a', alors: '', parceQue: 'b' }, variable: 'offer' as const }, note: 'n', source: { type: 'libre' as const } },
    };
    const offre = (i: number, tests: Parameters<typeof Offre>[0]['offres'] extends infer O ? O extends { liste: readonly (infer L)[] } ? L extends { tests?: infer T } ? T : never : never : never) => ({
      id: `o${i}`, intitule: `Offre ${i}`, detail: 'Remise · −20 %', active: true, editable: { id: `o${i}`, intitule: `Offre ${i}`, type: 'remise', conditions: '−20 %' }, creerPub: { href: '/studio/projets/nouveau?type=ads&offre=x', raison: null }, tests,
    });
    const html = rendre(
      <Offre
        sousNav={nav} brandId="b1" sync={sync}
        produits={[1, 2, 3].map((i) => ({ id: `p${i}`, nom: 'p', image: 'https://x/p.png', detail: 'd', complet: i === 1 }))}
        aCompleter="2 fiches à compléter"
        detail={{ nom: 'p', lignes: [
          { dt: 'Prix', dd: { type: 'texte', texte: '1 €' } },
          { dt: 'Tranche', dd: { type: 'options', options: [{ texte: 'a', on: false }, { texte: 'b', on: true }, { texte: 'c', on: false }] } },
          { dt: 'Peut', dd: { type: 'pastilles', classe: 'g', pastilles: ['a', 'b', 'c'] } },
          { dt: 'Jamais', dd: { type: 'pastilles', classe: 'r', pastilles: ['a', 'b'] } },
        ] }}
        ajouter={action} shopify={null} retours={{}}
        offres={{
          liste: [
            offre(1, { ferme: false, tests: 2, lots: 1, lecture: 'effectif', phrase: 'p', regle: null, lotsDeTest: [{ id: 'l1', href: '/adsmap/lots/l1', libelle: 'Lot #1' }], gestes: null, silence: 's', raisonHypothese: null }),
            offre(2, { ferme: false, tests: 6, lots: 1, lecture: 'au_dessus', phrase: 'p', regle: null, lotsDeTest: [{ id: 'l2', href: '/adsmap/lots/l2', libelle: 'Lot #2' }], gestes: gestesOffre, silence: null, raisonHypothese: null }),
          ],
          manque: 'Garantie manquante', manquantes: [{ type: 'garantie', libelle: 'Garantie' }], gestes: geste, regle: 'Sur toute la marque · r',
        }}
        allegations={{ liste: [], gestes: geste }}
      />,
    );
    expect(html, 'les lots de test ne sont pas rendus').toContain('data-lot-de-test="l2"');
    expect(html, 'les gestes de l’offre qui se détache ne sont pas rendus').toContain('data-gestes-offre="o2"');
    expect(sansOffres(html), 'un « Dans les tests » non déclaré passerait').toBe(html);
    const nettoye = sansOffres(html, 2);
    expect(nettoye, '« Dans les tests » manque, est en trop ou hors de sa place').not.toBe(html);
    const p = parite(nettoye, 'offre', { ignorer: ['.prow'], correctifs: CORRECTIFS_OFFRE });
    expect(p.rendu).toEqual(p.reference);
  });

  it('« Dans les tests » d’un persona (lots, gestes) reste dans la case déclarée de la maquette', () => {
    const P = (i: number) => ({ id: `p${i}`, initiale: 'A', teinte: '#111', nom: `A${i}, 30 ans`, statut: { libelle: 'Validé', classe: 'g' as const }, description: 'd',
      desirs: ['a', 'b', 'c'], freins: ['a', 'b', 'c'], objections: ['a', 'b', 'c'], citations: ['a', 'b', 'c', 'd'], sources: 4,
      tests: { ferme: false as const, tests: 6, lots: 1, lecture: 'au_dessus' as const, phrase: 'p', regle: 'r', lotsDeTest: [{ id: 'l1', href: '/adsmap/lots/l1', libelle: 'Lot #1' }],
        gestes: { groupe: 'persona' as const, id: `p${i}`, nom: `A${i}`, libelles: { iterer: 'Itérer sur ce persona', hypothese: 'Créer une hypothèse', titre: 't' },
          iterer: { href: '/studio/iterer?iter=x', adId: 'x', raison: null }, hypothese: { depart: { parties: { si: 'a', alors: '', parceQue: 'b' }, variable: null }, note: 'n', source: { type: 'persona' as const, personaId: `p${i}` } } },
        silence: null, raisonHypothese: null } });
    const html = rendre(
      <Personas
        sousNav={nav} brandId="b1" nom="A" personas={[P(1), P(2), P(3)]}
        scenarios={[{ titre: 'a', contexte: 'b' }, { titre: 'c', contexte: 'd' }]}
        jarvis="/jarvis" creerPub="/studio/projets/nouveau?type=ads" ajouterPersona={action} ajouterScenario={null} retours={{}}
      />,
    );
    const t = document.createElement('template');
    t.innerHTML = html;
    const caseTests = t.content.querySelector('section.tile > div:nth-of-type(3) > div:nth-child(3)');
    expect(caseTests?.querySelector('[data-gestes-persona="p1"]'), 'les gestes ne sont pas dans la case « Dans les tests »').toBeTruthy();
    expect(caseTests?.querySelector('[data-lot-de-test="l1"]'), 'les lots ne sont pas dans la case « Dans les tests »').toBeTruthy();
    expect(t.content.querySelectorAll('[data-gestes-persona], [data-lot-de-test]').length, 'un ajout hors de la case déclarée').toBe(2);
    const p = parite(html, 'clients', { ignorer: ['section.tile > div:nth-of-type(3) > div:nth-child(3)'], correctifs: [STATUT_PERSONA_ACTIF] });
    expect(p.rendu).toEqual(p.reference);
  });

  it('« Personas » reproduit la maquette', () => {
    const P = (i: number) => ({ id: `p${i}`, initiale: 'A', teinte: '#111', nom: `A${i}, 30 ans`, statut: { libelle: 'Validé', classe: 'g' as const }, description: 'd',
      desirs: ['a', 'b', 'c'], freins: ['a', 'b', 'c'], objections: ['a', 'b', 'c'], citations: ['a', 'b', 'c', 'd'], sources: 4 });
    const html = rendre(
      <Personas
        sousNav={nav} brandId="b1" nom="A" personas={[P(1), P(2), P(3)]}
        scenarios={[{ titre: 'a', contexte: 'b' }, { titre: 'c', contexte: 'd' }]}
        jarvis="/jarvis" creerPub="/studio/projets/nouveau?type=ads" ajouterPersona={action} ajouterScenario={null} retours={{}}
      />,
    );
    // 3e case de la 2e grille · « Angles mesurés » par persona n'a aucune
    // source (aucun lot n'est rattaché à un persona) · l'écran le dit.
    const p = parite(html, 'clients', { ignorer: ['section.tile > div:nth-of-type(3) > div:nth-child(3)'], correctifs: [STATUT_PERSONA_ACTIF] });
    expect(p.rendu).toEqual(p.reference);
  });

  /**
   * Lot 9 V5 · écart DÉCLARÉ · rang et segment d'un persona, « Modifier » et
   * « Valider ce persona » (`[data-lot9]`) n'existent que si la base les porte
   * (rang, segment) ou si les gestes sont branchés, et seulement à ces places ·
   * le rang dans la puce juste après la pastille, les pastilles rang et segment
   * dans la ligne du nom, les deux gestes dans la rangée de « Créer une pub ».
   * Ailleurs, ou en trop, ils font tomber la parité.
   */
  function sansLot9(html: string, attendus: number): string {
    const t = document.createElement('template');
    t.innerHTML = html;
    const ajouts = [...t.content.querySelectorAll('[data-lot9]')];
    const aSaPlace = (e: Element) => {
      const parent = e.parentElement!;
      if (e.matches('b[data-lot9="rang"]')) return parent.matches('[aria-label="Persona"] > button') && !!e.previousElementSibling?.matches('span.av');
      if (e.matches('span.pill[data-lot9="rang"], span.pill[data-lot9="segment"]')) return !!parent.firstElementChild?.matches('h2');
      if (e.matches('span[data-lot9="modifier"], span[data-lot9="valider"]')) return !!parent.firstElementChild?.matches('.btn.pri') && (parent.firstElementChild!.textContent ?? '').includes('Créer une pub');
      return false;
    };
    if (ajouts.length !== attendus || !ajouts.every(aSaPlace)) return html;
    ajouts.forEach((e) => e.remove());
    return t.innerHTML;
  }

  it('lot 9 · des personas classés et segmentés, « Modifier » et « Valider » branchés, gardent la parité · seuls ces ajouts, à leur place', () => {
    const P = (i: number) => ({ id: `p${i}`, initiale: 'A', teinte: '#111', nom: `A${i}, 30 ans`, statut: { libelle: 'Validé', classe: 'g' as const }, description: 'd',
      desirs: ['a', 'b', 'c'], freins: ['a', 'b', 'c'], objections: ['a', 'b', 'c'], citations: ['a', 'b', 'c', 'd'], sources: 4,
      // `aValider` force « Valider ce persona » · la pastille de statut garde la classe de la maquette.
      rang: i, segment: 'Jeunes parents', aValider: true,
      editable: { id: `p${i}`, nom: `A${i}`, description: 'd', segment: 'Jeunes parents', rang: i, desirs: ['a'], freins: ['b'], objections: ['c'] } });
    const html = rendre(
      <Personas
        sousNav={nav} brandId="b1" nom="A" personas={[P(1), P(2), P(3)]}
        scenarios={[{ titre: 'a', contexte: 'b' }, { titre: 'c', contexte: 'd' }]}
        jarvis="/jarvis" creerPub="/studio/projets/nouveau?type=ads" ajouterPersona={action} ajouterScenario={null} retours={{}}
        edition={{ modifier: { action: async () => ({ ok: true as const }), raison: null }, valider: { action: async () => ({ ok: true as const }), raison: null } }}
      />,
    );
    // Trois rangs dans les puces, rang et segment du persona affiché, ses deux gestes.
    expect(html.split('data-lot9=').length - 1, 'un ajout du lot 9 manque ou est en trop').toBe(7);
    const p = parite(sansLot9(html, 7), 'clients', { ignorer: ['section.tile > div:nth-of-type(3) > div:nth-child(3)'], correctifs: [STATUT_PERSONA_ACTIF] });
    expect(p.rendu).toEqual(p.reference);
  });

  it('« Règles » reproduit la maquette', () => {
    let t = '';
    for (const [type, r] of [['ban', 'a'], ['ban', 'b'], ['ban', 'c'], ['ban', 'd'], ['must', 'e'], ['pref', 'f'], ['pref', 'g']] as const) t = ajouterRegleMarque(t, type, r)!;
    expect(lireReglesMarque(t)).toHaveLength(7);
    const html = rendre(
      <Regles
        sousNav={nav} brandId="b1" texte={t} enregistrer={async () => ({ ok: true as const })} raison={null} jarvis="/jarvis"
        sources={{ lignes: [{ libelle: 'a', branchee: true }, { libelle: 'b', branchee: true }, { libelle: 'c', branchee: true }, { libelle: 'd', branchee: false }], manquantes: '1 manquante' }}
      />,
    );
    const p = parite(html, 'regles');
    expect(p.rendu).toEqual(p.reference);
  });
});

/* ───────────────────────── Rien de la maquette en production ───────────────────────── */

const WEB = join(__dirname, '..');
const fichiers = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? fichiers(p) : /\.tsx?$/.test(n) ? [p] : []; });

describe('Spatial · Marque · aucune donnée d’exemple ni ponctuation interdite', () => {
  const sources = [...fichiers(join(WEB, 'spatial', 'vues', 'marque')), ...fichiers(join(WEB, 'app', '(spatial)', 'sp', 'brands')), join(WEB, 'lib', 'spatial', 'pastilles', 'marque.ts')];
  it('aucun nom, chiffre ou « Prototype » de la maquette dans les vues et les pages', () => {
    const fautes = sources.flatMap((f) => {
      const s = readFileSync(f, 'utf8');
      return ['Neva', 'neva.fr', 'Claire', 'Jacques', 'Samir', 'Sarah', 'Mehdi', 'Kevin', 'Prototype', '1 240', '1 284', 'ÉTÉ20', 'Ploufy'].filter((m) => s.includes(m)).map((m) => `${f.split('/web/')[1]} · ${m}`);
    });
    expect(fautes).toEqual([]);
  });
  it('aucun tiret cadratin ni « Trendtrack » dans le texte', () => {
    const fautes = sources.filter((f) => /—|Trendtrack/i.test(readFileSync(f, 'utf8')));
    expect(fautes).toEqual([]);
  });
});

/**
 * Offre · les rangées de produit au téléphone (relevé du banc, main f670c259) ·
 * la colonne du nom tombait à 15-30 px à 360 (45-60 à 390) · le nom sortait
 * de sa colonne et chevauchait l'état (+11 à +44 px) ; un mot plus long
 * élargissait la grille au-delà de la tuile et rognait le retrait de 35 px.
 * On lit le HTML RENDU · le nom garde sa colonne minimale, l'état et le
 * retrait forment UN groupe qui passe à la ligne ensemble.
 */
describe('Spatial · Offre · une rangée de produit ne chevauche plus son état au téléphone', () => {
  // Mesuré au banc · « réparatrice » (gras 13 px), le plus long mot des noms du semis, ~70 px.
  const MOT_LE_PLUS_LONG_MESURE = 70;
  const html = rendre(
    <Offre sousNav={nav} brandId="b1" sync={sync} aCompleter={null} detail={null} ajouter={action} shopify={null} retours={{}}
      produits={[{ id: 'p1', nom: 'Crème de nuit réparatrice au bakuchiol', image: null, detail: '24,50 € · fiche complète', complet: true }, { id: 'p2', nom: 'Coffret routine complète', image: 'https://x/p.png', detail: '89,00 €', complet: false }]}
      gestion={{ retirer: action, importer: { action: null, cout: null, raison: 'r' }, boutique: { domaine: null, synchroniser: null } }}
      offres={{ liste: [], manque: null, manquantes: [{ type: 'garantie', libelle: 'Garantie' }], gestes: { enregistrer: async () => ({ ok: true as const, id: 'x' }), archiver: async () => ({ ok: true as const, id: 'x' }), raison: null } }} />,
  );
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // La tuile « Produits » (la première de la grille) · le sélecteur ne dépend pas du correctif.
  const PRODUITS = '.grid2 > section.tile:first-child .prow';
  const rangees = [...doc.querySelectorAll<HTMLElement>(PRODUITS)];

  it('chaque rangée passe à la ligne, et le nom garde une colonne plus large que le plus long mot mesuré', () => {
    expect(rangees, 'les rangées de produit ne sont pas rendues').toHaveLength(2);
    expect(TITRE_PRODUIT_MIN, 'la colonne minimale du nom est plus étroite que le plus long mot mesuré · il sort et chevauche l’état').toBeGreaterThan(MOT_LE_PLUS_LONG_MESURE);
    for (const r of rangees) {
      expect(r.style.flexWrap, 'la rangée ne passe pas à la ligne · la colonne du nom tombe à 15 px à 360').toBe('wrap');
      const t = r.querySelector<HTMLElement>(':scope > .t')!;
      expect(t.style.flexBasis, 'la colonne du nom n’a plus de largeur minimale · elle se laisse écraser par l’état et le retrait').toBe(`${TITRE_PRODUIT_MIN}px`);
      expect(t.style.overflowWrap, 'un mot plus long que la colonne la pousse · la grille dépasse la tuile et rogne le retrait').toBe('anywhere');
    }
  });

  it('l’état et le retrait forment UN groupe, poussé à droite · ils passent à la ligne ensemble, jamais l’un sans l’autre', () => {
    for (const r of rangees) {
      const enfants = [...r.children] as HTMLElement[];
      expect([enfants.length, enfants[1]!.className, enfants[2]!.hasAttribute('data-actions-produit')], 'la rangée n’a plus trois blocs (photo, nom, groupe d’actions) · l’état et le retrait passent à la ligne séparément').toEqual([3, 't', true]);
      const groupe = enfants[2]!;
      expect(groupe.querySelector('.pill'), 'l’état n’est pas dans le groupe').not.toBeNull();
      expect(groupe.querySelector('button[aria-label^="Retirer le produit"], [aria-label^="Retirer le produit"]'), 'le retrait n’est pas dans le groupe').not.toBeNull();
      expect([groupe.style.display, groupe.style.marginLeft], 'le groupe n’est pas une rangée poussée à droite').toEqual(['flex', 'auto']);
    }
  });

  it('les autres rangées (offres, allégations) ne sont pas touchées', () => {
    const autres = [...doc.querySelectorAll('.prow')].filter((r) => !r.matches(PRODUITS));
    expect(autres.length, 'aucune autre rangée rendue · la garde ne regarde rien').toBeGreaterThan(0);
    expect(autres.filter((r) => r.hasAttribute('style')), 'une autre rangée reçoit le style des produits').toHaveLength(0);
  });
});
