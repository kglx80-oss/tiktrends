// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CIBLE_TACTILE_PX, PASTILLE_REGLE, PRIMITIVES_TACTILES, ZOOM_VUE_SECTION, cibleSousZoom, entreesRail, entreesRailEspace, messagesListeMarques } from '@tiktrends/core';

/**
 * Les cibles tactiles restées sous 44 px · relevé n° 2, G9, re-mesuré au banc
 * en comptant les zones déjà étendues (main 6cb383ab, 390 × 844 et 360 × 740) ·
 *  · « … » d'une carte de fichier (`/assets`) · 27 × 27 ;
 *  · le site d'une marque (`/brands`) · 185 × 13 (et 301 × 28 sur deux lignes) ;
 *  · « Retirer cette règle » (`/brands/[id]/regles`) · 16 × 16 ;
 *  · les étapes de « Nouvelle itération » (`/studio/iterer`) · 42 px ;
 *  · « Ajouter une hypothèse » (`/adsmap/boucle`) · 188 × 36.
 *
 * On MONTE dans la vraie coquille, téléphone simulé (`matchMedia`), et on lit
 * la boîte que chaque cible reçoit · taille posée, zone invisible, ou zone
 * étendue par rembourrage. Au bureau, rien de tout cela.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('@tiktrends/db', () => ({ db: undefined, schema: {} }));
let chemin = '/assets';
vi.mock('next/navigation', () => ({ usePathname: () => chemin, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('../app/actions/brands', () => ({ setActiveBrand: vi.fn() }));
vi.mock('../app/actions/notifications', () => ({ fetchNotifications: vi.fn(), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
vi.mock('../app/actions/studios/projets', () => ({ listerProjets: vi.fn() }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn() }));

const { Coquille } = await import('../spatial/coquille/Coquille');
const { MenuFichier } = await import('../spatial/vues/bibliotheque/menu-fichier');
const { ReglesMarque } = await import('../spatial/vues/marque/regles-client');
const { ListeMarques } = await import('../spatial/vues/marque/ListeMarques');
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
window.matchMedia = ((q: string) => ({ matches: q === '(max-width: 760px)' && telephone, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
let racine: Root | null = null;
let hote: HTMLElement;
const monter = async (contenu: ReactNode, ici: string) => {
  chemin = ici;
  hote = document.createElement('div'); document.body.appendChild(hote);
  await act(async () => { racine = createRoot(hote); racine.render(<Coquille donnees={DONNEES}><div className="view">{contenu}</div></Coquille>); });
  return hote;
};
afterEach(() => { act(() => racine?.unmount()); racine = null; hote?.remove(); telephone = true; delete document.body.dataset.sec; });
const px = (v: string) => Number.parseFloat(v) || 0;

const menu = (
  <div className="dcard" style={{ position: 'relative' }}>
    <MenuFichier nom="Avant-après cliente.jpg" entrees={[]} destinations={[]} ouvert={false} basculer={() => {}} agir={() => {}} occupe={false} variante="grille" />
  </div>
);
const regles = <ReglesMarque texte={'Interdit : promettre un résultat en 7 jours'} enregistrer={async () => ({ ok: true })} raison={null} jarvis={null} sources={{ lignes: [], manquantes: null }} />;
const marques = (
  <ListeMarques marques={[{ id: 'b1', nom: 'Maison Solène', initiale: 'M', ligne: 'Cosmétique · maison-solene.example', domaine: 'maison-solene.example', active: true, comptes: { pub: 0, scenarios: 0, personas: 0, concurrents: 0 } }]}
    retours={messagesListeMarques()} choisir={async () => {}} supprimer={async () => {}} />
);
/** Les primitives telles qu'« Itérer » et la Boucle les écrivent (`ol.itsteps > li > button`, `button.bladd`). */
const iterer = <ol className="itsteps" aria-label="Étapes"><li><button type="button" className="on" disabled aria-current="step"><b>1</b><span>La pub</span></button></li><li><button type="button" disabled><b>2</b><span>Ce qu’on change</span></button></li></ol>;
const boucle = <button type="button" className="bladd">Ajouter une hypothèse</button>;

