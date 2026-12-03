# TikTrends · note de reprise

Ce fichier existe pour qu'une session neuve reparte vite, sans redemander ce qui
a déjà été tranché.

**Il ne décrit jamais un ÉTAT.** Pas de « telle migration est en attente », pas
de « le déploiement date de mardi ». Une note d'état se périme en silence, et
une session s'appuie dessus des heures durant en toute confiance · c'est arrivé,
et la correction a coûté cinq messages. Ici, on dit **où regarder** et **comment
vérifier**.

---

## Les règles qui ne se discutent pas

**La dépense.** Jamais un dollar sans le dire explicitement, et toujours une
barrière. Plafond dur à 10 $ sur 30 jours glissants tant que le produit n'est
pas lancé (`AI_SPEND_CAP_USD`). Toute dépense passe par `sousPlafond`
(`apps/web/lib/spend-guard.ts`) côté web et par la réservation du worker côté
`apps/workers` · un test échoue si un chemin la contourne. Annoncer le prix
AVANT le clic, jamais après.

**Le sujet courant.** Consigne du propriétaire : « on ne passe à rien d'autre
tant que ce n'est pas viable ». Mandats explicites de Kevin, du plus récent au
plus ancien :

- **02/12** · trois chantiers menés de front, en lots bornés :
  1. rendre l'application exploitable au téléphone et propre à l'ordinateur ·
     parcours complet, correctifs CSS et glitchs, un écran par PR ;
  2. la Tour de contrôle (`/admin`) simple à utiliser, à comprendre et à
     gérer · trésorerie juste au centime et traçable, tracking sans trou ;
  3. les styles et skills de l'agence appelés de façon fiable dans les
     Studios (voir « Les styles » plus bas).
- **14/10** · la refonte UX V5 · porter fidèlement la présentation du
  prototype V5 dans les VRAIS composants, chaque contrôle connecté aux services,
  données et droits existants. Aucune fausse donnée ni succès simulé, pas de
  remplacement du catalogue normatif par les exemples de la maquette. Le
  raccordement vit dans `docs/ux-v5/` (racine du dépôt) : `MATRICE.md` et les
  quatre inventaires · les lire avant toute action sur une vue V5.

Restent interdits sans nouveau mandat : changement d'offre, de prix, de droits
acquis ou de protections CI, suppression de fonction ou de données, nouveau
connecteur publicitaire, fixture en production, dépense hors plafond, migration
non additive.

**Une modification = une PR**, créée ET mergée (squash), sur sa propre branche
partie de `main` · pas d'empilement, pas de PR fourre-tout. Avant fusion : une
relecture indépendante, la CI verte sur une branche à jour de `main`, puis
vérifier que l'arbre de `main` est égal à celui de la PR.

**La méthode de dev est aussi un skill.** `/impeccable`
(`.claude/skills/impeccable/`) recharge cette discipline dans le terminal · même
contenu que les doctrines ci-dessous, invocable à la demande ou déclenché dès
qu'on s'apprête à écrire, corriger ou réorganiser du code sérieux.

**Après chaque livraison**, proposer les 3 prochaines grosses améliorations.

**Jamais de secret dans le fil.** Le propriétaire édite `.env.deploy` lui-même
sur le VPS. Aucun accès SSH depuis la session.

## L'interface

Français. Pas de tiret cadratin · utiliser « · ». Styles en ligne uniquement.
Produit en marque blanche : « Trendtrack » n'apparaît jamais à l'écran.
« ADSMAP » s'écrit **Adsmap** dans l'interface ; le code et les tables gardent
leur orthographe.

**La feuille Spatial est figée à l'octet** (`apps/web/spatial/spatial.css`,
gardée par `apps/web/test/spatial-fondation.test.tsx` ; les écarts déclarés
vivent dans `apps/web/test/spatial/parite.ts`). Un correctif d'apparence passe
par un style en ligne posé par la coquille (au téléphone, via `useTelephone`),
ou par un correctif déclaré dans les gardes de parité · jamais par une édition
de la feuille. La décision (combien de colonnes, quelle hauteur, quand
replier) vit dans `packages/core/src/spatial/`.

Cible tactile : 44 px réels au téléphone, zoom de section compris
(`packages/core/src/spatial/coquille/cibles-tactiles.ts`,
`cibles-sous-zoom.ts`).

