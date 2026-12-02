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
  /**
   * Le contenu joint, en clair (le texte publicitaire, les valeurs d'un objet) ·
   * jamais vide · à défaut, la ligne telle qu'elle a été écrite (rien ne sort de l'écran).
   */
  texte: string;
}

export interface QuestionLisible {
  /** Ce que la personne demande, sans le JSON joint. */
  texte: string;
  joints: PieceJointeJarvis[];
}

/** La mention que `brouillonJarvisVeille` place juste avant la pub jointe. */
const MENTION_SOURCE = /^Source : données publicitaires externes\b/;
/**
 * Une pub de la Veille dont le JSON a été rogné · `brouillonJarvisVeille` borne la
 * question à 4 000 signes (la route aussi) · seule la DERNIÈRE ligne d'une question
 * arrivée à cette borne, ouverte comme `JSON.stringify` ouvre la pub, est reconnue.
 */
const BORNE_QUESTION = 4000;
const MARGE_BORNE = 10;
const DEBUT_PUB = '{"reference":"';

const chaine = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function objetJson(ligne: string): Record<string, unknown> | null {
  if (!ligne.startsWith('{') || !ligne.endsWith('}')) return null;
  try {
    const v: unknown = JSON.parse(ligne);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch { return null; }
}

/** Les valeurs d'un objet joint, en clair · `campagne.budget : 1200`, `notes : a, b`. */
function aplatir(o: Record<string, unknown>, prefixe = '', profondeur = 0): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    const cle = prefixe ? `${prefixe}.${k}` : k;
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out.push(`${cle} : ${String(v)}`);
    else if (Array.isArray(v) && v.every((x) => x === null || ['string', 'number', 'boolean'].includes(typeof x))) out.push(`${cle} : ${v.map(String).join(', ')}`);
    else if (v && typeof v === 'object' && !Array.isArray(v) && profondeur < 4) out.push(...aplatir(v as Record<string, unknown>, cle, profondeur + 1));
    else out.push(`${cle} : ${JSON.stringify(v)}`);
  }
  return out;
}

function pieceJointe(ligne: string, derniere: boolean, aLaBorne: boolean): Omit<PieceJointeJarvis, 'note'> | null {
  const o = objetJson(ligne);
  if (o && ('reference' in o || 'textePublicitaire' in o)) {
    return { libelle: `Pub · ${chaine(o.annonceur) ?? 'annonce de la Veille'}`, texte: chaine(o.textePublicitaire) ?? ligne };
  }
  if (o) {
    const lignes = aplatir(o);
    return { libelle: 'Données jointes', texte: lignes.length ? lignes.join('\n') : ligne };
  }
  if (derniere && aLaBorne && ligne.startsWith(DEBUT_PUB)) return { libelle: 'Pub · annonce de la Veille', texte: ligne };
  return null;
}

/**
 * La question d'une personne telle que l'écran la montre · une LIGNE qui est un
 * objet JSON (`JSON.stringify` n'écrit jamais de retour à la ligne) devient un
 * libellé, dont le contenu reste dépliable · tout le reste est gardé tel quel.
 */
export function questionLisible(contenu: string): QuestionLisible {
  const lignes = contenu.split('\n');
  let derniere = lignes.length - 1;
  while (derniere > 0 && !lignes[derniere]!.trim()) derniere--;
  const aLaBorne = contenu.length >= BORNE_QUESTION - MARGE_BORNE;
  const gardes: string[] = [];
  const joints: PieceJointeJarvis[] = [];
  lignes.forEach((brute, i) => {
    const j = pieceJointe(brute.trim(), i === derniere, aLaBorne);
    if (!j) { gardes.push(brute); return; }
    // La mention de la source accompagne la pub · elle passe sous le libellé.
    let k = gardes.length - 1;
    while (k >= 0 && !gardes[k]!.trim()) k--;
    const prec = k >= 0 ? gardes[k]!.trim() : '';
    const note = MENTION_SOURCE.test(prec) ? prec : null;
    if (note) gardes.splice(k, 1);
    joints.push({ ...j, note });
  });
  // Les lignes retirées laissent des blancs · deux retours au plus, comme un paragraphe.
  const texte: string[] = [];
  for (const l of gardes) if (l.trim() || (texte.length && texte[texte.length - 1]!.trim())) texte.push(l);
  return { texte: texte.join('\n').trim(), joints };
}

/* ───────────────────────────── markdown léger ───────────────────────────── */

/** Un morceau de texte et sa mise en forme. */
export interface SegmentMd { t: string; gras?: true; italique?: true; code?: true }
export type LigneMd = SegmentMd[];
export type BlocMd =
  | { type: 'paragraphe'; lignes: LigneMd[] }
  | { type: 'titre'; ligne: LigneMd }
  | { type: 'liste'; ordonnee: boolean; debut: number; items: LigneMd[] };

