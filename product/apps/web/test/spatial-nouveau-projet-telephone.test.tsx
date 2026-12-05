// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CIBLE_TACTILE_PX, MEDIA_ECRAN_COURT, MOT_SECABLE_MIN_LETTRES, entreesRail, entreesRailEspace, type EtatNouveauProjet } from '@tiktrends/core';

/**
 * « Nouveau projet » (`/studio/projets/nouveau`) au téléphone · relevé n° 2.
 * Sur `main` 6cb383ab, mesuré au banc (390 × 844, 360 × 740) ·
 *  · les quatre étapes (`nav.steps`) font 38 px de haut, sur 2 rangées
 *    (84 px) à 390, 3 rangées (130 px) à 360 · `.steps{flex-wrap:wrap}` ;
 *  · le titre se coupe en « Nou- / veau projet » · la maquette équilibre ses
 *    lignes (`text-wrap:balance`) et la césure coupait un mot qui tient ;
 *  · le choix de marque passe sous la barre « Annuler · Écrire le brief ».
 *
 * On MONTE le vrai écran dans la vraie coquille, téléphone simulé
 * (`matchMedia`) · les étapes forment UNE rangée qui défile (coquille ·
 * `sous-nav-defilante`), chacune à 44 px (coquille · `cibles-tactiles`),
 * l'étape en cours ramenée à l'écran ; le titre ne coupe plus un mot de moins
 * de 8 lettres. Au bureau, rien de tout cela.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('next/navigation', () => ({ usePathname: () => '/studio/projets/nouveau', useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn(), creerProjet: vi.fn() }));
vi.mock('../app/actions/studios/departs-assistant', () => ({ lireDepartAssistant: vi.fn(), listerDepartsAssistant: vi.fn(async () => ({ ok: true, choix: [] })) }));
vi.mock('../app/actions/studios/produit', () => ({ epinglerProduit: vi.fn(), lireProduitProjet: vi.fn(), importerPhotoProduit: vi.fn(), associerReference: vi.fn(), retirerReference: vi.fn(), trancherComposants: vi.fn() }));
vi.mock('../app/actions/studios/execution', () => ({ annulerJob: vi.fn() }));
vi.mock('../app/actions/studios/image', () => ({ lireParcoursImage: vi.fn(), compilerConsigneImage: vi.fn(), retenirConsigneImage: vi.fn(), demanderDevisImage: vi.fn(), approuverEtLancerImage: vi.fn() }));
vi.mock('../app/actions/studios/lot-formats', () => ({ preparerLotFormats: vi.fn() }));
vi.mock('../app/actions/studios/lot-images', () => ({ preparerLotImages: vi.fn(), approuverLotImages: vi.fn() }));
vi.mock('../app/actions/studios/variantes', () => ({ listerVariantes: vi.fn(), creerVariante: vi.fn() }));
vi.mock('../app/actions/studios/sources', () => ({ ajouterSourcesAuProjet: vi.fn(), lireProjetDetail: vi.fn(), preparerCreation: vi.fn(), proposerHypotheses: vi.fn() }));
vi.mock('../app/actions/studios/propositions', () => ({ inspecterProposition: vi.fn(), listerPropositions: vi.fn(), proposerBrief: vi.fn(), creerPropositionManuelle: vi.fn(), appliquerProposition: vi.fn(), rejeterProposition: vi.fn() }));

const { Coquille } = await import('../spatial/coquille/Coquille');
const { NouveauProjet } = await import('../spatial/vues/studios/NouveauProjet');
const { EnTete } = await import('../spatial/communs');
type Donnees = Parameters<typeof Coquille>[0]['donnees'];

const ouverts = new Set(['/studio/projets', '/veille', '/adsmap', '/assets', '/jarvis', '/brands', '/settings']);
const marque = { id: 'b1', nom: 'Neva' };
const DONNEES: Donnees = {
  entrees: entreesRail({ ouverts, marque }), espace: entreesRailEspace({ ouverts, marque }),
  marque: { ...marque, logoUrl: null, imageUrl: null }, marques: [{ id: 'b1', nom: 'Neva' }], peutGererMarques: true, admin: true,
  passer: null, railOuvert: false, espaceNom: 'GLX', nonLues: 0, deconnexion: async () => {},
  utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Fondateur' }, credits: { solde: 0, dotation: 0, illimite: true },
};
const etat: EtatNouveauProjet = { etat: 'pret', marque, libelle: 'Nouveau projet' };
const ecran = (
  <NouveauProjet sous="Studios · Neva" etat={etat} marques={[{ id: 'b1', nom: 'Neva', active: true }, { id: 'b2', nom: 'Vélo Urbain', active: false }]} ajouterMarque={null}
    initial={{ type: 'ads', titre: 'Projet · Neva', intention: '', etape: 'start' }}
    titresParDefaut={{ ads: 'Projet · Neva', image: 'Image', video: 'Vidéo', text: 'Textes' }} personas={[]} produits={[]}
    contexte={{ depart: null, references: [], notes: [], repris: [], retourVeille: null }} />
);

let telephone = true;
/** Téléphone en paysage (#1186 · `hauteur-courte`) · l'en-tête compact. */
let court = false;
window.matchMedia = ((q: string) => ({ matches: (q === '(max-width: 760px)' && telephone) || (q === MEDIA_ECRAN_COURT && telephone && court), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
let racine: Root | null = null;
let hote: HTMLElement;
const monter = async () => {
  hote = document.createElement('div'); document.body.appendChild(hote);
  await act(async () => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}>{ecran}</Coquille>); });
  await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
  return hote;
};
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; court = false; });