## Le cap produit, dans ses mots

> « Notre outil doit surtout permettre de créer des créatives winneuses
> (statique et vidéo) et que, de par l'analyse, nous puissions faire et gérer
> les hypothèses, les itérations, afin d'affiner les résultats et trouver plus
> rapidement de nouvelles créatives winneuses. »

---

## Les doctrines, et ce qu'elles ont coûté à apprendre

**Remplacer « penser à faire X » par un test qui échoue quand X n'est pas fait.**
Une consigne s'applique cinq fois sur six, et la sixième est celle qui casse.

**Un garde non éprouvé ne garde rien.** Chaque garde écrit doit être validé en
le faisant TOMBER · on casse volontairement ce qu'il défend, on vérifie qu'il
échoue avec la bonne phrase, on restaure. Plusieurs gardes de ce dépôt sont
passés au vert sur leur première mutation : ils regardaient la mauvaise chose.

**Vérifier un RÉSULTAT, jamais la présence d'un appel.** Trois défauts d'affilée
sont passés sous des gardes verts parce qu'ils vérifiaient qu'une fonction était
appelée quelque part, pas qu'on voyait quoi que ce soit à l'écran. Quand c'est
possible, rendre le composant et lire le HTML ou les styles calculés · modèles
dans `apps/web/test/*-rendu.test.tsx` (par exemple
`jarvis-lecture-rendu.test.tsx`, `marque-valeurs-longues-rendu.test.tsx`).

**Regarder l'image.** Ouvrir un rendu répond à des questions que la mesure ne
pose pas.

**Mesurer les seuils, ne jamais les poser d'instinct.** Les valeurs écrites de
tête dans ce dépôt se sont révélées fausses de moitié à trois reprises.
Mesurer, écrire le tableau mesuré dans le module, choisir avec de la marge.

**Comparer à la référence, jamais à zéro.** Un taux d'erreur ne veut rien dire
seul. Minimum d'effectif avant qu'un groupe ait le droit de parler, et
intervalle qui doit exclure le taux général. Le silence est une conclusion
valable, et c'est la plus fréquente.

**Les règles vivent dans `packages/core`** · pur, sans base ni réseau ni modèle,
donc testable. Jamais dans un fichier `'use server'` ni dans du JSX.

**Une fonction sans appelant ne fait rien.** Avant de s'appuyer sur un
mécanisme décrit (ici ou dans un commentaire), vérifier qu'il est branché :
`git grep -n <fonction> origin/main`. Deux mécanismes présentés comme actifs
ne l'étaient plus.

---

## Où regarder

Monorepo pnpm + Turborepo dans `product/` (chemins ci-dessous relatifs à
`product/`, sauf `docs/` à la racine). Paquets `core`, `db`, `ai`,
`integrations`, `ui` ; applications `web` (Next.js, App Router) et `workers`.

Portes à passer avant toute PR, depuis `product/` :

```
pnpm -w run typecheck && pnpm -w run lint && pnpm -w run test && pnpm -w run build
```

L'interface vit dans `apps/web/spatial/` (coquille dans `coquille/`, écrans
dans `vues/<section>/`), servie par les routes `apps/web/app/(spatial)/sp/`.

Le cœur des Studios (photo et vidéo) :