/*
 * Coût LINÉAIRE en la longueur d'une ligne, garanti (relecture sécurité de la PR #1149) ·
 * ce module tourne aussi au rendu serveur, une réponse piégée ne doit pas bloquer
 * la boucle Node. Aucune expression ici n'a deux quantificateurs qui se disputent
 * les mêmes caractères (l'ancien `#{1,6}\s+(.*?)\s*#*\s*$` était cubique · 8,6 s
 * pour une ligne de 4 000 espaces), et le gras, l'italique et le code sont lus à la
 * main · chaque caractère est parcouru un nombre borné de fois. Garde mesurée dans
 * `test/lecture-jarvis.test.ts` (32 000 signes, sous 50 ms).
 */
const TITRE = /^[ \t]{0,3}#{1,6}[ \t]+(.*)$/;
const PUCE = /^[ \t]{0,3}[-*•+][ \t]+(.*)$/;
const NUMERO = /^[ \t]{0,3}(\d{1,3})[.)][ \t]+(.*)$/;

const blanc = (c: string | undefined) => c === undefined || c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\u00a0';

/** `---`, `***`, `___` (espaces permis) · un filet sépare, il ne s'affiche pas. */
function estFilet(ligne: string): boolean {
  const t = ligne.replace(/[ \t]/g, '');
  if (t.length < 3 || !'-*_'.includes(t[0]!)) return false;
  for (const c of t) if (c !== t[0]) return false;
  return true;
}

/** Le texte d'un intertitre · les `#` de fermeture retirés (précédés d'un blanc), en un passage. */
function texteTitre(brut: string): string {
  const t = brut.trimEnd();
  let k = t.length;
  while (k > 0 && t[k - 1] === '#') k--;
  return k === t.length || (k > 0 && !blanc(t[k - 1])) ? t : t.slice(0, k).trimEnd();
}

/**
 * Code, gras (`**` ou `__`), italique (`*`) · un délimiteur ouvert sans fermeture
 * reste du texte (réponse en cours). Un gras sans fermeture rend tout gras suivant
 * du même délimiteur impossible sur la ligne (ses fermetures possibles sont un
 * sous-ensemble) · on ne le cherche plus, d'où le coût linéaire.
 */
function enLigne(s: string, gras = false): LigneMd {
  const out: LigneMd = [];
  const pousser = (seg: SegmentMd) => {
    if (!seg.t) return;
    const der = out[out.length - 1];
    if (der && !!der.gras === !!seg.gras && !!der.italique === !!seg.italique && !der.code && !seg.code) der.t += seg.t;
    else out.push(seg);
  };
  const base = (t: string): SegmentMd => (gras ? { t, gras: true } : { t });
  const morts = new Set<string>();
  let texte = '';
  const vider = () => { pousser(base(texte)); texte = ''; };
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === '`' && !morts.has('`')) {
      const j = s.indexOf('`', i + 1);
      if (j === -1) morts.add('`');
      else if (j > i + 1) { vider(); pousser({ t: s.slice(i + 1, j), code: true }); i = j + 1; continue; }
    }
    if ((c === '*' || c === '_') && s[i + 1] === c) {
      const d = c + c;
      if (gras) { texte += d; i += 2; continue; }
      if (!morts.has(d) && !blanc(s[i + 2])) {
        let k = s.indexOf(d, i + 3);
        while (k !== -1 && blanc(s[k - 1])) k = s.indexOf(d, k + 1);
        if (k === -1) morts.add(d);
        else { vider(); for (const seg of enLigne(s.slice(i + 2, k), true)) pousser(seg); i = k + 2; continue; }
      }
    }
    if (c === '*' && !blanc(s[i + 1]) && s[i + 1] !== '*') {
      // Le contenu d'un italique n'a pas d'astérisque · sa fermeture est le prochain `*`, ou rien.
      const k = s.indexOf('*', i + 1);
      if (k !== -1 && !blanc(s[k - 1])) { vider(); pousser({ ...base(s.slice(i + 1, k)), italique: true }); i = k + 1; continue; }
    }
    texte += c; i++;
  }
  vider();
  return out;
}

/** Une réponse de Jarvis en blocs (paragraphes, intertitres, listes) · rien n'est interprété comme du HTML. */
export function blocsMarkdown(texte: string): BlocMd[] {
  const blocs: BlocMd[] = [];
  let courant: BlocMd | null = null;
  const fermer = () => { if (courant) blocs.push(courant); courant = null; };
  for (const brute of texte.replace(/\r\n?/g, '\n').split('\n')) {
    const ligne = brute.trimEnd();
    if (!ligne.trim() || estFilet(ligne)) { fermer(); continue; }
    const titre = TITRE.exec(ligne);
    if (titre) { fermer(); blocs.push({ type: 'titre', ligne: enLigne(texteTitre(titre[1]!)) }); continue; }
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
    if (courant?.type === 'liste' && blanc(ligne[0])) {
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
