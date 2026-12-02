// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRoot, type Root } from 'react-dom/client';
import { CIBLE_TACTILE_PX, ZOOM_VUE_SECTION, encartKpiJarvis, entreesRail, entreesRailEspace, plancherSousZoom, styleLienEnLigne } from '@tiktrends/core';

/**
 * Spatial · les cibles tactiles au téléphone, TAILLE À L'ÉCRAN (zoom de la vue
 * compris). Relevé du banc à 390 px (01/12) et recette du propriétaire (#8) ·
 *  · les gestes qui posent EUX-MÊMES `minHeight: 44` restaient sous la cible
 *    dans les sections zoomées · « Grille », « Liste », « Masquer déjà
 *    sauvegardées » 39,6 px (Veille, 0,9), « Analyser avec Jarvis » et ses
 *    puces 41,8 px (Résultats, 0,95) · la coquille gardait la valeur de l'écran ;
 *  · « Renommer » d'une conversation (Jarvis) 24 × 24, « Copier » sous une
 *    réponse 78 × 25 ;
 *  · les liens dans une phrase (« support », « Registre IA », « voir toutes les
 *    marques ») 14 à 15 px de haut.
 *
 * On MONTE la vraie coquille, téléphone simulé, avec les vrais composants des
 * écrans quand ils se montent seuls, et on lit la taille posée × le zoom de la
 * section · c'est ce qui arrive au doigt.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
let chemin = '/veille';
vi.mock('next/navigation', () => ({ usePathname: () => chemin, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn() }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn(), clearChatAction: vi.fn(), onboardingThreadAction: vi.fn(), clearOnboardingAction: vi.fn() }));
vi.mock('../app/actions/jarvis-conversations', () => ({ creerConversationAction: vi.fn(), renommerConversationAction: vi.fn() }));
vi.mock('../app/actions/adsmap-draft', () => ({ draftConceptAction: vi.fn() }));
vi.mock('../app/actions/studios/sources', () => ({ preparerCreation: vi.fn() }));
vi.mock('../app/actions/jarvis-veille-studio', () => ({ creerStudioDepuisJarvis: vi.fn() }));
vi.mock('../app/actions/adsmap-analyze', () => ({ analysisCoverageAction: vi.fn(async () => ({})), analyzeAssetsAction: vi.fn() }));
vi.mock('../app/actions/jarvis', () => ({ trainJarvisAction: vi.fn(), saveJarvisLearningsAction: vi.fn(), proposeJarvisRulesAction: vi.fn(), saveJarvisRulesAction: vi.fn() }));

const { Coquille } = await import('../spatial/coquille/Coquille');
const { Lien } = await import('../spatial/communs');
const { GesteClavier } = await import('../spatial/communs/touches');
const { BasculeAffichage, BasculeLocale } = await import('../spatial/vues/veille/filtres-locaux-client');
const { Jarvis } = await import('../spatial/vues/jarvis/Jarvis');
type Donnees = Parameters<typeof Coquille>[0]['donnees'];

const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
const marque = { id: 'b1', nom: 'Neva' };
const DONNEES: Donnees = {
  entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
  marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }], peutGererMarques: true, admin: true,
  passer: null, railOuvert: false, espaceNom: 'GLX', nonLues: 0, deconnexion: async () => {},
  utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Fondateur' }, credits: { solde: 0, dotation: 0, illimite: true },
};

let telephone = true;
const ecouteurs = new Set<() => void>();
window.matchMedia = ((q: string) => ({
  get matches() { return q === '(max-width: 760px)' && telephone; }, media: q,
  addEventListener: (_: string, f: () => void) => ecouteurs.add(f), removeEventListener: (_: string, f: () => void) => ecouteurs.delete(f),
})) as unknown as typeof window.matchMedia;
const basculer = (t: boolean) => act(() => { telephone = t; ecouteurs.forEach((f) => f()); });

/**
 * jsdom ne met rien en page · un lien rend la boîte qu'aurait sa ligne de texte
 * dans Chrome (15 px de haut, la largeur de son libellé), À L'ÉCRAN · zoom de la
 * section appliqué, comme `getBoundingClientRect`.
 */
