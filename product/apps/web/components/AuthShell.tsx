import type { ReactNode, CSSProperties } from 'react';
import { AERO_CONNEXION, AERO_FEUILLE, CIBLE_TACTILE_MIN, teinte } from '@tiktrends/core';

/*
 * Coquille des écrans d'authentification (connexion, inscription, mot de passe
 * oublié, réinitialisation, invitation) · la DA Aero de l'outil, du verre
 * sombre dépoli posé sur le fond flouté de la coquille Spatial sans créa.
 *
 * Ces écrans chargent `globals.css`, jamais `spatial.css` (garde
 * `spatial-fondation`) · le décor est posé en style en ligne avec les valeurs
 * de la feuille, recopiées et mesurées au noyau (`AERO_FEUILLE`,
 * `AERO_CONNEXION`, garde `spatial-connexion-aero`).
 *
 * Mise en page · une rangée flexible de DEUX panneaux seulement (carte puis
 * pitch, chacun au plus `LARGEUR_CARTE`), bornée à `LARGEUR_MAX` et centrée. Elle ne peut pas créer de pistes
 * fantômes comme la grille `auto-fit` qu'elle remplace (3 pistes à 1610 px, 4
 * à 1920 px, qui poussaient le formulaire au bord droit · 1250 à 1630 px à
 * 1920). `row-reverse` + `wrap` · pitch à gauche et formulaire à droite tant
 * que les deux tiennent, formulaire EN HAUT quand ils s'empilent (téléphone),
 * et le formulaire reste le premier dans l'ordre du document (titre h1, focus).
 */

/** Largeur max de la carte formulaire · le formulaire d'origine (380) plus son rembourrage. */
export const LARGEUR_CARTE = 440;
/** L'écart entre les deux panneaux, à son maximum. */
const ECART = 48;
/** Largeur max de la composition · deux panneaux de la largeur de la carte et leur écart, jamais une page étirée. */
export const LARGEUR_MAX = 2 * LARGEUR_CARTE + ECART;

/** Les jetons de l'ancienne charte que lisent les pages, rebranchés sur le verre Aero (sombre quel que soit le thème). */
const JETONS_AERO = {
  '--ink': AERO_FEUILLE.texte,
  '--ink-2': AERO_FEUILLE.texte2,
  '--muted': AERO_CONNEXION.texte3,
  '--accent-strong': AERO_CONNEXION.accentTexte,
  '--ok': AERO_FEUILLE.bon,
  '--err': AERO_FEUILLE.mauvais,
  '--err-text': AERO_FEUILLE.mauvais,
  '--grad-accent': `linear-gradient(135deg, ${AERO_FEUILLE.accent}, ${AERO_FEUILLE.accent2})`,
  '--on-accent': AERO_FEUILLE.encre,
} as Record<string, string> as CSSProperties;

/**
 * Champ des écrans d'authentification · RÉSERVÉ aux enfants d'`AuthShell`. Ses
 * valeurs (bordure, fond, texte via `--ink`) sont celles du verre SOMBRE de la
 * coquille, mesurées sur lui · hors d'elle, sur un fond clair, le champ serait
 * illisible. Ne pas l'importer ailleurs.
 */
export const field: CSSProperties = {
  width: '100%', minHeight: CIBLE_TACTILE_MIN, padding: '11px 14px', borderRadius: 12,
  border: `1px solid ${AERO_CONNEXION.bordureChamp}`, background: AERO_CONNEXION.fondChamp, color: 'var(--ink)',
  // 16 px · sous 16, Safari iOS zoome la page au focus du champ, et elle déborde.
  fontSize: 16, fontFamily: 'inherit', outline: 'none',
};
/**
 * Bouton principal des écrans d'authentification · RÉSERVÉ aux enfants
 * d'`AuthShell` (fond sombre) · il lit `--grad-accent` et `--on-accent`
 * rebranchés par la coquille. Ne pas l'importer ailleurs.
 */
export const primaryBtn: CSSProperties = {
  marginTop: 4, minHeight: CIBLE_TACTILE_MIN, padding: '12px 18px', borderRadius: 999, border: 'none',
  background: 'var(--grad-accent)', color: 'var(--on-accent)', fontWeight: 600, fontSize: 15, fontFamily: 'inherit', cursor: 'pointer',
  boxShadow: `0 12px 26px -12px color-mix(in srgb, ${AERO_FEUILLE.accent} 90%, transparent)`,
};
/**
 * Un lien SEUL sur sa ligne (« Oublié ? », « ← Retour à la connexion ») · c'est
 * une cible qu'on vise au doigt, pas un lien dans une phrase. Recette N · ils
 * mesuraient 15 à 18 px de haut à 390 · la zone passe à 44 px sans changer la
 * taille du texte.
 */
export const lienSeul: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: CIBLE_TACTILE_MIN };

