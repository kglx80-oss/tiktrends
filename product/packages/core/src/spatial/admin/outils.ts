import type { DeploymentState } from '../../deployment';

/**
 * Les règles des outils de la plateforme hors maquette (vague 3 · Console,
 * Interrupteurs, tables du Tour de contrôle au téléphone). Pures, testées.
 */

/** La pastille du diagnostic de déploiement · un MOT et une classe de la maquette, jamais la couleur seule. */
export function etatDeploiementAdmin(etat: DeploymentState): { libelle: string; classe: '' | 'g' | 'w' | 'r' } {
  // Schéma à jour ET commit identifié · le meilleur état que le produit peut
  // CONSTATER seul · il ne prouve pas que ce commit est le dernier (origin/main).
  if (etat.ok) return { libelle: 'Schéma à jour · commit identifié', classe: 'g' };
  if (etat.applied === null) return { libelle: 'État illisible', classe: '' };
  if (etat.behind && etat.behind > 0) return { libelle: 'Migrations en attente', classe: 'r' };
  if (etat.ahead) return { libelle: 'Base en avance', classe: 'w' };
  // Schéma à jour mais commit inconnu · schéma à jour ≠ code à jour (F09).
  if (!etat.codeIdentifie && etat.behind === 0 && !etat.ahead) return { libelle: 'Schéma à jour · code non identifié', classe: 'w' };
  return { libelle: 'À vérifier', classe: '' };
}

/** L'état d'essai d'un compte de test (console) · `daysLeft` de `trialStatus`. */
export function etatEssaiAdmin(t: { expired: boolean; daysLeft: number | null }): { texte: string; classe: '' | 'g' | 'w' | 'r' } {
  if (t.daysLeft == null) return { texte: 'Aucun', classe: '' };
  if (t.expired) return { texte: 'Expiré', classe: 'r' };
  return { texte: `${t.daysLeft} j restant${t.daysLeft > 1 ? 's' : ''}`, classe: t.daysLeft <= 3 ? 'w' : 'g' };
}

/**
 * Les tables larges du Tour de contrôle au téléphone · sous 600 px, sept ou
 * huit colonnes `fr` se partageaient ~294 px et le texte s'empilait lettre par
 * lettre (déjà le cas dans la maquette). La table défile alors horizontalement :
 * sa colonne unique a une largeur MINIMALE, les lignes gardent leurs colonnes.
 *
 * Mesuré le 27/10 (Chromium, 390 × 844, coquille de la maquette, données de
 * parité) · plus petite cellule de texte selon la largeur minimale :
 *
 * | table               | sans | 480 | 560 | 640 | 680 | 720 |
 * | ------------------- | ---- | --- | --- | --- | --- | --- |
 * | Paiements en défaut |   7  |  35 |  47 |  59 |  64 |  70 |
 * | Comptes             |  24  |  46 |  55 |  64 |  69 |  74 |
 * | Forfaits publiés    |  20  |  46 |  57 |  68 |  74 |  79 |
 *
 * Retenu · la plus petite cellule ≥ 64 px (« Business », « 49,00 € », une date
 * courte tiennent sur une ligne), plus une colonne de marge pour les vraies
 * données, plus longues que celles de la parité.
 */