const LIGNE = 15;
const largeurs: Record<string, number> = { support: 46, 'Registre IA': 59, 'voir toutes les marques': 140, Veille: 38 };
const zoomCourant = () => ZOOM_VUE_SECTION[document.body.dataset.sec ?? ''] ?? 1;
const rectOrigine = HTMLElement.prototype.getBoundingClientRect;
HTMLAnchorElement.prototype.getBoundingClientRect = function rect(this: HTMLAnchorElement) {
  const l = largeurs[this.textContent ?? ''];
  if (l == null) return rectOrigine.call(this);
  const z = zoomCourant();
  const pad = (k: string) => Number.parseFloat(this.style.getPropertyValue(k)) || 0;
  // Le texte posé à 100 px du haut · le rembourrage s'étend de part et d'autre.
  return boite(-pad('padding-left') * z, (100 - pad('padding-top')) * z, (l + pad('padding-left') + pad('padding-right')) * z, (LIGNE + pad('padding-top') + pad('padding-bottom')) * z);
};
const boite = (left: number, top: number, w: number, h: number) => ({ x: left, y: top, top, left, right: left + w, bottom: top + h, width: w, height: h, toJSON: () => ({}) }) as DOMRect;
/**
 * Un contrôle voisin posé SOUS la phrase, à 12 px de sa ligne (la marge de `p`) ·
 * 115 + 12 = 127. Comme dans Chrome, il descend d'autant que la ligne s'ouvre ·
 * le rembourrage du bas que la marge négative ne rend plus.
 */
HTMLButtonElement.prototype.getBoundingClientRect = function rect(this: HTMLButtonElement) {
  if (this.dataset.t !== 'voisin') return rectOrigine.call(this);
  const a = document.querySelector<HTMLElement>('[data-t="phrase"] a');
  const ouvert = a ? (Number.parseFloat(a.style.paddingBottom) || 0) + (Number.parseFloat(a.style.marginBottom) || 0) : 0;
  return boite(0, 127 + ouvert, 300, 44);
};

let racine: Root | null = null;
let hote: HTMLElement;
const monter = async (contenu: ReactNode) => {
  hote = document.createElement('div'); document.body.appendChild(hote);
  await act(async () => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}>{contenu}</Coquille>); });
  await act(async () => { await Promise.resolve(); });
  return hote;
};
const el = (sel: string) => hote.querySelector(sel) as HTMLElement;
const px = (v: string) => Number.parseFloat(v);
/** La hauteur minimale À L'ÉCRAN · la valeur posée × le zoom de la section. */
const hauteurEcran = (e: HTMLElement) => px(e.style.minHeight) * zoomCourant();
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; chemin = '/veille'; delete document.body.dataset.sec; });

const ouvert = { ouvert: true, raison: null, options: [{ valeur: 'oui', libelle: 'Masquer', n: 3 }] };
function Veille() {
  return (
    <div className="view">
      <BasculeLocale libelle="Masquer déjà sauvegardées" controle={ouvert} actif={false} changer={() => {}} />
      <BasculeAffichage affichage="grille" changer={() => {}} />
      <button type="button" className="btn sm" style={{ minHeight: 30 }} data-t="choix-ecran">Compact voulu</button>
      <label className="btn sm" style={{ minHeight: 44, cursor: 'pointer' }} data-t="label"><input type="checkbox" aria-label="Sélectionner" />Choisir</label>
      <p className="faint" data-t="phrase">Retour à la <Lien href="/veille">Veille</Lien> pour comparer.</p>
    </div>
  );
}

describe('Spatial · cibles sous le zoom · ce que la règle décide (noyau)', () => {
  it('un plancher à la cible est porté sous le zoom · 44 → 49 (Veille), 47 (Résultats) · intact sans zoom, au-dessus de la cible, ou sous elle (choix de l’écran)', () => {
    expect(plancherSousZoom('44px', 0.9)).toBe('49px');
    expect(plancherSousZoom('44px', 0.95)).toBe('47px');
    expect(plancherSousZoom('44px', 1)).toBeNull();
    expect(plancherSousZoom('60px', 0.9), '60 × 0,9 = 54 · déjà à la cible').toBeNull();
    expect(plancherSousZoom('30px', 0.9), 'sous la cible · un choix délibéré de l’écran').toBeNull();
    expect(plancherSousZoom('100%', 0.9)).toBeNull();
  });

  it('un lien de 15 px dans une phrase · rembourrage et marge négative égaux, la boîte atteint la cible, la ligne ne bouge pas', () => {
    const s = styleLienEnLigne(15, 46);
    expect(15 + px(s.paddingTop!) + px(s.paddingBottom!)).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    expect([s.marginTop, s.marginBottom]).toEqual([`-${s.paddingTop}`, `-${s.paddingBottom}`]);
    expect(s.paddingLeft, '46 px de large · rien à ajouter').toBeUndefined();
    expect(styleLienEnLigne(15, 30).paddingLeft, 'un mot court s’élargit aussi').toBe('7px');
    expect(styleLienEnLigne(44, 60), 'un lien déjà à la cible ne change pas').toEqual({});
  });
});

