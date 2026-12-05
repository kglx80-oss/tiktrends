import type { Metadata } from 'next';
import Link from 'next/link';
import { pageIntrouvable } from '@tiktrends/core';
import { getSession } from '../lib/auth';
import { AuthShell, primaryBtn } from '../components/AuthShell';

export const metadata: Metadata = { title: 'Page introuvable', robots: { index: false } };

/**
 * La session, lue sans jamais faire tomber la page · base indisponible ou
 * jeton illisible, la 404 reste une 404 (lien vers la connexion) au lieu de
 * devenir une 500 servie par la page d'erreur anglaise de Next.
 */
async function connecte(): Promise<boolean> {
  try { return !!(await getSession()); } catch { return false; }
}

/**
 * La page introuvable HORS coquille · une adresse qu'aucune page ne sert
 * (règle et textes · `pageIntrouvable`, noyau). La DA Aero des écrans de
 * connexion, en français, avec un retour qui suit la session (l'Accueil, ou la
 * connexion). Un écran porté qui ne trouve pas sa donnée a la sienne, dans la
 * coquille (`app/(spatial)/sp/not-found.tsx`).
 *
 * Le layout racine ne charge aucune feuille (garde `spatial-fondation`) · tout
 * est en ligne. Le `<body>` garde donc sa marge par défaut du navigateur · la
 * page se pose en `fixed` sur tout l'écran pour ne jamais la laisser voir.
 */
export default async function Introuvable() {
  const p = pageIntrouvable(await connecte());
  return (
    <div style={{ position: 'fixed', inset: 0, overflowY: 'auto' }}>
      <AuthShell title={p.titre} subtitle={p.texte}>
        {/* `border-box` · sans `globals.css`, le navigateur compte le rembourrage EN PLUS de la largeur · le bouton sortait de la carte (banc, 390 et 1440). */}
        <Link href={p.lien.href} data-retour="" style={{ ...primaryBtn, marginTop: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '100%', boxSizing: 'border-box', textDecoration: 'none' }}>{p.lien.libelle}</Link>
      </AuthShell>
    </div>
  );
}
