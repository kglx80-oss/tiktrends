// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { annonceObservee, encartKpiJarvis, referenceSource } from '@tiktrends/core';
import type { InspoAd } from '@tiktrends/integrations';

/**
 * La lecture d'un fil Jarvis · recette du propriétaire (production, 1er décembre),
 * tiroir « Demander à Jarvis sur cette page » à 1440 :
 *  · la bulle de la question chevauchait la réponse (textes superposés) ;
 *  · la bulle montrait le JSON de la pub jointe (`{"reference":"meta:facebook_…"`) ;
 *  · la réponse montrait `**Produit**`, `**Style visuel**` tels quels.
 *
 * On REND le tiroir, l'écran Jarvis et Jarvis depuis la Veille avec un vrai fil
 * (la question telle que la Veille la prépare, `brouillonJarvisVeille`, et une
 * réponse en markdown) et on lit ce qui sort · le texte visible, les balises,
 * les styles qui décident de la hauteur de la bulle.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ chatThread: vi.fn(), creer: vi.fn(async () => ({ id: 'c1' })) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/jarvis', useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: h.chatThread, clearChatAction: vi.fn(), onboardingThreadAction: vi.fn(), clearOnboardingAction: vi.fn() }));
vi.mock('../app/actions/jarvis-conversations', () => ({ creerConversationAction: h.creer, renommerConversationAction: vi.fn() }));
vi.mock('../app/actions/jarvis-contexte', () => ({ contexteJarvisAction: vi.fn() }));
vi.mock('../app/actions/adsmap-draft', () => ({ draftConceptAction: vi.fn() }));
vi.mock('../app/actions/studios/sources', () => ({ preparerCreation: vi.fn() }));
vi.mock('../app/actions/jarvis-veille-studio', () => ({ creerStudioDepuisJarvis: vi.fn() }));

const { VueTiroirJarvis } = await import('../spatial/coquille/TiroirJarvis');
const { Jarvis } = await import('../spatial/vues/jarvis/Jarvis');
const { JarvisVeille } = await import('../spatial/vues/jarvis/JarvisVeille');
const { FournisseurSpatial } = await import('../spatial/coquille/contexte');
const { brouillonJarvisVeille } = await import('../lib/veille-jarvis');

/** La question telle que la Veille la prépare · c'est elle qui est stockée et envoyée au modèle. */
const ad = { id: 'pub1', platform: 'meta', advertiserName: 'Typology', body: 'Une routine visage en trois gestes, sans parfum.', mediaType: 'video' } as InspoAd;
const source = referenceSource({ type: 'veille_ad', annonce: annonceObservee(ad)!, savedAdId: null, portee: { workspaceId: 'w', brandId: null }, observeLe: new Date('2026-10-20'), format: null, retourVeille: null });
const QUESTION = brouillonJarvisVeille('hypothese', source, 'Neva');
const REPONSE = 'Voici ce que je retiens.\n\n**Produit** · le flacon au centre.\n\n**Style visuel** · lumière douce.\n\n- garder la composition\n- remplacer le produit';

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
/** Les déclarations d'une règle de la feuille (sélecteur exact, première occurrence). */
const regle = (selecteur: string) => CSS.match(new RegExp(`(?:^|[}\\s])${selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`, 'm'))?.[1] ?? '';

/** Ce qui se lit à l'écran · le texte des éléments, sans les attributs. */
const texteVisible = (racine: Element) => racine.textContent ?? '';
const dom = (html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content as unknown as Element; };

/**
 * Les trois constats, sur un fil rendu · `fil` est le conteneur qui défile
 * (`.jdb` au tiroir, `.jmsgs` sur les écrans Jarvis).
 */