const etapes = (h: ParentNode) => h.querySelector<HTMLElement>('nav.steps');
/** Les mots du titre rendus dans un `<span>` sans césure (le résultat HTML, pas une propriété). */
const insecables = (h1: Element) => [...h1.querySelectorAll('span[data-insecable]')].map((x) => x.textContent);
const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');

describe('Nouveau projet · la cause, dans la feuille de la maquette', () => {
  it('les étapes passent à la ligne et font 38 px (7 + 7 de rembourrage, pastille de 22) ; le titre est équilibré', () => {
    expect(CSS, '`.steps` a changé · relire la rangée').toContain('.steps{display:flex;gap:8px;align-items:center;margin-bottom:20px;flex-wrap:wrap}');
    expect(CSS).toContain('.steps button{display:flex;align-items:center;gap:8px;padding:7px 14px 7px 8px;');
    expect(CSS).toContain('.steps button b{width:22px;height:22px;');
    expect(CSS, 'le titre n’est plus équilibré · relire la limite de césure').toContain('.top h1{margin:2px 0 0;font:600 30.5px/1.08 var(--sfd);letter-spacing:-.02em;text-wrap:balance}');
  });
});

describe('Nouveau projet au téléphone', () => {
  it('les étapes forment UNE rangée qui défile, d’étapes qui ne rétrécissent pas', async () => {
    const nav = etapes(await monter());
    expect(nav, 'les étapes ont quitté `nav.steps`').not.toBeNull();
    expect(nav!.style.flexWrap, 'les étapes passent encore à la ligne · 2 à 3 rangées au téléphone').toBe('nowrap');
    expect(nav!.style.overflowX, 'la rangée ne défile pas · les étapes sortiraient de l’écran').toBe('auto');
    for (const c of nav!.children) expect((c as HTMLElement).style.flexShrink, 'une étape se comprime et son libellé déborde').toBe('0');
  });

  it('chaque étape est une cible de 44 px', async () => {
    const bs = [...etapes(await monter())!.querySelectorAll('button')];
    expect(bs.length).toBe(4);
    for (const b of bs) expect(b.style.minHeight, `étape « ${b.textContent} » sous 44 px`).toBe(`${CIBLE_TACTILE_PX}px`);
  });

  it('l’étape en cours est celle que la rangée ramène à l’écran', async () => {
    const nav = etapes(await monter())!;
    const { SELECTEUR_ONGLET_ACTIF } = await import('@tiktrends/core');
    expect(nav.querySelector(SELECTEUR_ONGLET_ACTIF)?.textContent, 'la rangée ne sait pas quelle étape centrer').toBe('1Que créer ?');
  });

  it('avancer d’une étape par la barre d’action ramène la nouvelle étape au centre de la rangée', async () => {
    const h = await monter();
    const nav = etapes(h)!;
    const poses: number[] = [];
    // jsdom ne met rien en page · on espionne ce que la coquille écrit dans `scrollLeft` (le recentrage).
    Object.defineProperty(nav, 'scrollLeft', { configurable: true, get: () => 0, set: (v: number) => { poses.push(v); } });
    const bouton = document.querySelector<HTMLButtonElement>('[data-bouton="vers-brief"]');
    expect(bouton, 'la barre d’action n’offre plus « Écrire le brief »').not.toBeNull();
    await act(async () => { bouton!.click(); for (let i = 0; i < 4; i++) await Promise.resolve(); });
    expect(nav.getAttribute('data-etape')).toBe('brief');
    expect(nav.querySelector('[aria-current="step"]')?.textContent).toBe('2Brief');
    expect(poses.length, 'l’étape « Brief » devient l’étape en cours, mais la rangée ne la recentre pas').toBeGreaterThan(0);
  });

  it('le titre ne coupe plus un mot de moins de 8 lettres (« Nou- / veau projet »)', async () => {
    const h1 = (await monter()).querySelector<HTMLElement>('header.top h1')!;
    expect(h1.textContent).toBe('Nouveau projet');
    expect(h1.style.getPropertyValue('hyphens'), 'les mots longs ne se coupent plus du tout').toBe('auto');
    expect(insecables(h1), '« Nouveau » n’est pas protégé de la césure (Safari ignore `hyphenate-limit-chars`)').toEqual(['Nouveau', 'projet']);
    expect(h1.style.getPropertyValue('hyphenate-limit-chars'), 'le filet `hyphenate-limit-chars` a disparu').toBe(String(MOT_SECABLE_MIN_LETTRES));
  });
});

