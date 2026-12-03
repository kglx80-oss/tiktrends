import { describe, it, expect } from 'vitest';
import { charteVisuelleMarque, DA_TOTAL_MAX, MARQUE_DA_TRONQUEE } from '../src/studios/sources/da-marque';
import { construireConsignePersistee, parametresDepuisConsigne } from '../src/studios/image/parcours';
import { requeteFalImage, lireParametresImage } from '../src/studios/fournisseurs';
import { figerStyle, CATALOGUE_STYLES_SERVEUR } from '../src/studios/styles/fige';
import { sansCharteInvalide, violationsStyleFige, PRIORITE_CHARTE_MARQUE } from '../src/studios/styles/forme';
import { consigne, refs, medias, ops, modeles, brief } from './styles-reference-commune';

/**
 * Relecture de #1162 · F1 · une charte de marque VALIDE faisait échouer la
 * compilation, alors que l'appel au modèle était déjà payé :
 *  · bornée à 6 000 POINTS DE CODE, relue en UNITÉS UTF-16 · avec des emojis
 *    (2 unités chacun), elle dépassait la borne de la relecture ;
 *  · une règle « prix en {{devise}} » était lue comme un emplacement de
 *    gabarit non résolu.
 * Garde de résultat · ces chartes vont de la compilation jusqu'au corps fal.
 */
const EMOJIS = { creativeRules: Array.from({ length: 400 }, (_, i) => `Règle ${i} 🙂🎯 jamais de fond noir ✨`).join('\n'), brandKit: { style: '🎨'.repeat(590), photo: '📸'.repeat(590), ambiance: '🌿'.repeat(590), lumiere: '💡'.repeat(590), couleurs: '🟢'.repeat(590) }, colors: ['#0A7F5A'], fonts: ['Satoshi'] };
const GABARIT = { creativeRules: 'Prix toujours affiché en {{devise}}, jamais ${montant} brut.\nAccolades triples {{{ok}}} tolérées.', colors: ['#0A7F5A'] };

function jusquAuCorps(m: Parameters<typeof charteVisuelleMarque>[0]) {
  const charte = charteVisuelleMarque(m)!;
  const c = construireConsignePersistee({
    runId: '11111111-1111-4111-8111-111111111111', mode: 'generative_scene', sourceVersionId: '22222222-2222-4222-8222-222222222222', contenu: { brief: brief as never, productRef: null },
    consigne, referencesTransmises: brief.references as never, largeur: 1080, hauteur: 1350, compileeLe: new Date('2026-11-15T10:00:00Z'),
    style: figerStyle('cinematic', 'calques', 'reconnu', charte),
  });
  return { charte, c };
}

describe('F1 · une charte de marque ne fait jamais échouer la compilation', () => {
  it('charte longue avec emojis · bornée en unités UTF-16, compilée, relue, envoyée', () => {
    const { charte, c } = jusquAuCorps(EMOJIS);
    expect(charte.texte.length, 'charte plus longue que la borne de la relecture (unités UTF-16)').toBeLessThanOrEqual(DA_TOTAL_MAX);
    expect(charte.texte.endsWith(MARQUE_DA_TRONQUEE)).toBe(true);
    expect(/[\uD800-\uDBFF]$/.test(charte.texte.slice(0, -MARQUE_DA_TRONQUEE.length)), 'emoji coupé en deux').toBe(false);
    expect(c.ok, `compilation refusée pour une charte valide : ${c.ok ? '' : c.violations.join(' · ')}`).toBe(true);
    if (!c.ok) return;
    const p = parametresDepuisConsigne(c.consigne, CATALOGUE_STYLES_SERVEUR);
    expect(lireParametresImage(p).ok).toBe(true);
    const r = requeteFalImage({ operations: ops, parametres: p, medias, modeles, styles: CATALOGUE_STYLES_SERVEUR });
    expect(r.ok, r.ok ? '' : r.motif).toBe(true);
    expect(r.ok && (r.corps.prompt as string)).toContain(`${PRIORITE_CHARTE_MARQUE}\n${charte.texte}`);
  });

  it('charte avec « {{devise}} » · neutralisée, compilée, envoyée, sans aucun emplacement', () => {
    const { charte, c } = jusquAuCorps(GABARIT);
    expect(/\{\{|\}\}|\$\{/.test(charte.texte), 'emplacement de gabarit laissé dans la charte').toBe(false);
    expect(charte.texte).toContain('{ {devise} }');
    expect(c.ok, `compilation refusée pour une charte valide : ${c.ok ? '' : c.violations.join(' · ')}`).toBe(true);
    if (!c.ok) return;
    const r = requeteFalImage({ operations: ops, parametres: parametresDepuisConsigne(c.consigne, CATALOGUE_STYLES_SERVEUR), medias, modeles, styles: CATALOGUE_STYLES_SERVEUR });
    expect(r.ok, r.ok ? '' : r.motif).toBe(true);
    expect(r.ok && (r.corps.prompt as string)).toContain('Prix toujours affiché en { {devise} }');
  });

  it('filet · une charte qui ne passerait pas la relecture est retirée et dite, le style reste figé', () => {
    const s = figerStyle('cinematic', 'calques', 'reconnu', { version: 'da-0000000000000000', texte: 'x'.repeat(DA_TOTAL_MAX + 1) });
    const r = sansCharteInvalide(s);
    expect(r.charteRetiree.length, 'charte invalide gardée dans le style figé').toBeGreaterThan(0);
    expect('charte' in r.style).toBe(false);
    expect(violationsStyleFige(r.style)).toEqual([]);
    const valide = figerStyle('cinematic', 'calques', 'reconnu', charteVisuelleMarque(GABARIT));
    expect(sansCharteInvalide(valide)).toEqual({ style: valide, charteRetiree: [] });
  });
});