describe('Spatial · cibles sous le zoom · les gestes qui visent eux-mêmes 44 px', () => {
  it('Veille (zoom 0,9) · « Masquer déjà sauvegardées », « Grille », « Liste » atteignent 44 px À L’ÉCRAN', async () => {
    await monter(<Veille />);
    expect(document.body.dataset.sec).toBe('veille');
    const puces = [...hote.querySelectorAll<HTMLButtonElement>('.view button.chip')];
    expect(puces.map((b) => b.textContent)).toEqual(['Masquer déjà sauvegardées · 3', 'Grille', 'Liste']);
    for (const b of puces) expect(hauteurEcran(b), `« ${b.textContent} » · ${b.style.minHeight} × 0,9 sous 44 px à l’écran`).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    // Le `<label>` qui porte une case à cocher compte aussi.
    expect(hauteurEcran(el('[data-t="label"]')), 'label de case · sous 44 px à l’écran').toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    expect(el('[data-t="choix-ecran"]').style.minHeight, 'une valeur sous la cible reste le choix de l’écran').toBe('30px');
  });

  it('Résultats (zoom 0,95) · « Conclure le lot », « Analyser avec Jarvis » et ses puces atteignent 44 px À L’ÉCRAN', async () => {
    chemin = '/adsmap';
    await monter(
      <div className="view">
        <GesteClavier raccourci="lot-conclure" libelle="Conclure le lot" icone="check" geste={{ href: '/adsmap/lots/l1#conclure', raison: null }} />
        <Lien className="btn sm" href="/jarvis?q=1" style={{ minHeight: 44 }}>Analyser avec Jarvis</Lien>
        <div className="cats"><Lien className="chip" href="/jarvis?q=2" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Pourquoi la v1 fait mieux ?</Lien></div>
      </div>,
    );
    expect(document.body.dataset.sec).toBe('resultats');
    const gestes = [...hote.querySelectorAll<HTMLElement>('.view a.btn.sm, .view a.chip')];
    expect(gestes).toHaveLength(3);
    for (const g of gestes) expect(hauteurEcran(g), `« ${g.textContent} » · ${g.style.minHeight} × 0,95 sous 44 px à l’écran`).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
  });

  it('quitter le format téléphone rend à l’écran SA valeur (44 px), pas une valeur effacée', async () => {
    await monter(<Veille />);
    const grille = [...hote.querySelectorAll<HTMLButtonElement>('button.chip')].find((b) => b.textContent === 'Grille')!;
    expect(grille.style.minHeight).toBe('49px');
    basculer(false);
    expect(grille.style.minHeight, 'la valeur de l’écran doit revenir telle quelle').toBe('44px');
    expect(grille.style.minWidth, 'ce que la coquille a posé seule s’en va').toBe('');
    expect(el('[data-t="label"]').style.minHeight).toBe('44px');
  });

  it('au bureau, rien ne change · la valeur de l’écran reste 44 px', async () => {
    telephone = false;
    await monter(<Veille />);
    for (const b of hote.querySelectorAll<HTMLButtonElement>('button.chip')) expect(b.style.minHeight).toBe('44px');
    expect(el('[data-t="phrase"] a').getAttribute('style')).toBeNull();
  });
});

