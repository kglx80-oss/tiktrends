import { describe, expect, it } from 'vitest';
import {
  presentationNotif, FILTRES_NOTIF, TYPES_NOTIF_CONNUS, notifDansFiltre, nonLuesParFiltre, grouperNotifs, quandNotif, libelleNonLues,
  groupesPalette, entreesTheme, filtrerPalette, selectionVoisine, modulesMobiles, entreeChangerMarque, destinationExiste, typeEntreePalette, entreesRail, entreesRailEspace, pastilleAImporter,
  sousTitreTiroirJarvis, suggestionsTiroirJarvis, brouillonAvecSuggestion, texteTourJarvis,
  etapesParcours, progressionParcours, libelleEtapeParcours, reponsesParcours, basculerObjectif, texteBienvenueParcours,
  boutonPrincipalParcours, marqueSaisieValide, lignesOffreParcours, PROFILS_PARCOURS, OBJECTIFS_PARCOURS,
} from '../src';

/* ───────────── Notifications ───────────── */

describe('Spatial · coquille · notifications', () => {
  it('chaque type réellement émis est classé (digest → Jarvis, tracker/radar → Veille, tickets → Support)', () => {
    expect(presentationNotif('digest')).toMatchObject({ categorie: 'jarvis', icone: null, teinte: 't-jarvis' });
    expect(presentationNotif('tracker').categorie).toBe('veille');
    expect(presentationNotif('radar').categorie).toBe('veille');
    for (const t of ['ticket_new', 'ticket_reply', 'ticket_status']) expect(presentationNotif(t).categorie).toBe('support');
    expect(TYPES_NOTIF_CONNUS.sort()).toEqual(['digest', 'radar', 'ticket_new', 'ticket_reply', 'ticket_status', 'tracker']);
  });

  it('un type inconnu reste visible sous « Tout », présenté sans catégorie', () => {
    expect(presentationNotif('nimporte').categorie).toBe('autre');
    expect(notifDansFiltre({ type: 'nimporte' }, 'tout')).toBe(true);
    expect(FILTRES_NOTIF.filter((f) => f.cle !== 'tout').some((f) => notifDansFiltre({ type: 'nimporte' }, f.cle))).toBe(false);
  });

  it('aucun filtre sans émetteur réel (Résultats, Produit de la maquette)', () => {
    expect(FILTRES_NOTIF.map((f) => f.cle)).toEqual(['tout', 'jarvis', 'veille', 'support']);
    for (const f of FILTRES_NOTIF.filter((x) => x.cle !== 'tout')) {
      expect(TYPES_NOTIF_CONNUS.some((t) => presentationNotif(t).categorie === f.cle), `filtre ${f.cle} sans type`).toBe(true);
    }
  });

  it('les non lues se comptent par filtre, les lues jamais', () => {
    const c = nonLuesParFiltre([
      { type: 'digest', read: false }, { type: 'tracker', read: false }, { type: 'radar', read: true }, { type: 'ticket_new', read: false }, { type: 'x', read: false },
    ]);
    expect(c).toEqual({ tout: 4, jarvis: 1, veille: 1, support: 1 });
  });

  it('« Aujourd’hui » suit le jour calendaire, pas les 24 dernières heures', () => {
    const now = new Date(2026, 9, 27, 0, 30);
    const g = grouperNotifs([{ createdAt: new Date(2026, 9, 27, 0, 10).toISOString() }, { createdAt: new Date(2026, 9, 26, 23, 50).toISOString() }], now);
    expect(g.aujourdhui).toHaveLength(1);
    expect(g.plusTot).toHaveLength(1);
  });

  it('l’heure relative reprend les libellés de la maquette', () => {
    const now = new Date(2026, 9, 27, 15, 0); // mardi
    const il = (d: Date) => quandNotif(d.toISOString(), now);
    expect(il(new Date(2026, 9, 27, 14, 59, 40))).toBe('à l’instant');
    expect(il(new Date(2026, 9, 27, 14, 55))).toBe('il y a 5 min');
    expect(il(new Date(2026, 9, 27, 12, 0))).toBe('il y a 3 h');
    expect(il(new Date(2026, 9, 26, 9, 0))).toBe('hier');
    expect(il(new Date(2026, 9, 26 - 4, 9, 0))).toBe('jeu.');
    expect(il(new Date(2026, 9, 12, 9, 0))).toBe('12 oct.');
    expect(libelleNonLues(0)).toBeNull();
    expect(libelleNonLues(1)).toBe('1 non lue');
    expect(libelleNonLues(3)).toBe('3 non lues');
  });
});

/* ───────────── Palette ⌘K et modules ───────────── */

const TOUT = new Set(['/studio/projets', '/veille', '/adsmap', '/adsmap/lots', '/adsmap/import', '/assets', '/jarvis', '/brands', '/connections', '/settings']);