export const LARGEUR_MIN_TABLE_TELEPHONE = {
  defauts: 720, comptes: 680, forfaits: 640,
  // « Équipe interne » (Rôles & droits) · mesuré le 04/12 (banc, main
  // 6cb383ab, Chromium, compte fondateur, trois membres semés · courriels de 17
  // à 23 signes, pastilles « Admin+ » et « Admissible · fondateur ») · cellules
  // rognées (`.atr > span`, `scrollWidth > clientWidth`), pastilles qui
  // sortent de leur cellule et lignes de la plus haute cellule de texte. La
  // table ne défile qu'AU TÉLÉPHONE · au bureau elle vit dans une demi-tuile
  // (`.agrid2`, 468 px à 1440), où 700 px la feraient défiler.
  //
  // | largeur min.     | rognées | pastilles sorties | lignes max | ligne la plus haute |
  // | ---------------- | ------- | ----------------- | ---------- | ------------------- |
  // | sans (294 · 264) | 6 · 9   |         3         |     8      |       171 px        |
  // | 480              | 2       |         0         |     4      |        96 px        |
  // | 560 à 640        | 0       |         0         |     4      |        93 px        |
  // | 700 et plus      | 0       |         0         |     3      |        76 px        |
  //
  // Retenu · 700 · le seuil (560) plus un cran, et une ligne de moins par
  // membre (les courriels réels sont plus longs que ceux du semis).
  equipe: 700,
  // Les tables suivantes · mesurées le 28/10 (banc, Chromium, 390 × 844, données
  // semées) · plus petite largeur où AUCUNE cellule n'est rognée (`.atr>span`,
  // `scrollWidth > clientWidth`) et aucun montant ne passe sur deux lignes :
  //
  // | table                                   | colonnes | seuil mesuré | retenu |
  // | --------------------------------------- | -------- | ------------ | ------ |
  // | Crédits · économie & marges             |    7     |     660      |  760   |
  // | Crédits · marge nette                   |    7     |     440      |  640   |
  // | Crédits · rentabilité & optimisation    |    6     |     440      |  640   |
  // | Crédits · corrections de barème         |    4     |     520      |  640   |
  // | Revenus · rentabilité par abonnement    |    8     |  600 à 800   |  800   |
  // | Inscriptions · profil déclaré (9 col.)  |    9     |     860      |  860   |
  //
  // Sans largeur minimale, ces tables se partageaient ~294 px · 51 textes rognés
  // sur Crédits (« 0,… € », « Anthr… »), 17 sur Revenus. Le plancher de 640 de
  // la vague 3 est gardé pour toutes (marge sur les vraies données). Revenus ·
  // 600 sans rien de rogné, 800 pour qu'aucune marge (barre + « 63,1 % ») ne
  // passe sur deux lignes selon la passe. Le profil déclaré était à
  // 900 avec des colonnes trop étroites pour la pastille « Onboardé » (rognée
  // même à 980) · ses colonnes sont rééquilibrées et 860 tient aussi dans la
  // zone utile d'un écran de 1280 (866 px) · plus de défilement de 34 px.
  declarations: 860,
  operationsCredits: 760, netsCredits: 640, risquesCredits: 640, correctionsCredits: 640,
  rentabiliteRevenus: 800,
  // Suivi opérationnel · mesuré le 11/11 (Chromium sans tête, 390 × 844,
  // coquille `.app > .win`, feuilles `tokens.css` + `spatial.css`, huit tâches
  // et sept événements réalistes · noms accentués, erreur de 200 signes,
  // pastilles « Annulation demandée · bloquée ») · cellules rognées
  // (`scrollWidth > clientWidth`) et lignes de la plus haute cellule COURTE
  // (tâche, état, âge, coût · quand, acteur, action, code, cible, espace) :
  //
  // | largeur min. | Tâches · rognées | lignes max | Registre · rognées | lignes max |
  // | ------------ | ---------------- | ---------- | ------------------ | ---------- |
  // | sans         | 3 (état, âge)    |     21     |         0          |     13     |
  // | 700          | 0                |      6     |         0          |      5     |
  // | 800          | 0                |      5     |         0          |      4     |
  // | 860          | 0                |      4     |         0          |      4     |
  // | 900 et plus  | 0                |      3     |         0          |      3     |
  //
  // Retenu · 860 pour les deux · plus rien de rogné, quatre lignes au plus, et
  // la table tient dans la zone utile d'un écran de 1280 (866 px, comme le
  // profil déclaré) · 900 gagnait une ligne mais défilait de 34 px au bureau.
  // Les pastilles d'état y passent à la ligne (`white-space: normal`) · sans
  // cela, « Interrompue · coût incertain » était rognée à toute largeur.
  taches: 860, registre: 860,
  // Durées mesurées · mesuré le 12/11 (même banc · Chromium sans tête, 390 ×
  // 844, `tokens.css` + `spatial.css` + `spatial-routes.css`, trois modèles
  // réalistes dont « fal-ai/kling-video/v2.1/standard/image-to-video », sources
  // longues « mesuré · toutes les tâches image, … ») · cellules rognées et
  // lignes de la plus haute cellule COURTE (type, effectif, médiane, p95, seuil
  // · type, phase, effectif, médiane, p95), trois passes identiques :
  //
  // | largeur min. | Durées · rognées | courtes | max | Phases · rognées | courtes | max |
  // | ------------ | ---------------- | ------- | --- | ---------------- | ------- | --- |
  // | sans         | 0                |    3    |  9  | 0                |    2    |  4  |
  // | 640          | 0                |    2    |  4  | 0                |    2    |  2  |
  // | 700          | 0                |    1    |  3  | 0                |    1    |  2  |
  // | 760 et plus  | 0                |    1    |  3  | 0                |    1    |  2  |
  //
  // Retenu · 760 pour les deux · 700 suffit tout juste, un cran de marge pour
  // un nom de modèle plus long (la source garde trois lignes au plus).
  durees: 760, phases: 760,
  // Coûts IA, console · mesuré le 02/12 (banc, Chromium,
  // iPhone 13 · 390 × 664, coquille réelle, données semées) · cellules rognées
  // (`.atr > span`, `scrollWidth > clientWidth`) selon la largeur minimale. Les
  // montants des « Derniers appels » s'y lisaient « 0,… $ » :
  //
  // | table                                   | col. | sans | 340 | 480 | 560 | 640 | 700 | retenu |
  // | --------------------------------------- | ---- | ---- | --- | --- | --- | --- | --- | ------ |
  // | Coûts · marge par opération             |  5   |  17  |  ·  |  0  |  0  |  0  |  0  |  640   |
  // | Coûts · où part l'argent                |  4   |   1  |  ·  |  0  |  0  |  0  |  0  |  640   |
  // | Coûts · derniers appels                 |  6   |   9  |  ·  |  2  |  1  |  0  |  0  |  760   |
  // | Console · tous les espaces              |  6   |  12  |  ·  |  5  |  4  |  0  |  0  |  700   |
  // | Console · comptes de test & beta        |  6   |   9  |  ·  |  1  |  1  |  0  |  0  |  700   |
  //
  // Retenu · le seuil plus un cran, jamais sous le plancher de 640 de la vague
  // 3 (« Derniers appels » prend 760 comme les durées). La largeur seule ne
  // suffit pas à un vrai nom long de modèle · `fal-ai/kling-video/v2.1/standard/
  // image-to-video` demande 168 px de texte pour 146 px de colonne à 760 · la
  // cellule Modèle passe donc à la ligne (`Couts.tsx`), au lieu de se rogner.
  //
  // Au bureau · ces tables tiennent dans la zone pleine largeur à partir de
  // 1174 px de fenêtre menu déplié, 986 px menu replié (relecture du 03/12,
  // pour « Derniers appels », la plus large). Sous ces largeurs, la table
  // défile dans sa tuile · plus de cellule rognée, mais un défilement de côté.
  operationsCouts: 640, postesCouts: 640, appelsCouts: 760, espacesConsole: 700, essaisConsole: 700,
} as const;

