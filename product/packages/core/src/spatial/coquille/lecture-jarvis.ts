/**
 * Spatial · la LECTURE d'un fil Jarvis (tiroir de la coquille, écran Jarvis,
 * Jarvis depuis la Veille). Pur · ne change ni ce qui est stocké ni ce qui part
 * au modèle, seulement ce que l'écran montre.
 *
 * Deux défauts constatés en production (recette du 1er décembre) :
 *  · une question préparée par la Veille (`brouillonJarvisVeille`) porte la pub
 *    source en JSON dans son texte · stockée et envoyée telle quelle, elle
 *    s'affichait en `{"reference":"meta:facebook_…","textePublicitaire":…}` ;
 *  · Jarvis répond en markdown léger · on lisait `**Produit**` tel quel.
 *
 * `questionLisible` isole le JSON joint en un libellé (« Pub · <annonceur> ») ;
 * `blocsMarkdown` découpe une réponse en blocs et segments, que l'écran rend en
 * éléments React (jamais en HTML injecté · le texte du modèle reste du texte).
 */

/** Une pièce jointe à une question, dite en clair. */
export interface PieceJointeJarvis {
  /** Le libellé lisible · « Pub · Typology ». */
  libelle: string;
  /** La mention qui l'accompagnait dans la question (ce que Jarvis a reçu), s'il y en a une. */
  note: string | null;
  /** Le contenu joint, en clair (le texte publicitaire), s'il y en a un. */
  texte: string | null;
}

export interface QuestionLisible {
  /** Ce que la personne demande, sans le JSON joint. */
  texte: string;
  joints: PieceJointeJarvis[];
}