| Quoi | Où |
| --- | --- |
| Assistant de projet (étapes Stratégie, Direction, Format et devis, Confirmation) | `apps/web/spatial/vues/studios/assistant/` |
| Liste, création, itération | `apps/web/spatial/vues/studios/` |
| Fiche projet, canvas, éditeur | `apps/web/spatial/vues/projet/` |
| Actions serveur | `apps/web/app/actions/studios/` |
| Parcours image, devis | `apps/web/lib/studios/image/parcours.ts` |
| Compilation du brief vers la consigne | `apps/web/lib/studios/produit/compilation.ts` |
| Prompt final envoyé à fal | `packages/core/src/studios/fournisseurs/fal-image.ts` |
| Pub entière (typographie par le modèle), relecture | `packages/core/src/studios/image/pub-entiere.ts`, `apps/web/lib/studios/image/relecture-pub-entiere.ts` |
| Exécution des jobs, audit fournisseur | `apps/workers/src/studios/` (`fournisseurs.ts`, `boucle.ts`) |
| Registre de prompts versionné (templates, recettes de style, releases) | `packages/core/src/prompts/`, `apps/web/lib/studios/prompts/` |
| Contexte injecté (DA de marque, connaissances) | `apps/web/lib/studios/prompts/contexte.ts`, `packages/core/src/studios/sources/da-marque.ts` |
| Modes de fabrication | `packages/core/src/production-mode.ts` |
| Directions artistiques · clés et libellés (baril) | `packages/core/src/ad-directions-publiques.ts` |
| Directions artistiques · texte (serveur seulement) | `packages/core/src/ad-directions.ts`, lu via `apps/web/lib/studios/directions.ts` |
| Catalogue des styles (serveur seulement) | `packages/core/src/studios/styles/`, lu via `apps/web/lib/studios/styles.ts` |
| Choix du moteur selon le mode | `packages/core/src/economics.ts` (`moteurRecommande`) |
| Contrôle de copie | `packages/core/src/copie-conforme.ts` |
| Cumul des relectures | `packages/core/src/adsmap/bilan-copie.ts` |
| Barrière de dépense | `apps/web/lib/spend-guard.ts` |

L'ancien studio « Pubs IA » (`AssistantPub`, `AdsStudio`, `actions/ads.ts`)
est retiré · `apps/web/app/studio/ads/page.tsx` ne fait que rediriger. Ne pas
le rouvrir. `apps/web/lib/ad-render.tsx` sert encore (`app/api/ad/[id]`, donc les
créations historiques affichées dans les Studios) et porte un `RENDER_VERSION` qui entre dans la clé de
cache S3. Un test refuse toute modification du fichier sans décider si
l'apparence change · il dit quoi faire, le suivre.

La Tour de contrôle (`/admin`) : écrans dans `apps/web/spatial/vues/admin/`,
sous-navigation dans `sous-nav.ts`, règles dans `packages/core/src/spatial/admin/`.

Le raccordement V5 et les thèmes :

| Quoi | Où |
| --- | --- |
| Matrice V5 → routes → services, et les 4 inventaires | `docs/ux-v5/` (racine du dépôt) |
| Jetons de couleur, 4 palettes (sombre, clair, ADMIN+ sombre/clair) | `packages/ui/tokens.css` |
| Contrastes mesurés, paires gardées, `teinte()` | `packages/core/src/themes.ts` |
| Préférence de thème lue au rendu serveur (cookie `tt_theme`, sans flash) | layout racine de `apps/web` |
| Cliquet des couleurs littérales (refuse toute hausse) | `apps/web/test/a4a-litteraux-cliquet.test.ts` |
| Garde du tiret cadratin à l'écran | `packages/core/src/ponctuation-ecran.ts` |

Hors Spatial, toute couleur d'interface passe par un jeton de `tokens.css` · le
cliquet fait échouer un test dès qu'un littéral `#hex`/`rgb()` reparaît dans
`app/`, `components/` ou `lib/`. Il ne parcourt PAS `apps/web/spatial/`, qui
porte ses propres couleurs. La bascule de thème
vit dans la pop-up profil, pas dans l'en-tête.

## Les styles · décisions du propriétaire (02/12)

- Les styles sont un **catalogue de l'agence**, global, parfaitement maîtrisé ·
  identifiant, version, empreinte. Jarvis les **propose** selon les angles ou
  selon les tests à mener.
- Sans choix explicite, le système fait un **choix automatique**, le plus
  pertinent au moment où il faut choisir.
- En conflit, **la charte de la marque gagne** sur le style.
- Le **texte** d'un style reste secret · jamais montré au client.
- Un style choisi doit se retrouver tel quel dans le prompt envoyé au modèle
  et être consigné sur la créa · on le prouve par un test sur le corps de la
  requête, jamais en comptant sur un LLM pour le recopier.
- Le style est **figé au niveau du projet** · le même bloc sur chaque plan,
  image comme image clé vidéo. Changer de style en cours de route est une
  nouvelle itération, pas une retouche.