function verifierFil(fil: Element) {
  // 1 · aucun JSON visible, la pub jointe est dite en clair.
  expect(fil.textContent).toContain('Ma marque cible : Neva.');
  expect(texteVisible(fil), 'la bulle montre du JSON brut').not.toContain('{"');
  expect(texteVisible(fil)).not.toContain('"reference"');
  const joint = fil.querySelector('.jm.me [data-joint]');
  expect(joint?.querySelector('summary')?.textContent, 'la pub jointe n’a pas de libellé lisible').toBe('Pub · Typology');

  // 2 · le markdown est rendu · des balises, plus d'astérisques.
  const reponse = [...fil.querySelectorAll('.jm:not(.me) .jb')].at(-1)!;
  expect(texteVisible(reponse), 'le markdown de la réponse n’est pas rendu').not.toContain('**');
  expect([...reponse.querySelectorAll('strong')].map((s) => s.textContent)).toEqual(['Produit', 'Style visuel']);
  expect([...reponse.querySelectorAll('ul > li')].map((s) => s.textContent)).toEqual(['garder la composition', 'remplacer le produit']);

  // 3 · des blocs empilés · chaque message est un enfant direct du fil, aucun ne sort du flux.
  const messages = [...fil.querySelectorAll('.jm')];
  expect(messages.length).toBeGreaterThanOrEqual(2);
  for (const m of messages) expect(m.parentElement, 'un message n’est pas un bloc du fil').toBe(fil);
  for (const e of [fil, ...fil.querySelectorAll('*')]) expect((e as HTMLElement).style.position, 'un contenu du fil est positionné hors du flux').not.toMatch(/absolute|fixed/);
  // … et la bulle de la question tient la hauteur de son contenu · la feuille donne
  // `height:38px` à `.me` (l'avatar de l'en-tête), qui s'applique aussi à `.jm.me`.
  const question = fil.querySelector('.jm.me') as HTMLElement;
  expect(question.style.height, 'la bulle de la question garde la hauteur fixe de `.me` · la réponse la recouvre').toBe('auto');
}

describe('la feuille de la maquette · ce que la bulle doit neutraliser (si elle change, la garde le dit)', () => {
  it('`.me` (avatar) fixe une hauteur · aucune règle des messages ne sort du flux', () => {
    expect(regle('.me')).toMatch(/(?:^|;)height:38px/);
    for (const sel of ['.jm', '.jm.me', '.jm .jb', '.jm.me .jb', '.jdraw .jm', '.jdraw .jm.me', '.jdb', '.jmsgs']) {
      expect(regle(sel), `règle ${sel} absente`).not.toBe('');
      expect(regle(sel)).not.toMatch(/position:(absolute|fixed)/);
    }
  });
});

