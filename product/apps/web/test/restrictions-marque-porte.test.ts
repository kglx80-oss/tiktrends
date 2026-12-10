import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { schema } from '@tiktrends/db';
import { filtreMarquesLisibles, ligneLisible } from '../lib/brands';

/**
 * Restrictions de marque · LA porte des lectures hors Studios, et la garde
 * STRUCTURELLE qui empêche le défaut de revenir.
 *
 * Le défaut · `getActiveBrand` rend null sur « Toutes les marques », et
 * beaucoup d'appelants filtraient alors sur l'ESPACE seul · un membre
 * restreint à une marque (`studio_member_brand_scopes`) voyait, téléchargeait
 * ou modifiait les autres. La règle est au noyau (`marquesALire`), la porte
 * côté web est `getPorteeMarques` (`lib/brands.ts`), le filtre SQL
 * `filtreMarquesLisibles`.
 *
 * Trois gardes ici :
 *  1. un membre SANS restriction garde la requête d'avant, à l'octet près ;
 *  2. chaque fichier qui appelle `getActiveBrand` est RELEVÉ, avec ce qu'il en
 *     fait · un nouvel appelant oblige à se poser la question ;
 *  3. les formes « marque active, sinon l'espace seul » sont cherchées dans
 *     tout le code de l'application · une seule, hors dette déclarée, et la
 *     garde tombe.
 */

const dialecte = new PgDialect();
const texte = (s: ReturnType<typeof and>) => dialecte.sqlToQuery(s!);
const A = schema.assets;

describe('filtre des marques lisibles · la requête d’un membre sans restriction ne change pas', () => {
  it('« toutes » · aucun filtre, la clause est celle d’avant à l’octet près', () => {
    expect(filtreMarquesLisibles(A.brandId, 'toutes', { communs: true })).toBeUndefined();
    expect(filtreMarquesLisibles(A.brandId, 'toutes', { communs: false })).toBeUndefined();
    const avant = texte(and(eq(A.workspaceId, 'ws')));
    const apres = texte(and(eq(A.workspaceId, 'ws'), filtreMarquesLisibles(A.brandId, 'toutes', { communs: true })));
    expect(apres, 'un membre sans restriction voit sa requête changer').toEqual(avant);
  });

  it('une liste · la marque dans la liste, les communs seulement si demandés', () => {
    const avec = texte(and(eq(A.workspaceId, 'ws'), filtreMarquesLisibles(A.brandId, ['a1'], { communs: true })));
    expect(avec.sql).toContain('"brand_id" in ($2)');
    expect(avec.sql).toContain('"brand_id" is null');
    expect(avec.params).toEqual(['ws', 'a1']);
    const sans = texte(and(eq(A.workspaceId, 'ws'), filtreMarquesLisibles(A.brandId, ['a1'], { communs: false })));
    expect(sans.sql).not.toContain('is null');
  });

  it('une liste VIDE · rien d’une marque (les communs seuls, ou rien)', () => {
    expect(texte(and(filtreMarquesLisibles(A.brandId, [], { communs: true }))).sql).toContain('"brand_id" is null');
    expect(texte(and(filtreMarquesLisibles(A.brandId, [], { communs: false }))).sql).toBe('false');
  });

  it('ligneLisible · la même règle sur une ligne lue', () => {
    expect(ligneLisible('b', 'toutes', { communs: false })).toBe(true);
    expect(ligneLisible('a1', ['a1'], { communs: false })).toBe(true);
    expect(ligneLisible('a2', ['a1'], { communs: true }), 'une ligne d’une marque interdite est lisible').toBe(false);
    expect(ligneLisible(null, ['a1'], { communs: true })).toBe(true);
    expect(ligneLisible(null, ['a1'], { communs: false })).toBe(false);
  });
});

/* ───────────────────────── Garde structurelle ───────────────────────── */

const RACINE = join(__dirname, '..');
const DOSSIERS = ['app', 'lib', 'spatial', 'components'];