- Le texte des styles et des directions ne quitte jamais le serveur : ni le
  baril `@tiktrends/core`, ni un composant client n'y accèdent. Les gardes
  `packages/core/test/styles-hors-baril-graphe.test.ts` (graphe d'import réel,
  `import()` compris, copies de texte) et `apps/web/test/styles-hors-baril.test.ts`
  le font tomber · toute nouvelle source de texte secret s'y déclare.
- Le plan en lots (avec ce qui exige une migration) se reconstruit à partir de
  `packages/core/src/studios/styles/` et du registre de prompts.

## La trésorerie · décisions du propriétaire (03/12)

- Le **MRR se compte hors taxes**, sur une base commune aux deux offres
  (l'offre actuelle est vendue HT, l'offre V2 TTC) · la TVA s'affiche à part,
  jamais mêlée au revenu.
- Les **frais de paiement** se calculent sur le montant réellement prélevé
  (le TTC pour une offre TTC), comme le fait Stripe.
- Au plus réel, toujours : un chiffre de trésorerie dit sa base (HT, TTC,
  hors frais, au markup) dans son libellé, et une garde rend la vraie page et
  recalcule le chiffre attendu à la main.
- Une décision écrite ici n'est pas une preuve qu'elle est appliquée · vérifier
  le code avant de s'y appuyer.
- Règles dans `packages/core/src/spatial/admin/` (`plateforme.ts`,
  `finances.ts`) ; modèle économique dans `packages/core/src/economics.ts` et
  `packages/core/src/offre/`.

## Comment vérifier l'état réel

Ne jamais l'affirmer de mémoire. Le serveur est un VPS OVH (adresse connue du
propriétaire), dépôt dans `/home/debian/tiktrends`. Un timer systemd
(`tiktrends-deploy.timer`) tire et redéploie chaque minute. Le propriétaire a
l'accès SSH, pas la session.

- Migrations appliquées : les compter en base et les comparer à
  `packages/db/drizzle/meta/_journal.json`.
- Version en ligne : comparer le commit du VPS à `origin/main`.
- Dépense : l'écran Jarvis l'affiche au propriétaire.

## Ce que la session ne peut pas faire

Le proxy sortant bloque `app.tiktrends.co`, CloudFront et fal. Impossible de
lancer une génération, d'ouvrir une image produite, ou de consulter
l'application en ligne. Toute question qui exige de VOIR un rendu doit être
posée au propriétaire · ne jamais conclure à sa place.

GitHub : l'API GraphQL est refusée, donc `gh pr` et `gh issue` échouent ·
passer par `gh api` REST (`repos/kglx80-oss/tiktrends/pulls`, `…/check-runs`,
`…/merge`).

Disque du conteneur : une allocation fixe. Le cache Turbo partagé
(`.turbo/cache` à la racine) n'est jamais élagué par Turbo · une passe complète
qui ne doit ni lire ni écrire le cache tourne avec `--cache=local:` (Turbo 2.10
refuse `--force` combiné à `--cache`). Le dossier `.next` d'un build peut vivre
dans `/dev/shm`. Plusieurs agents en parallèle saturent la mémoire : un lint
tué (137) ou un test hors sujet qui dépasse son délai se relance seul avant de
conclure à un défaut.

## La question tranchée · le mode « générée entièrement » EST viable

Le mode (le modèle d'images produit la publicité complète, typographie
comprise) **a traversé fal**. Le propriétaire a lancé le lot de contrôle sur un
vrai produit : les trois choses que lui seul peut voir passent · l'étiquette
tient, le français est juste, le texte est là et lisible.

**Le moteur dépend du MODE, mesuré côte à côte.** GPT Image 2 gagne nettement en
entière (c'est lui qui écrit la typographie, et « texte net » est sa force).
Nano Banana reste le meilleur en composée, où c'est nous qui écrivons le texte
et où sa fidélité produit prime. Le défaut recommandé est conscient du mode
(`moteurRecommande`, `packages/core/src/economics.ts`).

Chaque publicité entière est relue à sa génération (mots, packaging,
lisibilité) et les pubs cassées sont reprises une fois. Le cumul par marque
peut affiner le moteur par défaut (`moteurParDefaut`) et le bilan par direction
(`bilan-copie.ts`) · avant de s'y fier, vérifier qu'ils ont un appelant et
qu'ils lisent bien les jobs des Studios, pas l'ancien studio.