describe('le tiroir Jarvis · la recette du 1er décembre', () => {
  const rien = () => {};
  const rendu = (tours: Array<{ id: string; moi: boolean; texte: string }>, partiel: string | null = null) => renderToStaticMarkup(
    <aside id="jdraw" className="jdraw glass" aria-label="Jarvis">
      <VueTiroirJarvis sousTitre="Conversation · Neva" creer={null} tours={tours} partiel={partiel} statut={null} erreur={null}
        suggestions={[]} saisie="" enCours={false} onSaisie={rien} onEnvoyer={rien} onSuggestion={rien} onCopier={rien} onCreer={rien} onFermer={rien} />
    </aside>,
  );

  it('question de la Veille + réponse en markdown · ni JSON, ni astérisques, deux blocs empilés', () => {
    expect(QUESTION).toContain('{"reference"'); // le fil stocké porte bien le JSON · seul l'affichage change
    verifierFil(dom(rendu([{ id: '1', moi: true, texte: QUESTION }, { id: '2', moi: false, texte: REPONSE }])).querySelector('.jdb')!);
  });

  it('la réponse en cours est rendue de même ; du HTML dans une réponse reste du texte', () => {
    const r = dom(rendu([{ id: '1', moi: true, texte: 'q' }], '**Produit** <img src=x onerror=alert(1)>'));
    const bulle = r.querySelector('.jdb .jm:not(.me) .jb')!;
    expect(bulle.querySelector('strong')?.textContent).toBe('Produit');
    expect(bulle.querySelector('img'), 'du HTML du modèle a été injecté').toBeNull();
    expect(bulle.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('le tiroir · rien ne disparaît de l’écran (relecture sécurité #1149)', () => {
  const rien = () => {};
  const rendu = (tours: Array<{ id: string; moi: boolean; texte: string }>) => dom(renderToStaticMarkup(
    <aside id="jdraw" className="jdraw glass" aria-label="Jarvis">
      <VueTiroirJarvis sousTitre="Conversation · Neva" creer={null} tours={tours} partiel={null} statut={null} erreur={null}
        suggestions={[]} saisie="" enCours={false} onSaisie={rien} onEnvoyer={rien} onSuggestion={rien} onCopier={rien} onCreer={rien} onFermer={rien} />
    </aside>,
  ));

  it('une réponse faite d’un filet seul · la bulle montre le texte, jamais vide', () => {
    const bulle = rendu([{ id: '1', moi: false, texte: '---' }]).querySelector('.jdb .jm:not(.me) .jb')!;
    expect(bulle.textContent, 'la bulle de Jarvis est vide').toBe('---');
  });

  it('du texte écrit après la pub · visible dans la bulle ; la pub sans texte publicitaire reste dépliable', () => {
    const r = rendu([{ id: '1', moi: true, texte: `Demande.\n\n${JSON.stringify({ reference: 'x', annonceur: 'Typology' })}\nEt garde le ton sobre.` }]);
    const bulle = r.querySelector('.jm.me .jb')!;
    expect(bulle.textContent).toContain('Et garde le ton sobre.');
    expect(bulle.querySelector('[data-joint] summary')?.textContent).toBe('Pub · Typology');
    expect(bulle.querySelector('[data-joint] > span')?.textContent, 'la pièce jointe se déplie sur du vide').toContain('"reference":"x"');
  });
});

/* ───────────────────────── l'écran Jarvis et Jarvis depuis la Veille ───────────────────────── */

const T0 = '2026-10-20T10:00:00.000Z';
const CTX = { utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Propriétaire' }, credits: { solde: 10, dotation: 20, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {} };
const fil = { thread: { turns: [{ id: 't0', at: T0, role: 'user', content: QUESTION }, { id: 't1', at: T0, role: 'assistant', content: REPONSE }], starters: [], measuredAds: 0, brandName: 'Neva', contexte: {}, sources: {}, conversationId: 'c1', conversations: [{ id: 'c1', titre: 'Cloner', majLe: T0 }] } };

let el: HTMLDivElement; let root: Root;
async function monter(n: React.ReactNode) {
  el = document.createElement('div'); document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => { root.render(<FournisseurSpatial value={CTX as never}>{n}</FournisseurSpatial>); });
}
afterEach(() => { root?.unmount(); el?.remove(); h.chatThread.mockReset(); vi.restoreAllMocks(); });

describe('le même défaut ailleurs · le même composant', () => {
  it('écran Jarvis · le fil ouvert', async () => {
    h.chatThread.mockResolvedValue(fil);
    await monter(<Jarvis marque={{ id: 'b1', nom: 'Neva' }} conversations={[{ id: 'c1', titre: 'Cloner', extrait: '', majLe: T0 }]} iterations={null} measuredAds={0} kpi={encartKpiJarvis(null)} cout="Coût annoncé." maintenant={T0} />);
    await act(async () => { (el.querySelector('#jarchlist .jit-b') as HTMLButtonElement).click(); });
    verifierFil(el.querySelector('#convo')!);
    expect(el.querySelector('#convo .jm.me > small')?.textContent, 'l’heure de la question a disparu').toMatch(/\d\d:\d\d/);
  });

  it('Jarvis depuis la Veille · le fil relu après l’envoi', async () => {
    h.chatThread.mockResolvedValue(fil);
    const corps = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(REPONSE)); c.close(); } });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(corps, { status: 200 }));
    await monter(<JarvisVeille action="cloner" libelleAction="Cloner pour ma marque" params={{ action: 'cloner', ref: 'src1' }} marque={{ id: 'b1', nom: 'Neva' }}
      source={{ annonceur: 'Typology', extrait: 'Une routine.' }} brouillon={QUESTION} cout="Coût annoncé." retour="/veille" />);
    await act(async () => { (el.querySelector('form.jcomp') as HTMLFormElement).requestSubmit(); });
    verifierFil(el.querySelector('.jmsgs')!);
  });
});
