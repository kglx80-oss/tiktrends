import { eq } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { lireDemandeRendu, objetAtteignable, type RatioRendu } from '@tiktrends/core';
import { getSession } from '../../../../lib/auth';
import { getMarquesAtteignables } from '../../../../lib/portee-identifiant';
import { renderAdPng, RENDER_VERSION, type AdRecipe } from '../../../../lib/ad-render';
import { renduConnu, renduDansLeBucket, rangerRendu, adresseRenduPrive } from '../../../../lib/ad-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Ratios proposés -> dimensions de rendu (base 1080 de large). La liste fait
// foi via `RATIOS_RENDU` (noyau) · un ratio absent d'ici ne passerait pas la
// vérification de type.
const RATIO_SIZE: Record<RatioRendu, { width: number; height: number }> = {
  '4:5': { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
};

/**
 * La vignette · deux cinquièmes de la largeur d'impression.
 *
 * ── Ce qui avait raté la première fois ───────────────────────────────────────
 *
 * On réduisait le canevas sans redimensionner la maquette, écrite en pixels
 * durs calés sur 1080 · une accroche de 74 px sur une image large de 432, un
 * titre qui mangeait la moitié de la pub. La maquette est désormais
 * proportionnelle, et un test mesure les pixels rendus pour l'affirmer.
 *
 * ── Ce qu'elle apporte encore ────────────────────────────────────────────────
 *
 * Le coût de composition ne compte presque plus (le PNG est rangé au premier
 * rendu), mais la grille reçoit maintenant 233 kilopixels au lieu de 1,46
 * million · six fois moins à transférer et à décoder pour des cartes de 240 px.
 *
 * Le plein format reste servi tel quel · l'aperçu et le téléchargement le
 * demandent, et eux le méritent : on les regarde un par un.
 */
const ECHELLE_VIGNETTE = 0.4;

// Cache mémoire des PNG rendus (le rendu satori est coûteux). Clé = id:ratio:hash(texte+scène).
// Borné en OCTETS, pas en nombre d'entrées : un 9:16 pèse plusieurs Mo, donc 300
// entrées suffisaient à faire tomber le process. Éviction LRU (Map = ordre d'insertion,
// et on réinsère à chaque lecture).
const RENDER_CACHE = new Map<string, ArrayBuffer>();
const CACHE_MAX_BYTES = 128 * 1024 * 1024; // 128 Mo
let cacheBytes = 0;

/**
 * L'adresse porte l'empreinte de la recette (`?v=`) · retoucher le texte d'une
 * pub change son adresse. Le navigateur peut donc garder l'image sans jamais
 * revenir demander si elle a bougé, ce que `max-age` seul ne lui disait pas.
 */
const CACHE = 'private, max-age=31536000, immutable';

function cachePut(key: string, png: ArrayBuffer): void {
  if (png.byteLength > CACHE_MAX_BYTES) return; // trop gros pour être mis en cache
  const prev = RENDER_CACHE.get(key);
  if (prev) cacheBytes -= prev.byteLength;
  RENDER_CACHE.set(key, png);
  cacheBytes += png.byteLength;
  while (cacheBytes > CACHE_MAX_BYTES) {
    const oldest = RENDER_CACHE.keys().next();
    if (oldest.done) break;
    const victim = RENDER_CACHE.get(oldest.value)!;
    RENDER_CACHE.delete(oldest.value);
    cacheBytes -= victim.byteLength;
  }
}
function recipeHash(r: AdRecipe): string {
  // La mesure de la scène entre dans l'empreinte · elle change les voiles, donc
  // l'image. Sans elle, le rendu d'avant la mesure resterait servi pour
  // toujours, et rattraper l'existant ne rattraperait rien.
  const l = r.light ? `${r.light.haut.pic.toFixed(3)}/${r.light.bas.pic.toFixed(3)}` : '';
  const t = `${r.headline}|${r.subhead ?? ''}|${r.cta}|${r.kicker ?? ''}|${r.badge ?? ''}|${r.sceneUrl}|${l}`;
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Rend la publicité composée (scène IA + couche design) en PNG, à la demande. Ratio via ?r=. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s || !db) return new Response('Non autorisé', { status: 401 });
  const q = new URL(req.url).searchParams;
  // Borne de la clé (#125) · un ratio ou un drapeau inconnu est refusé AVANT
  // toute lecture, toute composition et tout rangement. Avant, chaque `?r=`
  // inventé produisait un rendu, un objet et une entrée de plus.
  const demande = lireDemandeRendu(q.get('r'), q.get('t'));
  if (!demande.ok) return new Response(demande.raison, { status: 400 });
  const { ratio, vignette } = demande;
  const size = ratio ? RATIO_SIZE[ratio] : undefined;

  const [g] = await db
    .select({ input: schema.generations.input, output: schema.generations.output, workspaceId: schema.brands.workspaceId, kind: schema.generations.kind, brandId: schema.generations.brandId })
    .from(schema.generations)
    .leftJoin(schema.brands, eq(schema.generations.brandId, schema.brands.id))
    .where(eq(schema.generations.id, id))
    .limit(1);

  // Une pub d'une marque que la session n'atteint pas (restriction de marque,
  // `objetAtteignable`, noyau) · le même 404 qu'un id inconnu, avant tout rendu.
  if (!g || g.kind !== 'ad' || g.workspaceId !== s.workspaceId || !objetAtteignable(g.brandId, await getMarquesAtteignables(s.workspaceId, s.user.id))) return new Response('Introuvable', { status: 404 });
  const base = g.input as unknown as AdRecipe;
  if (!base?.sceneUrl) return new Response('Recette invalide', { status: 422 });

  // Une pub composée avant la mesure n'en porte pas · elle se rend SANS, avec
  // les voiles d'avant (le rendu d'une mesure ratée, prévu par la maquette).
  // On ne mesure plus ici et on n'écrit plus la recette : consulter ne modifie
  // rien (#125, BASE-03). Le rattrapage du stock est une commande explicite et
  // idempotente · `rattraperMesures` (lib/scene-light.ts).
  const light = base.light ?? null;
  const plein = size ?? { width: base.width ?? 1080, height: base.height ?? 1350 };
  const dims = vignette
    ? { width: Math.round(plein.width * ECHELLE_VIGNETTE), height: Math.round(plein.height * ECHELLE_VIGNETTE) }
    : plein;
  const recipe: AdRecipe = { ...base, light, width: dims.width, height: dims.height };
  // La version de la maquette entre dans la clé · sans elle, une image composée
  // par une version fautive reste servie pour toujours, et corriger le rendu ne
  // corrige rien de ce qui a déjà été rendu.
  // `ratio` est borné · la clé ne peut plus prendre que quatre formes par recette.
  const cacheKey = `v${RENDER_VERSION}:${id}:${ratio ?? '4:5'}:${vignette ? 't' : 'f'}:${recipeHash(recipe)}`;

  const cached = RENDER_CACHE.get(cacheKey);
  if (cached) {
    RENDER_CACHE.delete(cacheKey); RENDER_CACHE.set(cacheKey, cached); // remonte en tête (LRU)
    return new Response(cached, { headers: { 'content-type': 'image/png', 'cache-control': CACHE, 'x-cache': 'HIT' } });
  }

  // Déjà rangé dans le bucket lors d'un passage précédent · c'est ce qui rend la
  // composition définitivement gratuite. Le cache mémoire, lui, repart à zéro à
  // chaque déploiement : la première personne à ouvrir le studio après une mise
  // en ligne repayait la composition de toutes ses pubs, une par une.
  //
  // Deux lectures, aucune écriture · l'index historique de la génération (les
  // rendus notés avant L0), puis le bucket lui-même sous la clé déterministe.
  const historique = renduConnu(g.output, cacheKey);
  const range = (historique ? adresseRenduPrive(historique, id, s.workspaceId) : null) ?? await renduDansLeBucket(id, cacheKey);
  if (range) return new Response(null, { status: 302, headers: { location: range, "cache-control": "private, no-store" } });
  const scene = adresseRenduPrive(recipe.sceneUrl, id, s.workspaceId);
  if (!scene) return new Response("Introuvable", { status: 404 });
  recipe.sceneUrl = scene;

  try {
    const png = await renderAdPng(recipe);
    cachePut(cacheKey, png);
    // On répond d'abord · faire attendre un aller-retour S3 rendrait le premier
    // affichage plus lent pour accélérer les suivants. Échec silencieux : un
    // cache qui tombe doit se contenter de ne pas accélérer. Cache TECHNIQUE
    // (objet dérivé, déterministe, versionné, clé bornée) · aucune écriture SQL.
    void rangerRendu(id, cacheKey, png).catch(() => { /* le cache mémoire reste */ });
    return new Response(png, {
      headers: { 'content-type': 'image/png', 'cache-control': CACHE, 'x-cache': 'MISS' },
    });
  } catch {
    // Repli : si la composition échoue, on affiche au moins la scène (sans la couche texte).
    if (recipe.sceneUrl) return Response.redirect(recipe.sceneUrl, 302);
    return new Response('Composition impossible', { status: 500 });
  }
}