describe('Spatial · coquille · palette ⌘K', () => {
  it('mêmes groupes que la maquette, chaque entrée vers une page qui EXISTE (V5 ou portée)', () => {
    const g = groupesPalette({ ouverts: TOUT, marque: { id: 'b1' }, projets: [{ id: 'p1', titre: 'Collection été' }] });
    expect(g.map((x) => x.titre)).toEqual(['Pages', 'Projets', 'Actions', 'Apparence']);
    // Hypothèses, Apprentissages et Boucle n'existent qu'en Spatial (#872) · présentes parce que portées.
    expect(g[0]!.entrees.map((e) => e.cle)).toEqual(['accueil', 'studios', 'veille', 'resultats', 'boucle', 'lots', 'hypotheses', 'apprentissages', 'bibliotheque', 'jarvis', 'marque', 'connexions']);
    expect(g[0]!.entrees.find((e) => e.cle === 'marque')!.href).toBe('/brands/b1');
    expect(g[1]!.entrees).toEqual([{ cle: 'projet-p1', href: '/studio/projets/p1', icone: 'brush', titre: 'Collection été' }]);
    expect(g[2]!.entrees.map((e) => e.cle)).toEqual(['iterer', 'nouveau', 'importer']);
    for (const e of g.flatMap((x) => x.entrees)) expect(destinationExiste(e.href), e.href).toBe(true);
  });

  it('les droits filtrent · un membre sans Résultats ni réglages ne voit que ses pages', () => {
    const g = groupesPalette({ ouverts: new Set(['/studio/projets', '/jarvis']), marque: { id: 'b1' }, projets: [] });
    expect(g.map((x) => x.titre)).toEqual(['Pages', 'Actions', 'Apparence']);
    expect(g[0]!.entrees.map((e) => e.cle)).toEqual(['accueil', 'studios', 'jarvis']);
  });

  it('sans accès Studios, aucun projet même fourni', () => {
    const g = groupesPalette({ ouverts: new Set(), marque: null, projets: [{ id: 'p', titre: 'x' }] });
    expect(g.map((x) => x.titre)).toEqual(['Pages', 'Apparence']);
  });

  it('« Apparence » · sombre, clair, auto pour toute session, adresse Réglages (admin) ou Mon profil', () => {
    const admin = groupesPalette({ ouverts: TOUT, marque: null, projets: [] }).find((x) => x.titre === 'Apparence')!;
    expect(admin.entrees.map((e) => [e.cle, e.titre, e.theme, e.href])).toEqual([
      ['theme-sombre', 'Thème sombre', 'sombre', '/settings#apparence'],
      ['theme-clair', 'Thème clair', 'clair', '/settings#apparence'],
      ['theme-auto', 'Thème auto (système)', 'auto', '/settings#apparence'],
    ]);
    const membre = groupesPalette({ ouverts: new Set(), marque: null, projets: [] }).find((x) => x.titre === 'Apparence')!;
    expect(membre.entrees.map((e) => e.href)).toEqual(['/profile#apparence', '/profile#apparence', '/profile#apparence']);
    for (const e of [...admin.entrees, ...membre.entrees]) expect(destinationExiste(e.href), e.href).toBe(true);
    expect(entreesTheme(true)).toEqual(admin.entrees);
    expect(typeEntreePalette('Apparence')).toBe('Thème');
  });

  it('la saisie trouve le thème par son nom, ses mots-clés, mot par mot', () => {
    const g = groupesPalette({ ouverts: TOUT, marque: null, projets: [] });
    const cles = (q: string) => filtrerPalette(g, q).flatMap((x) => x.entrees.map((e) => e.cle));
    expect(cles('theme')).toEqual(['theme-sombre', 'theme-clair', 'theme-auto']);
    expect(cles('clair')).toEqual(['theme-clair']);
    expect(cles('mode sombre')).toEqual(['theme-sombre']);
    expect(cles('dark')).toEqual(['theme-sombre']);
    expect(cles('auto')).toEqual(['theme-auto']);
    expect(cles('apparence')).toEqual(['theme-sombre', 'theme-clair', 'theme-auto']);
    expect(cles('sombre clair')).toEqual([]);
  });

  it('le filtre ignore casse et accents, et retire les groupes vides', () => {
    const g = groupesPalette({ ouverts: TOUT, marque: { id: 'b1' }, projets: [{ id: 'p', titre: 'Rentrée' }] });
    expect(filtrerPalette(g, 'BIBLIO').flatMap((x) => x.entrees.map((e) => e.cle))).toEqual(['bibliotheque']);
    expect(filtrerPalette(g, 'rentree').map((x) => x.titre)).toEqual(['Projets']);
    expect(filtrerPalette(g, 'zzzz')).toEqual([]);
    expect(filtrerPalette(g, '  ')).toEqual(g);
    expect(typeEntreePalette('Actions')).toBe('Action');
    expect(typeEntreePalette('Pages')).toBe('');
  });

  it('les flèches font boucler la sélection', () => {
    expect(selectionVoisine(0, 3, 1)).toBe(1);
    expect(selectionVoisine(2, 3, 1)).toBe(0);
    expect(selectionVoisine(0, 3, -1)).toBe(2);
    expect(selectionVoisine(-1, 3, 1)).toBe(0);
    expect(selectionVoisine(0, 0, 1)).toBe(-1);
  });

  it('« Tous les modules » reprend la liste de la maquette, selon l’accès', () => {
    expect(modulesMobiles({ ouverts: TOUT, marque: { id: 'b1' } }).map((e) => e.titre)).toEqual(['Veille & formats', 'Bibliothèque', 'Marque', 'Réglages']);
    expect(modulesMobiles({ ouverts: new Set(['/assets']), marque: { id: 'b1' } }).map((e) => e.cle)).toEqual(['bibliotheque']);
  });

  it('« Tous les modules » porte chaque entrée que la barre du téléphone retire · et le compteur que le rail lui pose', () => {
    const marque = { id: 'b1', nom: 'Neva' };
    const compteur = { classe: 'rbadge' as const, valeur: '4', libelle: '4 étapes à compléter' };
    const rail = [...entreesRail({ ouverts: TOUT, marque }), ...entreesRailEspace({ ouverts: TOUT, marque })]
      .map((e) => (e.cle === 'marque' ? { ...e, pastille: compteur } : e));
    const aImporter = pastilleAImporter({ n: 2, lots: [{ id: 'l1', numero: 3 }, { id: 'l2', numero: 4 }] })!;
    const feuille = modulesMobiles({ ouverts: TOUT, marque, rail, aImporter });
    // Chaque entrée `plusSeulement` À DESTINATION (MCP est « bientôt », sans lien) a son module · rien ne disparaît au téléphone.
    const retirees = rail.filter((e) => e.plusSeulement && e.href);
    expect(retirees.map((e) => e.cle)).toEqual(['veille', 'bibliotheque', 'marque', 'reglages']);
    expect(feuille.map((m) => m.titre), 'une entrée retirée de la barre du téléphone n’est plus nulle part').toEqual(['À importer', 'Veille & formats', 'Bibliothèque', 'Marque', 'Réglages']);
    // Ce que le rail SIGNALE suit l'entrée.
    expect(feuille.find((m) => m.cle === 'marque')?.pastille, 'le compteur de Marque disparaît au téléphone').toEqual({ valeur: '4', libelle: '4 étapes à compléter' });
    expect(feuille[0], 'les lots à importer disparaissent au téléphone').toEqual({ cle: 'importer', href: aImporter.href, icone: 'down', titre: 'À importer', pastille: { valeur: '2', libelle: '2 lots attendent leurs mesures' } });
    expect(feuille.filter((m) => m.pastille).map((m) => m.cle), 'un compteur posé sur une entrée sans signal').toEqual(['importer', 'marque']);
    // Sans signal · la liste de la maquette, telle quelle.
    expect(modulesMobiles({ ouverts: TOUT, marque, rail: entreesRail({ ouverts: TOUT, marque }), aImporter: null }).every((m) => !m.pastille)).toBe(true);
  });
});

