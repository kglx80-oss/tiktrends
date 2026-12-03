/**
 * L3 · les cas dont le corps fal SANS style est figé (capture prise sur origin/main 104564b6,
 * avant toute modification · `fixtures/styles-sans-style-main.json`). Le calcul est écrit UNE
 * fois ici : la capture et la garde de non-régression l'appellent toutes les deux.
 */
import { createHash } from 'node:crypto';
import { requeteFalImage, parametresImageDuDevis } from '../src/studios/fournisseurs';
import { construireConsignePersistee, parametresDepuisConsigne, empreinteConsigne, lireConsignePersistee } from '../src/studios/image/parcours';
import { construireConsignePlan, parametresDepuisConsignePlan, INTERDIT_TEXTE_IMAGE_CLE } from '../src/studios/video';
import { SCHEMA_PUB_ENTIERE, type PubEntiere } from '../src/studios/image/pub-entiere';

export const SHA_P = createHash('sha256').update('photo').digest('hex');
export const SHA_S = createHash('sha256').update('style').digest('hex');
export const SHA_L = createHash('sha256').update('logo').digest('hex');
export const consigne = {
  generationInstruction: 'Lunettes posées sur une table en chêne, lumière du matin.',
  negativeConstraints: ['ni le logo de l’annonceur source', 'Pas de texte dans l’image'],
  referenceBindings: [{ referenceId: 'sta_style', role: 'style', scope: 'background' }, { referenceId: 'pph_a', role: 'product', scope: 'product' }],
  protectedComponents: ['bandeau'],
  needsDeterministicOverlay: true,
};
export const refs = [{ assetId: 'pph_a', assetVersion: 'sha256-x', sha256: SHA_P, role: 'product' }, { assetId: 'sta_style', assetVersion: 'sha256-y', sha256: SHA_S, role: 'style' }];
export const medias = [
  { assetId: 'pph_a', etat: 'autorise' as const, url: 'https://cdn.marque.test/p.png', sha256: SHA_P },
  { assetId: 'sta_style', etat: 'autorise' as const, url: 'https://s3.test/b/style.png', sha256: SHA_S },
  { assetId: 'logo_m', etat: 'autorise' as const, url: 'https://cdn.marque.test/logo.png', sha256: SHA_L },
];
export const ops = [{ operation: 'keyframe:s_image', profil: 'image_generation' as const }];
export const modeles = { generation: 'fal-ai/nano-banana-2', edition: 'fal-ai/nano-banana-2/edit' };
export const pub = (moteur = 'gpt2'): PubEntiere => ({ schema: SCHEMA_PUB_ENTIERE, copie: { headline: 'Tes lunettes tiennent enfin', subhead: 'Même en plein sprint, rien ne glisse.', benefits: ['Anti-buée'], cta: 'Je les essaie' }, langue: 'fr', moteur });
export const brief = { objective: 'Vendre', audience: 'Coureurs', hypothesisId: null, testedVariable: '', facts: [], invariants: [], variables: [], references: [{ assetId: 'pph_a', assetVersion: 'sha256-x', sha256: SHA_P, role: 'product', scope: 'product', allowedChanges: [], requiredComponents: [] }, { assetId: 'sta_style', assetVersion: 'sha256-y', sha256: SHA_S, role: 'style', scope: 'background', allowedChanges: [], requiredComponents: [] }], composition: 'Centré', styleIntent: 'Nuit cinématique', texts: ['Hook (fr) · Tes lunettes tiennent enfin'], formats: ['4:5'], exclusions: [] };
const RUN = '11111111-1111-4111-8111-111111111111';
const VERSION = '22222222-2222-4222-8222-222222222222';
const LE = new Date('2026-11-15T10:00:00Z');

/** Une requête fal pour chaque chemin qui part chez fal · calques (avec et sans référence, gpt2 routé), entière (nano, gpt2, avec logo), image clé vidéo. */
export function casSansStyle() {
  const req = (parametres: unknown, m = modeles) => requeteFalImage({ operations: ops, parametres, medias, modeles: m });
  const calques = req(parametresImageDuDevis({ consigne, references: refs, largeur: 1080, hauteur: 1350, promptRunId: null }));
  const calquesSansRef = req(parametresImageDuDevis({ consigne: { ...consigne, referenceBindings: [] }, references: [], largeur: 1080, hauteur: 1920, promptRunId: null }));
  const calquesGpt2 = req(parametresImageDuDevis({ consigne, references: refs, largeur: 1080, hauteur: 1080, promptRunId: null }), { generation: 'openai/gpt-image-2', edition: 'openai/gpt-image-2/edit' });
  const entiereGpt2 = req(parametresImageDuDevis({ consigne, references: refs, largeur: 1080, hauteur: 1350, promptRunId: null, pubEntiere: pub('gpt2') }));
  const entiereNano = req(parametresImageDuDevis({ consigne, references: refs, largeur: 1080, hauteur: 1920, promptRunId: null, pubEntiere: pub('nano') }));
  const entiereLogo = req(parametresImageDuDevis({
    consigne: { ...consigne, referenceBindings: [...consigne.referenceBindings, { referenceId: 'logo_m', role: 'logo', scope: 'global' }] },
    references: [...refs, { assetId: 'logo_m', assetVersion: 'sha256-l', sha256: SHA_L, role: 'logo' }], largeur: 1080, hauteur: 1350, promptRunId: null, pubEntiere: pub('gpt2'),
  }));
  const plan = construireConsignePlan({
    runId: RUN, shotId: 's1', sourceVersionId: VERSION, entrees: SHA_P,
    resultat: { generationInstruction: 'Un coureur ajuste ses lunettes au lever du jour.', referenceBindings: [{ referenceId: 'pph_a', role: 'product', scope: 'product' }], protectedComponents: [] },
    references: [refs[0]!], composantsProteges: [], surimpression: true, largeur: 1080, hauteur: 1920, compileeLe: LE,
  });
  if (!plan.ok) throw new Error(JSON.stringify(plan));
  const imageCle = req(parametresDepuisConsignePlan(plan.consigne));
  const persistee = construireConsignePersistee({ runId: RUN, mode: 'generative_scene', sourceVersionId: VERSION, contenu: { brief: brief as never, productRef: null }, consigne, referencesTransmises: brief.references as never, largeur: 1080, hauteur: 1350, compileeLe: LE });
  if (!persistee.ok) throw new Error(JSON.stringify(persistee));
  const persisteeEntiere = construireConsignePersistee({ runId: RUN, mode: 'generative_scene', sourceVersionId: VERSION, contenu: { brief: brief as never, productRef: null }, consigne, referencesTransmises: brief.references as never, largeur: 1080, hauteur: 1350, compileeLe: LE, pubEntiere: pub('gpt2') });
  if (!persisteeEntiere.ok) throw new Error(JSON.stringify(persisteeEntiere));
  return {
    requetes: { calques, calquesSansRef, calquesGpt2, entiereGpt2, entiereNano, entiereLogo, imageCle },
    consigne: persistee.consigne, empreinte: empreinteConsigne(persistee.consigne), parametres: parametresDepuisConsigne(persistee.consigne), lue: lireConsignePersistee(persistee.consigne) !== null,
    consigneEntiere: persisteeEntiere.consigne, empreinteEntiere: empreinteConsigne(persisteeEntiere.consigne), parametresEntiere: parametresDepuisConsigne(persisteeEntiere.consigne),
    interditImageCle: INTERDIT_TEXTE_IMAGE_CLE,
  };
}