describe('Spatial · cibles sous le zoom · liens dans une phrase', () => {
  /** Les phrases telles que les écrans les écrivent (Studios, Réglages · espace, Réglages · Studios). */
  function Phrases() {
    const lienFaible = { color: 'inherit', textDecoration: 'underline' } as const;
    return (
      <div className="view">
        <p className="faint" style={{ fontSize: '12.5px', margin: '0 0 12px' }} data-t="studios">Marque active : <b>Neva</b> · <Lien href="/studio/projets?toutes=1" style={lienFaible}>voir toutes les marques</Lien></p>
        <p className="muted" style={{ fontSize: 12.5, margin: '0 0 10px' }} data-t="espace">Un ticket au <Lien href="/support">support</Lien> reste dans ton espace.</p>
        <small className="faint" data-t="registre">Les prompts se règlent dans le <Lien href="/admin/prompts/registre">Registre IA</Lien>.</small>
        <a className="btn sm" href="/brands" data-t="bouton">Fiche marque</a>
      </div>
    );
  }

  it('Studios, Réglages · chaque lien porte une zone de 44 px et plus, sa marge négative garde la ligne', async () => {
    chemin = '/settings';
    await monter(<Phrases />);
    for (const t of ['studios', 'espace', 'registre']) {
      const a = el(`[data-t="${t}"] a`);
      const s = a.style;
      expect(s.display, `${t} · un lien en ligne ne prend pas de rembourrage vertical`).toBe('inline-block');
      const zone = a.getBoundingClientRect();
      expect(zone.height, `« ${a.textContent} » · zone de ${zone.height} px de haut à l’écran`).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
      expect(zone.width).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
      expect([s.marginTop, s.marginBottom], `${t} · la ligne s’épaissirait`).toEqual([`-${s.paddingTop}`, `-${s.paddingBottom}`]);
    }
    expect(el('[data-t="bouton"]').style.display, 'un bouton-lien reste une primitive · pas un lien de phrase').toBe('');
  });

  it('dans une section zoomée, la zone atteint 44 px À L’ÉCRAN ; au départ du téléphone, le lien redevient tel quel', async () => {
    await monter(<Veille />);
    const a = el('[data-t="phrase"] a');
    expect(a.getBoundingClientRect().height, 'Veille · zone sous 44 px à l’écran (zoom 0,9)').toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    expect(a.getBoundingClientRect().width).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    basculer(false);
    expect(a.getAttribute('style') ?? '', 'un style posé au téléphone reste au bureau').toBe('');
  });

  it('la zone ne recouvre aucun contrôle voisin · la marge négative recule du côté mordu, la zone garde sa taille', async () => {
    chemin = '/settings';
    await monter(
      <div className="view">
        <p className="faint" data-t="phrase">Marque active : <b>Neva</b> · <Lien href="/studio/projets?toutes=1">voir toutes les marques</Lien></p>
        <button type="button" className="btn" data-t="voisin">Première carte</button>
      </div>,
    );
    const a = el('[data-t="phrase"] a');
    const zone = a.getBoundingClientRect();
    const voisin = el('[data-t="voisin"]').getBoundingClientRect();
    expect(zone.height, 'la zone garde sa taille').toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    expect(zone.bottom, `la zone (bas ${zone.bottom}) mord sur la carte (haut ${voisin.top})`).toBeLessThanOrEqual(voisin.top);
    // 115 + 15 = 130 · 3 px de trop · la ligne s'ouvre de 3 px (marge -12 au lieu de -15), le voisin s'écarte d'autant.
    expect([a.style.paddingBottom, a.style.marginBottom]).toEqual(['15px', '-12px']);
    expect(a.style.marginTop, 'le haut ne mord rien · la ligne ne bouge pas').toBe('-15px');
    basculer(false);
    expect(a.getAttribute('style') ?? '', 'la marge reculée reste au bureau').toBe('');
  });
});

describe('Spatial · cibles sous le zoom · ce que la coquille ne touche pas, ce qu’elle rend', () => {
  it('un lien SANS texte voisin, ou dont l’écran a réglé la boîte, reste intact', async () => {
    chemin = '/settings';
    await monter(
      <div className="view">
        <p data-t="seul"><Lien href="/support">support</Lien></p>
        <p data-t="regle">Un ticket au <Lien href="/support" style={{ paddingBottom: 2 }}>support</Lien> reste dans ton espace.</p>
      </div>,
    );
    expect(el('[data-t="seul"] a').getAttribute('style'), 'un lien seul n’est pas dans une phrase').toBeNull();
    expect(el('[data-t="regle"] a').getAttribute('style'), 'l’écran a réglé la boîte du lien').toBe('padding-bottom: 2px;');
  });

  it('un lien encore sans boîte (caché à l’insertion) n’est ni touché ni marqué · repris quand il revient', async () => {
    chemin = '/settings';
    await monter(<div className="view"><p data-t="cache">Écris au <Lien href="/support">guichet</Lien> pour la suite.</p></div>);
    const a = el('[data-t="cache"] a');
    expect(a.getAttribute('style'), 'rectangle vide · rien ne doit être posé').toBeNull();
    largeurs.guichet = 52;
    try {
      const p = a.parentElement!;
      await act(async () => { p.remove(); hote.querySelector('.view')!.appendChild(p); await Promise.resolve(); });
      expect([a.style.display, a.style.paddingTop], 'le lien n’a pas été repris · marqué alors qu’il n’avait pas de boîte').toEqual(['inline-block', '15px']);
    } finally { delete largeurs.guichet; }
  });

  it('au départ du téléphone · une valeur réécrite depuis par l’écran reste la sienne', async () => {
    await monter(<Veille />);
    const grille = [...hote.querySelectorAll<HTMLButtonElement>('button.chip')].find((b) => b.textContent === 'Grille')!;
    expect(grille.style.minHeight).toBe('49px');
    grille.style.minHeight = '60px'; // un nouveau rendu de l'écran
    basculer(false);
    expect(grille.style.minHeight, 'la coquille a écrasé la valeur de l’écran avec l’ancienne').toBe('60px');
  });
});

