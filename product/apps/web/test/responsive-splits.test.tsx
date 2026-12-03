import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthShell } from '../components/AuthShell';

/**
 * Des écrans en SPLIT 2 colonnes ne s'effondraient jamais · connexion/inscription
 * (50/50), onboarding, assistant de marque (barre d'étapes + contenu), lots
 * Adsmap (contenu + rail 320px). Sur téléphone une colonne mangeait l'écran.
 * On empile : AuthShell (composant serveur pur) via une rangée flexible de deux
 * panneaux qui passe à la ligne (elle remplace l'astuce auto-fit bornée, qui
 * créait des pistes fantômes et poussait le formulaire au bord droit des grands
 * écrans · `connexion-aero-rendu.test.tsx`) ; les trois autres (clients)
 * basculent en 1 colonne via useIsMobile.
 */

describe('Splits 2 colonnes · ils s’empilent en mobile', () => {
  it('AuthShell (connexion) · la grille s’effondre sans jamais déborder (rendu)', () => {
    const out = renderToStaticMarkup(<AuthShell title="Connexion" subtitle="s">c</AuthShell>);
    expect(out, 'le 50/50 figé subsiste · il ne s’empile pas').not.toContain('minmax(0,1fr) minmax(0,1fr)');
    expect(out, 'les deux panneaux ne passent pas à la ligne · ils ne s’empilent pas')
      .toContain('flex-direction:row-reverse;flex-wrap:wrap');
  });

  // L'accueil V5 (`OnboardingWizard`) est retiré · le parcours Spatial suit la feuille de la maquette.
  // Vague 3 · `BrandWizard` (parcours V5 de création) est retiré avec la liste V5 des marques.
});