/* ───────────── Tiroir Jarvis ───────────── */

describe('Spatial · coquille · tiroir Jarvis', () => {
  it('ne prétend pas analyser la page · il nomme la marque', () => {
    expect(sousTitreTiroirJarvis('Neva')).toBe('Conversation · Neva');
    expect(sousTitreTiroirJarvis(null)).toMatch(/aucune marque/);
  });

  it('les suggestions viennent du fil réel · trois au plus, sans doublon ni vide', () => {
    expect(suggestionsTiroirJarvis(['a', ' a ', '', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c']);
    expect(suggestionsTiroirJarvis(undefined)).toEqual([]);
  });

  it('une suggestion REMPLIT le champ, elle n’envoie rien', () => {
    expect(brouillonAvecSuggestion('', 'Propose trois angles')).toBe('Propose trois angles');
    expect(brouillonAvecSuggestion('Bonjour', 'Propose')).toBe('Bonjour\nPropose');
    expect(brouillonAvecSuggestion('x'.repeat(4000), 'y')).toHaveLength(4000);
  });

  it('le texte d’un tour retire les marqueurs et le tiret cadratin', () => {
    expect(texteTourJarvis('Bonjour — voici')).not.toContain('—');
  });
});

/* ───────────── Parcours d'accueil ───────────── */

describe('Spatial · coquille · parcours d’accueil', () => {
  it('les étapes sans action réelle sont omises, les conditionnelles suivent la donnée', () => {
    expect(etapesParcours({ creerMarque: true, outils: true, offre: true })).toEqual(['bienvenue', 'profil', 'objectifs', 'marque', 'outils', 'offre']);
    expect(etapesParcours({ creerMarque: false, outils: false, offre: false })).toEqual(['bienvenue', 'profil', 'objectifs']);
  });

  it('progression et libellé d’étape', () => {
    expect(progressionParcours(4, 1)).toEqual(['done', 'on', '', '']);
    expect(libelleEtapeParcours(['bienvenue', 'profil'], 1)).toBe('Étape 2 sur 2 · Ton profil');
    expect(boutonPrincipalParcours(0, 4)).toMatchObject({ libelle: 'Commencer', fin: false });
    expect(boutonPrincipalParcours(3, 4)).toMatchObject({ libelle: 'Aller à l’accueil', fin: true });
    expect(boutonPrincipalParcours(1, 4).libelle).toBe('Continuer');
  });

  it('les réponses enregistrées se relisent sans planter, adLevel compris (repris, jamais effacé)', () => {
    expect(reponsesParcours(null)).toEqual({ profile: '', goals: [], brandName: '', siteUrl: '', adLevel: '', teamSize: '' });
    expect(reponsesParcours({ profile: 'agency', goals: ['ads', 3, 'clone'], adLevel: 'teste' })).toMatchObject({ profile: 'agency', goals: ['ads', 'clone'], adLevel: 'teste' });
  });

  it('catalogues · mêmes clés que le parcours V5', () => {
    expect(PROFILS_PARCOURS.map((p) => p.cle)).toEqual(['brand', 'agency', 'freelancer', 'ai_artist', 'other']);
    expect(OBJECTIFS_PARCOURS.map((p) => p.cle)).toEqual(['ads', 'clone', 'analyze', 'scale', 'multi', 'video']);
    expect(basculerObjectif(['ads'], 'ads')).toEqual([]);
    expect(basculerObjectif(['ads'], 'clone')).toEqual(['ads', 'clone']);
    expect(marqueSaisieValide('  ')).toBe(false);
    expect(marqueSaisieValide('Neva')).toBe(true);
  });

  it('le texte d’accueil ne cite que les étapes présentes', () => {
    expect(texteBienvenueParcours(['bienvenue', 'profil', 'objectifs'], null)).toContain('pour ta marque : ton profil et tes objectifs.');
    expect(texteBienvenueParcours(['bienvenue', 'profil', 'objectifs', 'marque', 'outils'], 'Neva')).toContain('pour Neva : ton profil, tes objectifs, ta marque et tes outils.');
  });

  it('une formule · ses crédits réels puis ce qu’elle débloque, quatre lignes au plus', () => {
    expect(lignesOffreParcours(2000, ['Studios', 'Veille', 'Jarvis', 'Bibliothèque'])).toEqual([`${(2000).toLocaleString('fr-FR')} crédits / mois`, 'Débloque Studios', 'Débloque Veille', 'Débloque Jarvis']);
    expect(lignesOffreParcours(24000, [])).toEqual([`${(24000).toLocaleString('fr-FR')} crédits / mois`]);
  });
});

describe('Spatial · « Changer de marque » de « Tous les modules » · une initiale, ou l’absence dite en mots', () => {
  it('une marque · son initiale (majuscule, premier caractère entier) et son nom', () => {
    expect(entreeChangerMarque('neva')).toEqual({ initiale: 'N', detail: 'neva' });
    expect(entreeChangerMarque('  Maison Solène ')).toEqual({ initiale: 'M', detail: 'Maison Solène' });
    expect(entreeChangerMarque('🌿 Herbier').initiale, 'un caractère hors plan de base est coupé en deux').toBe('🌿');
  });
  it('sans marque, ou un nom vide · rien à dessiner (ni « ? » ni disque vide), « Aucune marque active »', () => {
    for (const nom of [null, undefined, '', '   ', '\u200B', ' \u200B\uFEFF ']) expect(entreeChangerMarque(nom), String(nom)).toEqual({ initiale: null, detail: 'Aucune marque active' });
    // Relecture · l'initiale est un GRAPHÈME, normalisé, et une seule lettre.
    expect(entreeChangerMarque('🇫🇷 Maison').initiale, 'un drapeau coupé en indicateur régional seul').toBe('🇫🇷');
    expect(entreeChangerMarque('👩\u200D🎨 Atelier').initiale, 'un emoji composé coupé').toBe('👩\u200D🎨');
    expect(entreeChangerMarque('e\u0301cole').initiale, 'un accent décomposé perdu').toBe('É');
    expect(entreeChangerMarque('ßeta').initiale, '« ß » devenu deux lettres dans le disque').toBe('ß');
    expect(entreeChangerMarque('\u200BNeva').initiale, 'un invisible en tête dessiné comme initiale').toBe('N');
  });
});