function sources(): Array<{ chemin: string; contenu: string }> {
  const out: Array<{ chemin: string; contenu: string }> = [];
  const parcourir = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (n !== 'node_modules' && n !== '.next') parcourir(p); continue; }
      if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)) out.push({ chemin: relative(RACINE, p).split('\\').join('/'), contenu: readFileSync(p, 'utf8') });
    }
  };
  for (const d of DOSSIERS) parcourir(join(RACINE, d));
  return out;
}

/**
 * Chaque fichier qui appelle `getActiveBrand` (ou la porte), et ce qu'il fait
 * de la marque active. « marque requise » · sans marque active, il refuse ou ne
 * lit rien ; « affichage » · la marque active ne sert qu'à un libellé, un
 * ordre ou une comparaison ; « Studios » · la portée est déjà celle de la garde
 * Studios (`ctx.marques`, `objetDansPortee`). Les autres lisent des données de
 * marque sans marque active · ils passent par `getPorteeMarques`.
 */
const APPELANTS: Record<string, string> = {
  'app/(spatial)/sp/adsmap/donnees.ts': 'marque requise · Résultats refuse sans marque active',
  'app/(spatial)/sp/assets/page.tsx': 'Bibliothèque · fenêtre, comptes, dossiers, fichier ciblé',
  'app/(spatial)/sp/brands/[id]/donnees.ts': 'affichage · « marque active » sur la fiche (admin)',
  'app/(spatial)/sp/brands/page.tsx': 'affichage · ordre et pastille de la liste des marques (admin)',
  'app/(spatial)/sp/connections/page.tsx': 'marque requise · connecteurs de la marque active (admin)',
  'app/(spatial)/sp/dashboard/analytics.ts': 'marque requise',
  'app/(spatial)/sp/dashboard/chargement.ts': 'marque requise pour ses lectures · les sauvegardes de l’Accueil passent par `chargerAccueilV5`',
  'app/(spatial)/sp/jarvis/page.tsx': 'marque requise · sans marque, le fil d’accueil (espace et personne, aucune donnée de marque)',
  'app/(spatial)/sp/jarvis/sources/page.tsx': 'marque requise',
  'app/(spatial)/sp/jarvis/veille/page.tsx': 'marque requise, dans la portée Studios',
  'app/(spatial)/sp/onboarding/page.tsx': 'marque requise pour la fiche · `listBrands` ne sert qu’au compte des marques',
  'app/(spatial)/sp/radar/page.tsx': 'Veille · marques suivies',
  'app/(spatial)/sp/saved/page.tsx': 'Veille · sauvegardes',
  'app/(spatial)/sp/settings/page.tsx': 'affichage · marque active et nommage (admin)',
  'app/(spatial)/sp/studio/iterer/page.tsx': 'marque requise · Studios (`peutCreerIteration`)',
  'app/(spatial)/sp/studio/projets/nouveau/concept/page.tsx': 'marque requise (`etatNouveauProjet`)',
  'app/(spatial)/sp/studio/projets/nouveau/page.tsx': 'marque requise · Studios (`ctx.marques`)',
  'app/(spatial)/sp/studio/projets/page.tsx': 'Studios · filtre d’affichage sur des cartes déjà dans la portée',
  'app/(spatial)/sp/tags/page.tsx': 'Veille · sans marque, le vocabulaire COMMUN seul (`isNull`)',
  'app/(spatial)/sp/veille/concurrents/page.tsx': 'marque requise',
  'app/(spatial)/sp/veille/formats/[format]/page.tsx': 'Veille · sauvegardes et suivis (`formats/donnees`)',
  'app/(spatial)/sp/veille/formats/page.tsx': 'Veille · sauvegardes et suivis (`formats/donnees`)',
  'app/(spatial)/sp/veille/page.tsx': 'Veille · sauvegardes et suivis cochés, pubs des marques suivies',
  'app/(spatial)/sp/veille/scale/page.tsx': 'Veille · sauvegardes et suivis cochés',
  'app/(spatial)/sp/veille/tendances/page.tsx': 'Veille · sauvegardes, suivis, créas du marché',
  'app/actions/adsmap-protocol.ts': 'marque requise',
  'app/actions/assets.ts': 'Bibliothèque · lectures ; une écriture sans marque active crée un élément COMMUN',
  'app/actions/assistant.ts': 'affichage · le nom de la marque dans la consigne',
  'app/actions/connections.ts': 'marque requise (admin)',
  'app/actions/decouverte.ts': 'marque requise',
  'app/actions/drive.ts': 'marque requise (admin)',
  'app/actions/inspo.ts': 'Veille · sauvegardes, formats, tags, suivis · une sauvegarde sans marque active est COMMUNE',
  'app/actions/jarvis-chat.ts': 'marque requise',
  'app/actions/jarvis-contexte.ts': 'marque requise',
  'app/actions/jarvis-veille-studio.ts': 'marque requise',
  'app/actions/jarvis.ts': 'marque requise',
  'app/actions/layout-marche.ts': 'marque requise',
  'app/actions/logo-marque.ts': 'marque requise',
  'app/actions/studios/assistant.ts': 'marque requise · Studios (`ctx.marques`)',
  'app/actions/studios/concept.ts': 'marque requise · `creerProjet` revérifie la portée Studios',
  'app/actions/studios/departs-assistant.ts': 'marque requise · Studios (`ctx.marques`)',
  'app/actions/studios/sources.ts': 'Studios · indication seulement, la portée est celle de la garde',
  'app/actions/studios/versement.ts': 'marque requise · Studios (`ctx.marques`)',
  'app/actions/video-marche.ts': 'marque requise',
  'app/api/bibliotheque/archive/route.ts': 'Bibliothèque · contenu d’un dossier téléchargé',
  'app/api/jarvis/chat/route.ts': 'marque requise · sans marque, le fil d’accueil (aucune donnée de marque)',
  'app/api/oauth/google/route.ts': 'marque requise (admin)',
  'app/api/oauth/meta/route.ts': 'marque requise (admin)',
  'app/api/oauth/shopify/route.ts': 'marque requise (admin)',
  'lib/adsmap-guard.ts': 'marque requise',
  'lib/creations-historiques.ts': 'Bibliothèque · créations des anciens studios',
  'lib/jarvis-gestes.ts': 'marque requise',
  'lib/spatial/coquille.ts': 'affichage · marque active de la coquille ; pastilles en marque requise',
  'lib/studios/activite.ts': 'Studios · comparaison à la marque du projet',
  'lib/studios/bibliotheque.ts': 'Studios (`ctx.marques`)',
  'lib/studios/notes-lignee.ts': 'Studios · comparaison à la marque du projet',
};

