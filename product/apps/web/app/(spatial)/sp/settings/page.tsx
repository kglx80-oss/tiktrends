import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { db, schema } from '@tiktrends/db';
import { DESCRIPTIF_FORMULES, exploitationPlateforme, formuleDeReference, FUSEAU_ACCUEIL, ORDRE_FORMULES, domaineConcurrent, initialeNom, lienNouveauProjet, panneauStockage, servicesEspace, teinteAvatar, THEME_COOKIE, preferenceDepuisCookie, type EtatConsignes } from '@tiktrends/core';
import { storageConfigured } from '@tiktrends/integrations';
import { getSession } from '../../../../lib/auth';
import { canAccess, FEATURES, PLAN_CREDITS, PLAN_LABEL, roleAtLeast, type Plan } from '../../../../lib/rbac';
import { effectiveAccess } from '../../../../lib/access';
import { getActiveBrand } from '../../../../lib/brands';
import { aPouvoirsFondateur } from '../../../../lib/founder';
import { etatInterrupteurs } from '../../../../lib/studios/interrupteurs';
import { releaseActive } from '../../../../lib/studios/prompts/depot-prompts';
import { saveWorkspaceNameAction } from '../../../actions/admin';
import { configureBucketAction, embeddedImagesStatusAction, migrateEmbeddedImagesAction, testStorageAction } from '../../../actions/storage';
import { Espace } from '../../../../spatial/vues/reglages/Espace';
import { SOUS_NAV_REGLAGES } from '../../../../spatial/vues/reglages/sous-nav';

export const dynamic = 'force-dynamic';

/** L'état des consignes IA des Studios, comme le résolveur le lit (pointeur global, révocation) · jamais une exception. */
async function etatConsignes(): Promise<EtatConsignes> {
  try {
    const c = await releaseActive();
    if (!c) return 'absente';
    return c.noyau.revocation ? 'revoquee' : 'publiee';
  } catch {
    return 'illisible';
  }
}

/**
 * « Exploitation de la plateforme » · l'équipe de la plateforme seulement
 * (même `operateur` que les consignes du Stockage) · un administrateur
 * d'espace client n'en reçoit rien, pas même la lecture.
 */
async function exploitation(workspaceId: string) {
  const [interrupteurs, consignes] = await Promise.all([
    etatInterrupteurs(workspaceId).catch(() => null),
    etatConsignes(),
  ]);
  return exploitationPlateforme({ env: process.env, decisions: interrupteurs?.decisions ?? null, consignes });
}

export default async function EspaceSpatial() {
  const s = await getSession();
  if (!s) redirect('/login');
  if (!roleAtLeast(s.role, 'admin')) redirect('/dashboard'); // même garde que /settings V5
  const plan = s.plan as Plan;
  const active = await getActiveBrand(s.workspaceId, s.user.id);
  let marques: Array<{ id: string; name: string; url: string | null; category: string | null }> = [];
  let locale = 'fr';
  let nommage: string | null = null;
  if (db) {
    const [rows, [u], [nb]] = await Promise.all([
      db.select({ id: schema.brands.id, name: schema.brands.name, url: schema.brands.url, category: schema.brands.category }).from(schema.brands).where(eq(schema.brands.workspaceId, s.workspaceId)),
      db.select({ locale: schema.users.locale }).from(schema.users).where(eq(schema.users.id, s.user.id)).limit(1),
      active ? db.select({ np: schema.brands.namingPattern }).from(schema.brands).where(eq(schema.brands.id, active.id)).limit(1) : Promise.resolve([] as Array<{ np: string | null }>),
    ]);
    marques = rows;
    locale = u?.locale ?? 'fr';
    nommage = nb?.np ?? null;
  }
  const studio = FEATURES.find((f) => f.key === 'studio')!;
  // Gestes de l'écran V5 `/settings` (vague 2) · même garde admin (posée plus haut).
  const operateur = aPouvoirsFondateur(s.user.email);
  const stockageActif = storageConfigured();
  const lignesExploitation = operateur ? await exploitation(s.workspaceId) : null;

  return (
    <Espace
      sousNav={SOUS_NAV_REGLAGES} espace={s.workspaceName} plan={PLAN_LABEL[plan]}
      marques={marques.map((b, i) => ({
        id: b.id, initiale: initialeNom(b.name), nom: b.name,
        detail: [b.category || (b.url ? domaineConcurrent(b.url) : null) || 'Fiche à compléter', b.id === active?.id ? 'active' : null].filter(Boolean).join(' · '),
        fond: i === 0 ? null : `linear-gradient(135deg,${teinteAvatar(i)},${teinteAvatar(i + 1)})`,
      }))}
      inclus={DESCRIPTIF_FORMULES[formuleDeReference(plan)].marques}
      ajouter="/brands/new"
      formules={ORDRE_FORMULES.map((k) => ({ nom: PLAN_LABEL[k], actuelle: k === plan, valeur: DESCRIPTIF_FORMULES[k].marques, detail: `${PLAN_CREDITS[k].toLocaleString('fr-FR')} crédits / mois` }))} /* le prix d'un forfait ne se lit qu'au moment de le choisir (Forfaits, décision du 29/10) */
      preferences={{ langue: locale === 'en' ? 'en' : 'fr', fuseau: FUSEAU_ACCUEIL, devise: 'Euro (€)', nommage }}
      gestion={{
        renommer: saveWorkspaceNameAction,
        services: servicesEspace(process.env),
        exploitation: lignesExploitation,
        stockage: {
          ...panneauStockage({ actif: stockageActif, operateur }), actif: stockageActif, operateur,
          actions: { configurer: configureBucketAction, tester: testStorageAction, etat: embeddedImagesStatusAction, ranger: migrateEmbeddedImagesAction },
        },
      }}
      theme={preferenceDepuisCookie((await cookies()).get(THEME_COOKIE)?.value)}
      video={canAccess(effectiveAccess(s), studio) ? lienNouveauProjet({ type: 'video' }) : null}
    />
  );
}
