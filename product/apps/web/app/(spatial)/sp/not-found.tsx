import { pageIntrouvable } from '@tiktrends/core';
import { Lien, Vue } from '../../../spatial/communs/base';

/**
 * La page introuvable DANS la coquille · un écran porté qui ne trouve pas sa
 * donnée (`notFound()` · marque, ticket, lot, format inconnus). Même filet que
 * l'erreur d'écran (`error.tsx`) · une tuile, en français, et le retour à
 * l'Accueil · la coquille a déjà exigé une session (règle et textes ·
 * `pageIntrouvable`, noyau). Hors coquille · `app/not-found.tsx`.
 */
export default function IntrouvableSpatial() {
  const p = pageIntrouvable(true);
  return (
    <Vue>
      <section className="tile" data-introuvable="" style={{ maxWidth: 640, margin: '48px auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>{p.titre}</h2>
        <p>{p.texte}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Lien className="btn pri" href={p.lien.href} data-retour="">{p.lien.libelle}</Lien>
        </div>
      </section>
    </Vue>
  );
}