export function errorBox(msg: string) {
  return (
    <div style={{
      marginBottom: 14, padding: '10px 12px', borderRadius: 12,
      border: `1px solid ${teinte('err', .4)}`, background: teinte('err', .1),
      color: 'var(--err-text)', fontSize: 13,
    }}>{msg}</div>
  );
}

const racine: CSSProperties = {
  ...JETONS_AERO,
  position: 'relative', isolation: 'isolate', minHeight: '100vh', display: 'flex',
  padding: 'clamp(16px, 4vw, 48px)', background: AERO_FEUILLE.encre, color: AERO_FEUILLE.texte,
  colorScheme: 'dark', fontFamily: AERO_FEUILLE.police, fontSize: 14, lineHeight: 1.45,
  WebkitFontSmoothing: 'antialiased',
};
/** Le fond de la coquille Spatial sans créa · halos d'accent et voile (`.bg2`), fixé derrière tout. */
const fond: CSSProperties = { position: 'fixed', inset: 0, zIndex: -1, background: AERO_FEUILLE.halos, pointerEvents: 'none' };
/** `margin: auto` centre sans rogner · une composition plus haute que l'écran déborde vers le bas, jamais au-dessus. */
const rangee: CSSProperties = {
  margin: 'auto', width: '100%', maxWidth: LARGEUR_MAX, minWidth: 0,
  display: 'flex', flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'stretch', justifyContent: 'center',
  gap: `clamp(18px, 4vw, ${ECART}px)`,
};
const carte: CSSProperties = {
  flex: '1 1 340px', maxWidth: LARGEUR_CARTE, minWidth: 0,
  padding: 'clamp(22px, 5vw, 34px)', borderRadius: 30,
  background: AERO_CONNEXION.verreCarte, border: `1px solid ${AERO_FEUILLE.arete}`, boxShadow: AERO_FEUILLE.ombre,
  backdropFilter: AERO_FEUILLE.flou, WebkitBackdropFilter: AERO_FEUILLE.flou,
};
const pitch: CSSProperties = {
  flex: '1 1 340px', maxWidth: LARGEUR_CARTE, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18,
  padding: 'clamp(22px, 4vw, 36px)', borderRadius: 26,
  background: `linear-gradient(155deg, color-mix(in srgb, ${AERO_FEUILLE.accent} 16%, transparent), transparent 48%), ${AERO_CONNEXION.verrePitch}`,
  border: `1px solid ${AERO_FEUILLE.arete2}`,
};

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main style={racine}>
      <div aria-hidden="true" style={fond} />
      <div style={rangee}>
        {/* Panneau formulaire · premier dans le document (h1, ordre du clavier), à droite sur grand écran, en haut sur téléphone. */}
        <section style={carte}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
            {/* Le logo de l'outil · la pastille d'accent du favicon (`app/icon.svg`), le nom à côté. */}
            <img src="/icon.svg" alt="" width={34} height={34} style={{ display: 'block', borderRadius: 10 }} />
            <span style={{ fontFamily: AERO_FEUILLE.policeTitre, fontWeight: 700, fontSize: 18, letterSpacing: '-.01em' }}>TikTrends</span>
          </div>
          <h1 style={{ margin: 0, fontFamily: AERO_FEUILLE.policeTitre, fontSize: 28, fontWeight: 600, lineHeight: 1.1, letterSpacing: '-.02em', overflowWrap: 'anywhere' }}>{title}</h1>
          <p style={{ marginTop: 8, marginBottom: 22, color: 'var(--muted)', fontSize: 14, overflowWrap: 'anywhere' }}>{subtitle}</p>
          {children}
        </section>

        {/* Panneau de pitch · une tuile de verre de l'outil, à la hauteur de la carte quand ils sont côte à côte.
            L'accroche · le cap produit (créer des créatives winneuses, itérer par hypothèses), choisie le 03/12. */}
        <section style={pitch}>
          <div style={{ marginBlock: 'auto', display: 'grid', gap: 14 }}>
            <h2 style={{ margin: 0, fontFamily: AERO_FEUILLE.policeTitre, fontSize: 'clamp(26px, 3.4vw, 32px)', fontWeight: 600, lineHeight: 1.12, letterSpacing: '-.02em' }}>
              Des créatives <span style={{ color: 'var(--accent-strong)', whiteSpace: 'nowrap' }}>qui gagnent</span>, en statique comme en vidéo.
            </h2>
            <p style={{ color: 'var(--ink-2)', fontSize: 14, lineHeight: 1.6 }}>
              Chaque pub devient une hypothèse · Jarvis analyse les résultats, tu itères, tu gardes ce qui gagne.
            </p>
          </div>
          <p style={{ fontSize: 12, color: 'var(--muted)' }}>
            Hébergé en Europe · RGPD · souverain
          </p>
        </section>
      </div>
    </main>
  );
}