describe('Tout titre d’en-tête au téléphone · un mot court ne se coupe jamais, Safari compris (source commune `EnTete`)', () => {
  // Les titres où la césure a coupé un mot court au banc · « Nou- / veau projet » (390, 360), l'Accueil
  // « Bon- / jour Kevin » (360), « Bon- / jour Bo » (320). Plus un titre à mot long, qui garde sa césure.
  const TITRES = ['Nouveau projet', 'Bonjour Kevin', 'Bonjour Marie', 'Bonjour Bo', 'À décider', 'Rôles & droits', 'Apprentissages', 'Intelligence marché'];
  const lettres = (m: string) => [...m].filter((c) => /\p{L}/u.test(c)).length;
  for (const titre of TITRES) {
    it(`« ${titre} » · chaque mot de moins de ${MOT_SECABLE_MIN_LETTRES} lettres est rendu dans un \`<span>\` sans césure, les mots longs non`, async () => {
      hote = document.createElement('div'); document.body.appendChild(hote);
      await act(async () => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}><div className="view"><EnTete titre={titre} /></div></Coquille>); });
      const h1 = hote.querySelector<HTMLElement>('header.top h1')!;
      expect(h1.textContent, 'le titre rendu a changé de texte').toBe(titre);
      expect(h1.style.getPropertyValue('hyphens'), 'les titres longs ne se coupent plus (« Apprentissages » déborderait)').toBe('auto');
      const attendus = titre.split(/\s+/).filter((m) => { const n = lettres(m); return n > 0 && n < MOT_SECABLE_MIN_LETTRES; });
      expect(insecables(h1), `« ${titre} » · un mot court reste sécable (« Bon-jour », « Nou-veau » sur iPhone)`).toEqual(attendus);
      for (const sp of h1.querySelectorAll<HTMLElement>('span[data-insecable]')) expect(sp.style.getPropertyValue('hyphens'), `« ${sp.textContent} » enveloppé, mais sa césure n’est pas coupée`).toBe('manual');
    });
  }
});

describe('Titre d’en-tête en paysage (en-tête compact, #1186) · même règle', () => {
  it('« Bonjour Kevin » · en mode court aussi, chaque mot court est rendu sans césure', async () => {
    court = true;
    hote = document.createElement('div'); document.body.appendChild(hote);
    await act(async () => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}><div className="view"><EnTete titre="Bonjour Kevin" /></div></Coquille>); });
    const h1 = hote.querySelector<HTMLElement>('header.top h1')!;
    expect(h1.style.fontSize, 'l’en-tête compact n’est pas appliqué · le test ne voit pas le mode court').not.toBe('25px');
    expect(insecables(h1), 'en paysage, « Bonjour » et « Kevin » restent sécables').toEqual(['Bonjour', 'Kevin']);
  });
});

describe('Nouveau projet au bureau · la maquette, intacte', () => {
  it('aucun style sur la rangée, les étapes ni le titre', async () => {
    telephone = false;
    const h = await monter();
    const nav = etapes(h)!;
    expect(nav.getAttribute('style'), 'la rangée des étapes reçoit un style au bureau').toBeNull();
    for (const b of nav.querySelectorAll('button')) expect(b.getAttribute('style')).toBeNull();
    expect(h.querySelector('header.top h1')!.getAttribute('style')).toBeNull();
    expect(h.querySelector('header.top h1 span'), 'le titre du bureau reçoit des `<span>` (parité avec la maquette)').toBeNull();
  });
});