/** La mention que `brouillonJarvisVeille` place juste avant la pub jointe. */
const MENTION_SOURCE = /^Source : données publicitaires externes\b/;
/** Une pub de la Veille dont le JSON a été rogné (borne de 4 000 signes) · reconnue à son début. */
const DEBUT_PUB = /^\{\s*"reference"\s*:/;

const chaine = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function objetJson(paragraphe: string): Record<string, unknown> | null {
  const t = paragraphe.trim();
  if (!t.startsWith('{') || !t.endsWith('}')) return null;
  try {
    const v: unknown = JSON.parse(t);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch { return null; }
}

function pieceJointe(paragraphe: string): Omit<PieceJointeJarvis, 'note'> | null {
  const o = objetJson(paragraphe);
  if (o && ('reference' in o || 'textePublicitaire' in o)) {
    return { libelle: `Pub · ${chaine(o.annonceur) ?? 'annonce de la Veille'}`, texte: chaine(o.textePublicitaire) };
  }
  if (o) {
    // Un autre objet joint · ses valeurs simples, en clair, jamais l'objet brut.
    const lignes = Object.entries(o)
      .filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
      .map(([k, v]) => `${k} : ${String(v)}`);
    return { libelle: 'Données jointes', texte: lignes.length ? lignes.join('\n') : null };
  }
  if (DEBUT_PUB.test(paragraphe.trim())) return { libelle: 'Pub · annonce de la Veille', texte: null };
  return null;
}

/** La question d'une personne telle que l'écran la montre · le JSON joint devient un libellé. */
export function questionLisible(contenu: string): QuestionLisible {
  const paragraphes = contenu.split(/\n[ \t]*\n/);
  const gardes: string[] = [];
  const joints: PieceJointeJarvis[] = [];
  for (const p of paragraphes) {
    const j = pieceJointe(p);
    if (!j) { gardes.push(p); continue; }
    // La mention de la source accompagne la pub · elle passe sous le libellé.
    const prec = gardes.length ? gardes[gardes.length - 1]!.trim() : '';
    const note = MENTION_SOURCE.test(prec) ? (gardes.pop(), prec) : null;
    joints.push({ ...j, note });
  }
  return { texte: gardes.join('\n\n').trim(), joints };
}

/* ───────────────────────────── markdown léger ───────────────────────────── */

/** Un morceau de texte et sa mise en forme. */
export interface SegmentMd { t: string; gras?: true; italique?: true; code?: true }
export type LigneMd = SegmentMd[];
export type BlocMd =
  | { type: 'paragraphe'; lignes: LigneMd[] }
  | { type: 'titre'; ligne: LigneMd }
  | { type: 'liste'; ordonnee: boolean; debut: number; items: LigneMd[] };

const TITRE = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const PUCE = /^\s{0,3}[-*•+]\s+(.*)$/;
const NUMERO = /^\s{0,3}(\d{1,3})[.)]\s+(.*)$/;
const FILET = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
/** Code, gras (`**` ou `__`), italique (`*`) · un délimiteur ouvert sans fermeture reste du texte (réponse en cours). */
const EN_LIGNE = /`([^`\n]+)`|\*\*(?=\S)([^\n]*?\S)\*\*|__(?=\S)([^\n]*?\S)__|\*(?=[^\s*])([^*\n]*?[^\s*])\*|\*([^\s*])\*/g;

function enLigne(s: string, gras = false): LigneMd {
  const out: LigneMd = [];
  const pousser = (seg: SegmentMd) => {
    if (!seg.t) return;
    const der = out[out.length - 1];
    if (der && !!der.gras === !!seg.gras && !!der.italique === !!seg.italique && !der.code && !seg.code) der.t += seg.t;
    else out.push(seg);
  };
  const base = (t: string): SegmentMd => (gras ? { t, gras: true } : { t });
  let i = 0;
  for (const m of s.matchAll(EN_LIGNE)) {
    pousser(base(s.slice(i, m.index)));
    if (m[1] !== undefined) pousser({ t: m[1], code: true });
    else if (m[2] !== undefined || m[3] !== undefined) {
      if (gras) pousser(base(m[0]));
      else for (const seg of enLigne((m[2] ?? m[3])!, true)) pousser(seg);
    } else pousser({ ...base(m[4] ?? m[5]!), italique: true });
    i = m.index! + m[0].length;
  }
  pousser(base(s.slice(i)));
  return out;
}

/** Une réponse de Jarvis en blocs (paragraphes, intertitres, listes) · rien n'est interprété comme du HTML. */
export function blocsMarkdown(texte: string): BlocMd[] {
  const blocs: BlocMd[] = [];
  let courant: BlocMd | null = null;
  const fermer = () => { if (courant) blocs.push(courant); courant = null; };
  for (const brute of texte.replace(/\r\n?/g, '\n').split('\n')) {
    const ligne = brute.replace(/\s+$/, '');
    if (!ligne.trim() || FILET.test(ligne)) { fermer(); continue; }
    const titre = TITRE.exec(ligne);
    if (titre) { fermer(); blocs.push({ type: 'titre', ligne: enLigne(titre[1]!) }); continue; }
    const puce = PUCE.exec(ligne);
    const numero = puce ? null : NUMERO.exec(ligne);
    if (puce || numero) {
      const ordonnee = !!numero;
      if (!courant || courant.type !== 'liste' || courant.ordonnee !== ordonnee) {
        fermer();
        courant = { type: 'liste', ordonnee, debut: numero ? Number(numero[1]) : 1, items: [] };
      }
      courant.items.push(enLigne(puce ? puce[1]! : numero![2]!));
      continue;
    }
    // Une ligne en retrait sous une puce la prolonge.
    if (courant?.type === 'liste' && /^\s/.test(ligne)) {
      const der = courant.items[courant.items.length - 1]!;
      courant.items[courant.items.length - 1] = [...der, { t: ' ' }, ...enLigne(ligne.trim())];
      continue;
    }
    if (!courant || courant.type !== 'paragraphe') { fermer(); courant = { type: 'paragraphe', lignes: [] }; }
    courant.lignes.push(enLigne(ligne.trim()));
  }
  fermer();
  return blocs;
}
