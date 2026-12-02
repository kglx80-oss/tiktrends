// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { encartKpiJarvis } from '@tiktrends/core';

/**
 * Jarvis · la colonne des archives au bureau (recette du propriétaire #15, à
 * 1440 en production) · « les derniers éléments de l'historique sont masqués
 * par l'en-tête de la section suivante ».
 *
 * Cause, mesurée au banc (1440×900) · la feuille de la maquette (figée) fixe la
 * hauteur de la colonne sur celle du fil (`.jws>.jarch{height:100%}`), la rogne
 * (`.jarch{overflow:hidden}`) et laisse chaque liste rétrécir sous son contenu
 * (`.jarch .jlist{min-height:0}`, `.jlist{overflow-y:auto}`, la dernière
 * plafonnée à `max-height:34%`) · les quatre listes deviennent quatre boîtes
 * qui défilent chacune, coupées au milieu d'une ligne, l'en-tête suivant collé
 * dessous · 8 lignes entières sur 15 (Conversations 1/2, Dernières itérations
 * 2/4, Projets 3/5, Contexte 2/4). Ni hauteur fixe d'un élément, ni sticky, ni
 * marge négative · un rétrécissement flex sous `overflow:hidden`.
 *
 * Le correctif, en ligne · la colonne défile d'un seul tenant, chaque liste
 * garde sa hauteur. On REND l'écran et on lit ce qui en sort · les styles que
 * la feuille ne peut pas battre (aucun `!important` sur ces propriétés).
 */

vi.mock('next/navigation', () => ({ usePathname: () => '/jarvis', useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock('../app/actions/jarvis-chat', () => ({ chatThreadAction: vi.fn(), clearChatAction: vi.fn(), onboardingThreadAction: vi.fn(), clearOnboardingAction: vi.fn() }));
vi.mock('../app/actions/jarvis-conversations', () => ({ creerConversationAction: vi.fn(), renommerConversationAction: vi.fn() }));
vi.mock('../app/actions/adsmap-draft', () => ({ draftConceptAction: vi.fn() }));

const { Jarvis } = await import('../spatial/vues/jarvis/Jarvis');
const { FournisseurSpatial } = await import('../spatial/coquille/contexte');

const CSS = readFileSync(join(__dirname, '..', 'spatial', 'spatial.css'), 'utf8');
/** Les déclarations de toutes les règles au sélecteur EXACT, dans l'ordre de la feuille. */
const regles = (selecteur: string) => [...CSS.matchAll(new RegExp(`(?:^|[}\\s])${selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`, 'gm'))].map((m) => m[1]!);

const T0 = '2026-12-01T10:00:00.000Z';
const CTX = { utilisateur: { nom: 'Kevin', initiales: 'K', email: 'k@x.fr', role: 'Propriétaire' }, credits: { solde: 10, dotation: 20, illimite: false }, nonLues: 0, ouvrirPalette: () => {}, basculer: () => {}, toast: () => {} };

function ecran() {
  const html = renderToStaticMarkup(
    <FournisseurSpatial value={CTX as never}>
      <Jarvis
        marque={{ id: 'b1', nom: 'Maison Solène' }}
        conversations={[{ id: 'c1', titre: 'Pourquoi le lot 1 a gagné ?', extrait: 'La v2', majLe: T0 }, { id: 'c2', titre: 'Une conversation au titre très long', extrait: 'x', majLe: T0 }]}
        iterations={[1, 2, 3, 4].map((n) => ({ id: `l${n}`, titre: `Lot #${n}`, pastille: { classe: 'w' as const, libelle: 'En production' }, quand: 'il y a 1 j', href: `/adsmap/lots/l${n}` }))}
        annexes={{ projets: [1, 2, 3, 4, 5].map((n) => ({ id: `p${n}`, titre: `Projet ${n}`, href: `/studio/projets/p${n}` })), completude: { score: 75, faits: 9, total: 12, ficheHref: '/brands/b1' } }}
        measuredAds={0} kpi={encartKpiJarvis(null)} cout="Coût annoncé." maintenant={T0}
      />
    </FournisseurSpatial>,
  );
  document.body.innerHTML = html;
  return document.querySelector('aside.jarch') as HTMLElement;
}

describe('Jarvis · la colonne des archives ne coupe plus ses listes (recette #15)', () => {
  it('la cause est toujours dans la feuille · colonne rognée, listes qui rétrécissent et défilent chacune', () => {
    // Si la feuille change, la garde le dit · le correctif en ligne n'a peut-être plus lieu d'être.
    expect(regles('.jarch')[0], '.jarch ne rogne plus · relire la cause').toMatch(/overflow:hidden/);
    expect(regles('.jws>.jarch').join(';'), 'la colonne n’a plus la hauteur du fil').toMatch(/height:100%/);
    expect(regles('.jarch .jlist').join(';'), 'les listes ne rétrécissent plus').toMatch(/min-height:0/);
    expect(regles('.jlist')[0], 'les listes ne défilent plus seules').toMatch(/overflow-y:auto/);
    expect(regles('.jarch .jlist:last-of-type').join(';'), 'la dernière liste n’est plus plafonnée').toMatch(/max-height:34%/);
    // Un style en ligne bat la feuille · sauf `!important`, qu'aucune de ces règles ne porte sur ces propriétés.
    const fautives = [...CSS.matchAll(/[^{}]*\.j(?:arch|list)[^{}]*\{([^}]*)\}/g)].flatMap((m) => m[1]!.split(';')).filter((d) => /^(overflow|overflow-y|flex|flex-shrink|max-height)\s*:.*!important/.test(d.trim()));
    expect(fautives, 'la feuille impose ces propriétés en !important · le style en ligne ne la bat plus').toEqual([]);
  });

  it('la colonne défile d’un seul tenant · aucune liste ne rétrécit ni n’est plafonnée', () => {
    const colonne = ecran();
    expect(colonne.style.overflowY, 'la colonne reste rognée · ce qui dépasse est perdu').toBe('auto');
    const listes = [...colonne.querySelectorAll(':scope > .jlist')] as HTMLElement[];
    // Les quatre sections · une liste oubliée est celle qui se fait couper.
    expect(listes.map((l) => (l.previousElementSibling as HTMLElement).textContent)).toEqual(['Conversations', 'Dernières itérations', 'Projets', 'Contexte']);
    for (const l of listes) {
      const nom = (l.previousElementSibling as HTMLElement).textContent;
      expect(l.style.flexShrink, `« ${nom} » rétrécit encore sous son contenu · ses dernières lignes passent sous l’en-tête suivant`).toBe('0');
      expect(l.style.maxHeight, `« ${nom} » reste plafonnée par la feuille`).toBe('none');
    }
    // Les lignes sont toutes là, dans leurs listes.
    expect(listes.map((l) => l.children.length)).toEqual([2, 4, 5, 4]);
  });

  it('le libellé est « Dernières itérations », accordé', () => {
    const colonne = ecran();
    const groupes = [...colonne.querySelectorAll('.jgrp')].map((g) => g.textContent);
    expect(groupes).toContain('Dernières itérations');
    expect(colonne.textContent, 'faute d’accord · « itérations » est féminin').not.toMatch(/Derniers itérations/);
  });
});