/** Le style en ligne d'une table défilante (`.atable`) · ses lignes gardent leurs propres colonnes. */
export function styleTableDefilante(largeurMin: number): { overflowX: 'auto'; gridTemplateColumns: string } {
  return { overflowX: 'auto', gridTemplateColumns: `minmax(${Math.max(0, Math.round(largeurMin))}px, 1fr)` };
}

/**
 * Le diagnostic du déploiement de la console · ce que le serveur exécute
 * VRAIMENT (commit du build, version de maquette, migrations, date du build).
 * Une valeur absente se dit (« inconnu », `·`) · elle n'est jamais un zéro.
 */
export function diagnosticDeploiementAdmin(etat: DeploymentState, builtAt: string | null, absente = '·'): {
  etat: { libelle: string; c: '' | 'g' | 'w' | 'r' }; resume: string; cases: Array<{ k: string; v: string }>;
} {
  const e = etatDeploiementAdmin(etat);
  const quand = builtAt ? new Date(builtAt) : null;
  return {
    etat: { libelle: e.libelle, c: e.classe }, resume: etat.summary,
    cases: [
      { k: 'Commit du build', v: etat.build || 'inconnu' },
      { k: 'Maquette', v: `v${etat.renderVersion}` },
      { k: 'Migrations', v: `${etat.applied ?? absente} / ${etat.inBuild}` },
      { k: 'Build', v: quand && !Number.isNaN(quand.getTime()) ? quand.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : absente },
    ],
  };
}