/**
 * Les formes « marque active, sinon l'espace seul » · chacune a été trouvée
 * dans le code au moment du relevé (inventaire du défaut).
 *  · `...(marque ? [eq(…brandId…)] : [])` · le filtre de marque, sinon rien ;
 *  · `marque ? and(…brandId…) : eq(…workspaceId…)` (ou `: espace`) ;
 *  · `if (marque) { conds.push(…brandId…) }` sans `else`.
 * Une ligne qui porte `portée-marque:` suivi d'une raison est une exception
 * DÉCIDÉE (éléments communs seuls, marque requise plus haut).
 */
const FORMES: Array<{ nom: string; motif: RegExp }> = [
  { nom: 'filtre de marque, sinon rien', motif: /\?\s*\[\s*(?:eq|or)\([^\]]*[bB]randId[^\]]*\)!?\s*\]\s*:\s*\[\s*\]/g },
  { nom: 'marque, sinon l’espace seul', motif: /\?\s*and\([^?;]*?[bB]randId[^?;]*?\)\s*:\s*(?:eq\(\s*[\w.]+\.workspaceId|espace\b)/g },
  { nom: 'filtre de marque poussé sans « else »', motif: /if\s*\(\s*!?\w+\s*\)\s*\{\s*conds\.push\([^;]*[bB]randId[^;]*;\s*\}(?!\s*else)/g },
];

/*
 * La DETTE · les fichiers où la forme existe encore, en attendant leur lot.
 * Une liste par lot (bibliothèque, Veille, le reste) · chaque lot vide la
 * sienne. Un fichier de la dette où la forme a disparu doit en sortir (la
 * garde le dit) · une dette ne s'allonge jamais.
 */
const DETTE_BIBLIOTHEQUE: string[] = [
  'app/actions/assets.ts',
  'app/api/bibliotheque/archive/route.ts',
  'lib/bibliotheque-pages.ts',
  'lib/creations-historiques.ts',
];

/*
 * (séparateur · chaque lot ne touche que sa liste)
 *
 *
 */
const DETTE_VEILLE: string[] = [
  'app/(spatial)/sp/radar/page.tsx',
  'app/(spatial)/sp/saved/page.tsx',
  'app/(spatial)/sp/veille/formats/donnees.ts',
  'app/(spatial)/sp/veille/page.tsx',
  'app/(spatial)/sp/veille/scale/page.tsx',
  'app/(spatial)/sp/veille/tendances/page.tsx',
  'app/actions/inspo.ts',
  'lib/veille-tags.ts',
];

/*
 * (séparateur · chaque lot ne touche que sa liste)
 *
 *
 */
const DETTE_RESTE: string[] = [
  'lib/accueil-v5.ts',
];

const DETTE = new Set([...DETTE_BIBLIOTHEQUE, ...DETTE_VEILLE, ...DETTE_RESTE]);

describe('garde structurelle · « marque active, sinon tout l’espace » ne passe plus sans la porte', () => {
  const fichiers = sources();

  it('chaque appelant de `getActiveBrand` est relevé, avec ce qu’il fait de la marque active', () => {
    const appelants = fichiers
      .filter((f) => f.chemin !== 'lib/brands.ts' && /\bgetActiveBrand\s*\(/.test(f.contenu))
      .map((f) => f.chemin);
    const nouveaux = appelants.filter((c) => !(c in APPELANTS));
    expect(nouveaux, 'nouvel appel à `getActiveBrand` · s’il lit des données de marque sans marque active, passe par `getPorteeMarques` (lib/brands.ts), puis classe le fichier dans APPELANTS').toEqual([]);
    const fantomes = Object.keys(APPELANTS).filter((c) => {
      const f = fichiers.find((x) => x.chemin === c);
      return !f || !/\b(getActiveBrand|getPorteeMarques)\s*\(/.test(f.contenu);
    });
    expect(fantomes, 'APPELANTS nomme un fichier qui n’appelle plus ni `getActiveBrand` ni la porte · retire-le').toEqual([]);
  });

  it('aucune forme « marque active, sinon l’espace seul » hors de la dette déclarée', () => {
    const trouvees: string[] = [];
    const parFichier = new Map<string, number>();
    for (const f of fichiers) {
      for (const { nom, motif } of FORMES) {
        for (const m of f.contenu.matchAll(motif)) {
          const debut = f.contenu.lastIndexOf('\n', m.index!) + 1;
          const fin = f.contenu.indexOf('\n', m.index! + m[0].length);
          if (/portée-marque:\s*\S/.test(f.contenu.slice(debut, fin < 0 ? undefined : fin))) continue;
          parFichier.set(f.chemin, (parFichier.get(f.chemin) ?? 0) + 1);
          if (!DETTE.has(f.chemin)) trouvees.push(`${f.chemin}:${f.contenu.slice(0, m.index).split('\n').length} · ${nom}`);
        }
      }
    }
    expect(trouvees, 'une lecture « marque active, sinon l’espace seul » rend les marques interdites à un membre restreint · `getPorteeMarques` + `filtreMarquesLisibles` (lib/brands.ts)').toEqual([]);
    const soldees = [...DETTE].filter((c) => !parFichier.has(c));
    expect(soldees, 'ce fichier de la dette n’a plus la forme · retire-le de sa liste DETTE_*').toEqual([]);
  });
});