describe('Cibles restantes · les écrans écrivent bien les primitives couvertes', () => {
  const lire = (f: string) => readFileSync(join(__dirname, '..', 'spatial', 'vues', f), 'utf8');
  it('« Itérer » rend ses étapes en `ol.itsteps > li > button`, la Boucle son ajout en `.bladd`', () => {
    expect(lire('studios/Iterer.tsx'), 'les étapes d’« Itérer » ont quitté `.itsteps button` · la primitive ne les couvre plus').toMatch(/<ol className="itsteps"[^>]*>\s*\{ETAPES_ITERATION_SPATIALE\.map\([^)]*\) => \(\s*<li key=\{t\}><button type="button"/);
    expect(lire('resultats/Boucle.tsx'), '« Ajouter une hypothèse » a quitté `.bladd`').toContain('<BoutonVers className="bladd" href={p.ajouter}>');
  });
});

describe('Cibles restantes au téléphone', () => {
  it('« … » d’une carte de fichier · son rond de 28 px garde son dessin, une zone invisible de 47 px (44 à l’écran sous le zoom 0,95) le centre', async () => {
    const b = (await monter(menu, '/assets')).querySelector<HTMLElement>('button.dstar')!;
    expect(document.body.dataset.sec).toBe('bibliotheque');
    const z = b.querySelector<HTMLElement>(':scope > [data-zone-tactile]');
    expect(z, '« … » n’a pas de zone tactile · 27 × 27 à l’écran').not.toBeNull();
    const cible = cibleSousZoom(ZOOM_VUE_SECTION.bibliotheque);
    expect([z!.style.width, z!.style.height], 'zone de « … »').toEqual([`${cible}px`, `${cible}px`]);
    expect(px(z!.style.width) * ZOOM_VUE_SECTION.bibliotheque!).toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    expect(b.style.width, 'le rond change de taille (dessin cassé)').toBe('');
  });

  it('« Retirer cette règle » · une zone de 44 px centrée sur la croix, qui ne mord pas sur le texte de la règle', async () => {
    const b = (await monter(regles, '/brands/b1/regles')).querySelector<HTMLElement>('[aria-label="Retirer cette règle"]')!;
    const z = b.querySelector<HTMLElement>(':scope > [data-zone-tactile]');
    expect(z, '« Retirer » n’a pas de zone tactile · 16 × 16').not.toBeNull();
    expect([z!.style.position, z!.style.width, z!.style.height]).toEqual(['absolute', `${CIBLE_TACTILE_PX}px`, `${CIBLE_TACTILE_PX}px`]);
    expect(b.style.position, 'la zone se poserait sur la pastille entière').toBe('relative');
    const ecart = px(b.parentElement!.style.gap) + px(b.style.marginLeft);
    expect(ecart, 'la zone (14 px autour de la croix) déborde sur le texte · un doigt sur la règle la retirerait').toBeGreaterThanOrEqual((CIBLE_TACTILE_PX - PASTILLE_REGLE.croix) / 2);
    // Deux rangées de pastilles · la zone déborde de (44 − 26) / 2 = 9 px au-dessus et au-dessous de sa pastille.
    const rangee = b.parentElement!.parentElement!;
    const deborde = (CIBLE_TACTILE_PX - PASTILLE_REGLE.hauteur) / 2;
    const ecartRangees = px(rangee.style.rowGap || rangee.style.gap);
    expect(2 * deborde, `les zones de deux rangées voisines se chevauchent de ${2 * deborde - ecartRangees} px · toucher le bord retire la règle d’à côté`).toBeLessThanOrEqual(ecartRangees);
  });

  it('le site d’une marque · seul dans sa ligne, sa zone s’étend à 44 px de haut sans déplacer la carte', async () => {
    const a = (await monter(marques, '/brands')).querySelector<HTMLElement>('a[data-site]')!;
    expect(a, 'le site n’est plus un lien étendu (`a[data-site]`) · 185 × 13').not.toBeNull();
    expect(a.getAttribute('href')).toBe('https://maison-solene.example');
    expect(a.style.display).toBe('inline-block');
    expect(a.style.position, 'le `small` des compteurs, qui suit dans la grille, mange la zone du lien (≈ 37 px utiles)').toBe('relative');
    const v = px(a.style.paddingTop);
    expect(13 + 2 * v, 'lien de 13 px de haut · zone sous 44 px').toBeGreaterThanOrEqual(CIBLE_TACTILE_PX);
    expect([a.style.paddingBottom, a.style.marginTop, a.style.marginBottom], 'la zone pousserait les lignes de la carte').toEqual([`${v}px`, `-${v}px`, `-${v}px`]);
  });

  it('les étapes d’« Itérer » et « Ajouter une hypothèse » reçoivent la cible (Résultats · 47 px sous le zoom 0,95)', async () => {
    for (const b of (await monter(iterer, '/studio/iterer')).querySelectorAll<HTMLElement>('.itsteps button')) expect(b.style.minHeight, 'étape d’« Itérer » sous 44 px').toBe(`${CIBLE_TACTILE_PX}px`);
    act(() => racine?.unmount()); hote.remove();
    const b = (await monter(boucle, '/adsmap/boucle')).querySelector<HTMLElement>('.bladd')!;
    expect(b.style.minHeight, '« Ajouter une hypothèse » sous 44 px à l’écran').toBe(`${cibleSousZoom(ZOOM_VUE_SECTION.resultats)}px`);
    expect(PRIMITIVES_TACTILES.filter((p) => ['.itsteps button', '.bladd'].includes(p.selecteur)).map((p) => p.mode)).toEqual(['agrandir', 'agrandir']);
  });
});

describe('Cibles restantes au bureau · rien ne change', () => {
  it('ni zone, ni taille, ni rembourrage posés', async () => {
    telephone = false;
    let h = await monter(<>{menu}{iterer}{boucle}</>, '/assets');
    expect(h.querySelector('button.dstar > [data-zone-tactile]')!.getAttribute('style'), 'la zone de « … » reçoit une taille au bureau').toBeNull();
    for (const b of h.querySelectorAll('.itsteps button, .bladd')) expect(b.getAttribute('style')).toBeNull();
    act(() => racine?.unmount()); hote.remove();
    h = await monter(<>{regles}{marques}</>, '/brands');
    const r = h.querySelector<HTMLElement>('[aria-label="Retirer cette règle"]')!;
    expect(r.querySelector('[data-zone-tactile]'), 'la zone de « Retirer » existe au bureau').toBeNull();
    expect([r.style.position, r.style.marginLeft]).toEqual(['', '']);
    expect(r.parentElement!.parentElement!.style.rowGap, 'l’écart des rangées de pastilles change au bureau').toBe('');
    expect(h.querySelector('a[data-site]')!.getAttribute('style'), 'le lien du site reçoit un style au bureau').toBeNull();
  });
});
