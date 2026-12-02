import { formatTaille } from '../bibliotheque/drive';

/**
 * Spatial · Marque · une valeur de la fiche n'est jamais montrée telle quelle
 * quand elle n'est pas faite pour être lue.
 *
 * ── Le défaut mesuré (banc local, 2026-12-01) ────────────────────────────────
 *
 * La fiche Identité d'une marque dont le logo est une image INTÉGRÉE (une
 * « data URL », `data:image/png;base64,…` · c'est le format d'un import)
 * faisait 31 006 px de haut à 390 de large (46,7 écrans), 31 271 px à 360 :
 * la liste « Logos de la charte » écrivait l'adresse du logo, donc les 5 150
 * caractères de base64, dans une colonne de quelques caractères. Cette chaîne
 * ne dit rien à personne · l'aperçu du logo est déjà là, à côté.
 *
 * ── La règle ─────────────────────────────────────────────────────────────────
 *
 * Une valeur qui COMMENCE par `data:` (casse indifférente, espaces de tête
 * ignorés · RFC 2397) est une image intégrée : elle se nomme par sa nature,
 * son format et son poids (« Logo intégré · PNG · 4 Ko »), jamais par son
 * contenu. Le libellé est borné par construction
 * (`LONGUEUR_MAX_LIBELLE_INTEGRE`) quelle que soit la taille de l'image.
 * Toute autre valeur (une adresse, un nom, un texte) reste montrée EN ENTIER ·
 * c'est l'affichage qui la fait passer à la ligne, aucune information n'est
 * retirée.
 */

/** Le format lisible le plus long accepté · au-delà, le type est tu (« Logo intégré · 4 Ko »). */
const LONGUEUR_MAX_FORMAT = 12;

/**
 * Le plafond du libellé d'une image intégrée, tenu PAR CONSTRUCTION · nature
 * (« Image intégrée », 14) · format (12 au plus) · poids (« 999,9 Mo », 8) ·
 * séparateurs (6) = 40. Le test le vérifie sur des entrées extrêmes.
 */
export const LONGUEUR_MAX_LIBELLE_INTEGRE = 40;

const ENTETE_DATA_URL = /^\s*data:([^,]*?),/i;

/** Vrai pour une valeur qui EST une image (ou un contenu) intégrée, `data:…`. */
export function estDataUrl(v: string | null | undefined): boolean {
  return typeof v === 'string' && /^\s*data:/i.test(v);
}

/** Le poids décodé d'une data URL · base64 (¾ de la charge, moins le remplissage) ou texte décodé (un caractère, un octet · ordre de grandeur). */
function poidsDataUrl(v: string, base64: boolean): number {
  const charge = v.trim().slice(v.trim().indexOf(',') + 1);
  if (base64) {
    const utile = charge.replace(/\s+/g, '');
    const remplissage = utile.endsWith('==') ? 2 : utile.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((utile.length * 3) / 4) - remplissage);
  }
  try { return decodeURIComponent(charge).length; } catch { return charge.length; }
}

/**
 * Le libellé COURT d'une data URL · `nature` (« Logo intégré », « Image
 * intégrée ») · son format (sous-type du type MIME en capitales, `svg+xml` · « SVG ») · son poids.
 * Une entête illisible garde la nature seule. Jamais le contenu.
 */
export function libelleDataUrl(v: string, nature = 'Image intégrée'): string {
  const m = ENTETE_DATA_URL.exec(v);
  if (!m) return nature;
  const parties = m[1]!.split(';').map((x) => x.trim());
  const base64 = parties.slice(1).some((x) => x.toLowerCase() === 'base64');
  const sousType = ((parties[0] ?? '').split('/')[1] ?? '').replace(/\+xml$/i, '');
  const format = /^[a-z0-9.+-]+$/i.test(sousType) && sousType.length <= LONGUEUR_MAX_FORMAT ? sousType.toUpperCase() : null;
  return [nature, format, formatTaille(poidsDataUrl(v, base64))].filter(Boolean).join(' · ');
}