describe('Spatial · cibles sous le zoom · Jarvis', () => {
  const T0 = '2026-10-20T10:00:00.000Z';
  const ecranJarvis = () => (
    <Jarvis marque={{ id: 'b1', nom: 'Neva' }} conversations={[{ id: 'c1', titre: 'Plan de novembre', extrait: 'Semaine 1', majLe: T0 }, { id: null, titre: 'Fil principal', extrait: 'Ancien', majLe: T0 }]}
      iterations={null} measuredAds={0} kpi={encartKpiJarvis(null)} cout="Coût annoncé avant l’envoi." maintenant={T0} />
  );
  /** La géométrie du rond dans la feuille · `.jx{position:absolute;right:6px;…;width:24px}`. */
  const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
  const jxFeuille = CSS.match(/(?:^|\})\.jx\{([^}]*)\}/m)?.[1] ?? '';
  const pxFeuille = (prop: string) => Number(jxFeuille.match(new RegExp(`(?:^|;)${prop}:(\\d+)px`))?.[1] ?? NaN);

  it('« Renommer » une conversation · le rond de 24 px garde son dessin, sa zone fait 44 px centrée sur lui', async () => {
    chemin = '/jarvis';
    await monter(ecranJarvis());
    const jx = el('button.jx');
    expect(jx, 'geste « Renommer » absent').not.toBeNull();
    expect(jx.style.minHeight, 'le rond dessiné ne grandit pas').toBe('');
    const zone = jx.querySelector<HTMLElement>(':scope > [data-zone-tactile]');
    expect(zone, '« Renommer » sans zone tactile · 24 × 24 au téléphone').not.toBeNull();
    expect([zone!.style.width, zone!.style.height, zone!.style.position]).toEqual(['44px', '44px', 'absolute']);
    expect(zone!.getAttribute('aria-hidden')).toBe('true');
  });

  it('au téléphone, la zone de « Renommer » ne recoupe pas la conversation · colonne réservée, date visible, rond montré', async () => {
    chemin = '/jarvis';
    await monter(ecranJarvis());
    expect([pxFeuille('right'), pxFeuille('width')], '`.jx` a changé dans la feuille · relire la réserve').toEqual([6, 24]);
    const jx = el('button.jx');
    const ligne = jx.closest('.jit')!;
    const conversation = ligne.querySelector<HTMLElement>('button.jit-b')!;
    const zone = Number.parseFloat(jx.querySelector<HTMLElement>(':scope > [data-zone-tactile]')!.style.width);
    // Depuis le bord droit de la ligne · la zone s'étend jusqu'à right + width/2 + zone/2 ; la conversation s'arrête à sa marge droite.
    const bordZone = pxFeuille('right') + pxFeuille('width') / 2 + zone / 2;
    const finConversation = Number.parseFloat(conversation.style.marginRight) || 0;
    expect(finConversation, `la zone (jusqu’à ${bordZone} px du bord) recouvre la conversation (jusqu’à ${finConversation} px) · toucher la date ouvre « Renommer »`).toBeGreaterThanOrEqual(bordZone);
    expect(conversation.querySelector('.jw'), 'la date vit dans la conversation, hors de la zone').not.toBeNull();
    expect(jx.style.opacity, 'aucun survol au doigt · le rond resterait invisible').toBe('1');
    // Le fil principal n'a pas de « Renommer » · rien à réserver.
    const principal = [...hote.querySelectorAll<HTMLElement>('button.jit-b')].find((b) => b.textContent?.includes('Fil principal'))!;
    expect(principal.style.marginRight).toBe('');
    basculer(false);
    expect([conversation.style.marginRight, jx.style.opacity], 'au bureau, la maquette (révélé au survol)').toEqual(['', '']);
  });

  it('« Copier » sous une réponse (écran et tiroir) · 44 px de haut', async () => {
    chemin = '/jarvis';
    await monter(<div className="view"><div className="jm-a"><button type="button" className="jact" data-jdcopy="">Copier</button></div></div>);
    expect(el('button.jact').style.minHeight, '« Copier » à 25 px').toBe('44px');
  });
});
