import { describe, it, expect } from 'vitest';
import {
  resoudreStyle, styleProposePourAngle, familleAngleDuBrief, STYLE_PAR_FAMILLE_ANGLE, STYLE_AUTOMATIQUE_DEFAUT,
  type StylePublic, type ContexteResolutionStyle, type ResolutionStyle,
} from '../src/studios/styles/resolution';
import { stylesPublics } from '../src/studios/styles/publics';
import { CATALOGUE_STYLES, blocStyle, MODES_STYLE } from '../src/studios/styles/catalogue';
import { ANGLE_KEYS } from '../src/angles';
import { validerFormeBrief, type BriefCanonique } from '../src/studios/brief';
import { changementStyleCatalogue, cartesStyle, phraseLaisserChoisir, etatStyleDuBrief, ALLOWED_PATHS_BRIEF } from '../src/studios/ux/assistant-projet';
import { propositionDepuisBrief } from '../src/studios/propositions/construction';
import { lignesIdee } from '../src/studios/image/idee-angle';
import { resumeBrief } from '../src/studios/textes/textes';
import { contenuVide } from '../src/studios/document';
import { appliquerPatch } from '../src/studios/patch';

/**
 * L2 · la règle pure qui résout le style d'un projet · RÉSULTATS seulement
 * (le style retenu, son choix, le refus et sa raison), sur le catalogue RÉEL
 * (sa liste publique) et sur un catalogue minimal quand il faut isoler un cas.
 */

const CAT = stylesPublics();
const ctx = (o: Partial<ContexteResolutionStyle> = {}): ContexteResolutionStyle => ({ mode: 'calques', catalogue: CAT, reconnu: null, automatique: false, ...o });
const vu = (r: ResolutionStyle) => (r.statut === 'retenu' ? `${r.choix}:${r.style.id}` : r.statut);
const ref = (id: string) => ({ id, version: CAT.find((s) => s.id === id)!.version });
const TEMOIGNAGE = 'Depuis que j’utilise ces lunettes, je cours la nuit';

describe('L2 · priorité · explicite, puis reconnu, puis automatique, sinon aucun', () => {
  it('l’explicite l’emporte sur le reconnu et sur l’automatique', () => {
    expect(vu(resoudreStyle({ styleRef: ref('bold'), angle: TEMOIGNAGE }, ctx({ reconnu: 'cinematic', automatique: true })))).toBe('explicite:bold');
  });
  it('sans explicite, le reconnu l’emporte sur l’automatique', () => {
    expect(vu(resoudreStyle({ angle: TEMOIGNAGE }, ctx({ reconnu: 'cinematic', automatique: true })))).toBe('reconnu:cinematic');
  });
  it('sans explicite ni reconnu · automatique seulement si l’interrupteur est allumé', () => {
    expect(vu(resoudreStyle({ angle: TEMOIGNAGE }, ctx({ automatique: true })))).toBe('automatique:temoignage');
    expect(resoudreStyle({ angle: TEMOIGNAGE }, ctx({ automatique: false }))).toEqual({ statut: 'aucun', note: null });
  });
  it('un brief d’avant L2 (aucun styleRef, aucun angle, rien de reconnu) · aucun style, interrupteur coupé', () => {
    expect(resoudreStyle({}, ctx())).toEqual({ statut: 'aucun', note: null });
    expect(resoudreStyle({ styleRef: null }, ctx())).toEqual({ statut: 'aucun', note: null });
  });
  it('le style retenu porte la version du catalogue, jamais un texte', () => {
    const r = resoudreStyle({ styleRef: ref('nature') }, ctx());
    expect(r).toEqual({ statut: 'retenu', choix: 'explicite', style: CAT.find((s) => s.id === 'nature') });
    expect(Object.keys((r as { style: object }).style).sort()).toEqual(['id', 'libelle', 'modes', 'version']);
  });
});

describe('L2 · admissibilité selon le mode · jamais un style inadmis figé en silence', () => {
  it('une recette choisie explicitement en pub entière est REFUSÉE, avec la raison et le mode', () => {
    const r = resoudreStyle({ styleRef: ref('clay_playful') }, ctx({ mode: 'entiere', automatique: true, reconnu: 'cinematic' }));
    expect(r.statut).toBe('refuse');
    expect(r).toMatchObject({ styleId: 'clay_playful', motif: expect.stringContaining('ne part pas en pub entière') });
    expect((r as { motif: string }).motif).toContain('Décor modelé ludique');
    // La même recette en calques passe.
    expect(vu(resoudreStyle({ styleRef: ref('clay_playful') }, ctx({ mode: 'calques' })))).toBe('explicite:clay_playful');
  });
  it('un style explicite absent du catalogue, ou changé de version, est REFUSÉ · aucun repli silencieux', () => {
    expect(resoudreStyle({ styleRef: { id: 'maison', version: '1.0.0' } }, ctx({ automatique: true, reconnu: 'cinematic' }))).toMatchObject({ statut: 'refuse', styleId: 'maison' });
    const r = resoudreStyle({ styleRef: { id: 'bold', version: '0.9.0' } }, ctx({ automatique: true }));
    expect(r).toMatchObject({ statut: 'refuse', styleId: 'bold', motif: expect.stringContaining('version 0.9.0 → 1.0.0') });
  });
  it('une recette RECONNUE en pub entière · aucun style, c’est dit, et l’automatique ne la contredit pas', () => {
    const r = resoudreStyle({ angle: TEMOIGNAGE }, ctx({ mode: 'entiere', reconnu: 'clay_playful', automatique: true }));
    expect(r).toEqual({ statut: 'aucun', note: expect.stringContaining('ne part pas en pub entière') });
  });
  it('chaque style du catalogue est retenu exactement dans les modes où son bloc existe', () => {
    for (const s of CATALOGUE_STYLES) {
      for (const mode of MODES_STYLE) {
        const r = resoudreStyle({ styleRef: { id: s.id, version: s.version } }, ctx({ mode }));
        expect(r.statut, `${s.id} en ${mode}`).toBe(blocStyle(s, mode) === null ? 'refuse' : 'retenu');
      }
    }
  });
  it('automatique · une cible inadmise retombe sur le défaut, puis sur aucun', () => {
    const recette: StylePublic = { id: 'temoignage', version: '1', libelle: 'T', modes: ['calques'] };
    const studio: StylePublic = { id: STYLE_AUTOMATIQUE_DEFAUT, version: '1', libelle: 'S', modes: ['calques', 'entiere'] };
    expect(vu(resoudreStyle({ angle: TEMOIGNAGE }, ctx({ mode: 'entiere', automatique: true, catalogue: [recette, studio] })))).toBe(`automatique:${STYLE_AUTOMATIQUE_DEFAUT}`);
    expect(resoudreStyle({ angle: TEMOIGNAGE }, ctx({ mode: 'entiere', automatique: true, catalogue: [recette] }))).toEqual({ statut: 'aucun', note: null });
  });
});

describe('L2 · choix automatique · défaut éditorial déterministe', () => {
  it('chaque famille d’angle vise un style qui EXISTE et part dans les deux modes image', () => {
    expect(Object.keys(STYLE_PAR_FAMILLE_ANGLE).sort()).toEqual([...ANGLE_KEYS].sort());
    for (const [famille, id] of Object.entries(STYLE_PAR_FAMILLE_ANGLE)) {
      const s = CAT.find((x) => x.id === id);
      expect(s, `${famille} → ${id} absent du catalogue`).toBeTruthy();
      expect(s!.modes, `${famille} → ${id}`).toEqual(expect.arrayContaining(['entiere', 'calques']));
    }
  });
  it('la famille vient de l’angle du brief · texte libre d’abord, sinon libellé de la référence', () => {
    expect(familleAngleDuBrief({ angle: '-20 % sur la paire de rentrée' })).toBe('offer');
    expect(familleAngleDuBrief({ angle: '', angleRef: { label: 'Plus de 12 000 avis clients' } })).toBe('social_proof');
    expect(familleAngleDuBrief({})).toBe('other');
    expect(styleProposePourAngle({}, ['entiere', 'calques'], CAT)?.id).toBe(STYLE_AUTOMATIQUE_DEFAUT);
    expect(styleProposePourAngle({ angle: '-20 % sur la paire' }, ['calques'], CAT)?.id).toBe('promo');
  });
  it('même brief, même mode · même résultat, quel que soit l’ordre du catalogue', () => {
    const melange = [...CAT].reverse();
    const autre = [...CAT.slice(11), ...CAT.slice(0, 11)];
    for (const angle of [TEMOIGNAGE, '-20 % sur la paire', 'Pourquoi vos lunettes glissent', 'Idée cadeau pour la fête des pères', '', 'Rien de reconnaissable']) {
      for (const mode of ['entiere', 'calques'] as const) {
        const attendu = resoudreStyle({ angle }, ctx({ mode, automatique: true }));
        for (let i = 0; i < 5; i++) expect(resoudreStyle({ angle }, ctx({ mode, automatique: true }))).toEqual(attendu);
        expect(resoudreStyle({ angle }, ctx({ mode, automatique: true, catalogue: melange }))).toEqual(attendu);
        expect(resoudreStyle({ angle }, ctx({ mode, automatique: true, catalogue: autre }))).toEqual(attendu);
      }
    }
  });
});

describe('L2 · le brief porte la référence (id, version), jamais plus', () => {
  const brief = { objective: 'o', audience: '', hypothesisId: null, testedVariable: '', facts: [], invariants: [], variables: [], references: [], composition: '', styleIntent: '', texts: [], formats: [], exclusions: [] } as BriefCanonique;
  it('un brief sans styleRef reste valide · un styleRef bien formé aussi · le reste est refusé', () => {
    expect(validerFormeBrief(brief)).toEqual([]);
    expect(validerFormeBrief({ ...brief, styleRef: { id: 'bold', version: '1.0.0' } })).toEqual([]);
    for (const mauvais of [null, 'bold', { id: 'bold' }, { id: 'Bold!', version: '1' }, { id: 'bold', version: '' }, { id: 'bold', version: '1', bloc: 'Scene: …' }]) {
      expect(validerFormeBrief({ ...brief, styleRef: mauvais }).some((v) => v.chemin.startsWith('/brief/styleRef')), JSON.stringify(mauvais)).toBe(true);
    }
  });
  it('le changement de l’étape Direction · ajout, remplacement, retrait, rien quand rien ne change', () => {
    expect(changementStyleCatalogue(brief, ref('bold'), CAT)).toMatchObject({ op: 'add', path: '/brief/styleRef', newValue: { id: 'bold', version: '1.0.0' } });
    const avec = { ...brief, styleRef: { id: 'bold', version: '1.0.0' } };
    expect(changementStyleCatalogue(avec, ref('bold'), CAT)).toBeNull();
    expect(changementStyleCatalogue(avec, ref('nature'), CAT)).toMatchObject({ op: 'replace', newValue: { id: 'nature', version: '1.0.0' } });
    expect(changementStyleCatalogue(avec, null, CAT)).toMatchObject({ op: 'remove', path: '/brief/styleRef', newValue: null });
    expect(changementStyleCatalogue(brief, null, CAT)).toBeNull();
    expect(changementStyleCatalogue(brief, { id: 'inconnu', version: '1.0.0' }, CAT)).toBeNull();
    expect(changementStyleCatalogue(brief, { id: 'bold', version: '0.1.0' }, CAT), 'une version absente du catalogue ne s’écrit pas').toBeNull();
    // La référence du brief, inchangée, n'écrit rien même si le catalogue a monté la version · la nouvelle ne s'écrit qu'une fois choisie.
    const ancienne = { ...brief, styleRef: { id: 'bold', version: '0.1.0' } };
    expect(changementStyleCatalogue(ancienne, { id: 'bold', version: '0.1.0' }, CAT)).toBeNull();
    expect(changementStyleCatalogue(ancienne, ref('bold'), CAT)).toMatchObject({ op: 'replace', newValue: { id: 'bold', version: '1.0.0' } });
    // Appliqué au contenu, le brief reste valide et ne porte que l'identifiant et la version.
    const r = appliquerPatch({ brief }, [changementStyleCatalogue(brief, ref('clay_playful'), CAT)!], ALLOWED_PATHS_BRIEF);
    if (!r.ok) throw new Error(JSON.stringify(r.violations));
    const b = r.resultat.brief;
    expect(b.styleRef).toEqual({ id: 'clay_playful', version: '1.0.0' });
    expect(validerFormeBrief(b)).toEqual([]);
  });
  it('les cartes · le style proposé en tête, une seule fois · la carte « Laisser choisir » dit l’interrupteur', () => {
    const propose = styleProposePourAngle({ angle: TEMOIGNAGE }, ['entiere', 'calques'], CAT);
    const cartes = cartesStyle(CAT, propose);
    expect(cartes).toHaveLength(CAT.length);
    expect(cartes[0]).toMatchObject({ propose: true, style: { id: 'temoignage' } });
    expect(cartes.filter((c) => c.propose)).toHaveLength(1);
    expect(cartes.find((c) => c.style.id === 'clay_playful')!.repere).toBe('Texte en calques seulement');
    expect(phraseLaisserChoisir({ automatique: true, propose })).toContain('« Témoignage »');
    expect(phraseLaisserChoisir({ automatique: false, propose })).not.toContain('Témoignage');
  });
});

describe('L2 · un style choisi qui ne peut plus partir · refus qui nomme la sortie gratuite, sorties prêtes', () => {
  const brief = { objective: 'o', audience: '', hypothesisId: null, testedVariable: '', facts: [], invariants: [], variables: [], references: [], composition: '', styleIntent: '', texts: [], formats: [], exclusions: [] } as BriefCanonique;
  it('changé de version · le refus nomme « Reprendre la version actuelle » et « Laisser choisir » ; les deux sorties portent leur changement', () => {
    const b = { ...brief, styleRef: { id: 'bold', version: '0.1.0' } };
    const r = resoudreStyle(b, ctx());
    expect(r.statut).toBe('refuse');
    expect((r as { motif: string }).motif).toContain('« Reprendre la version actuelle » ou « Laisser choisir », gratuitement, sur la page du projet');
    expect(etatStyleDuBrief(b, CAT)).toEqual({
      statut: 'perime', motif: (r as { motif: string }).motif, sorties: [
        { cle: 'reprendre', libelle: 'Reprendre la version actuelle', changement: { op: 'replace', path: '/brief/styleRef', newValue: { id: 'bold', version: '1.0.0' }, reason: 'Style du catalogue choisi · Aplat pop' } },
        { cle: 'laisser', libelle: 'Laisser choisir', changement: { op: 'remove', path: '/brief/styleRef', newValue: null, reason: 'Style du catalogue retiré · laisser choisir' } },
      ],
    });
    // Chaque sortie, appliquée, rend un brief que la compilation accepte.
    for (const s of (etatStyleDuBrief(b, CAT) as { sorties: Array<{ changement: unknown }> }).sorties) {
      const p = appliquerPatch({ brief: b }, [s.changement], ALLOWED_PATHS_BRIEF);
      if (!p.ok) throw new Error(JSON.stringify(p.violations));
      expect(resoudreStyle(p.resultat.brief, ctx()).statut).not.toBe('refuse');
    }
  });
  it('retiré du catalogue · seule « Laisser choisir » est offerte, et le refus la nomme', () => {
    const b = { ...brief, styleRef: { id: 'maison', version: '1.0.0' } };
    expect((resoudreStyle(b, ctx()) as { motif: string }).motif).toContain('« Laisser choisir » le retire, gratuitement, sur la page du projet');
    const e = etatStyleDuBrief(b, CAT);
    expect(e.statut === 'perime' && e.sorties.map((x) => x.cle)).toEqual(['laisser']);
  });
  it('valide · l’état porte ses modes (la page ferme la pub entière d’une recette) et la sortie « Laisser choisir »', () => {
    expect(etatStyleDuBrief({ ...brief, styleRef: ref('clay_playful') }, CAT)).toMatchObject({ statut: 'valide', libelle: 'Décor modelé ludique', modes: ['calques', 'image_cle'], sorties: [{ cle: 'laisser' }] });
    expect((resoudreStyle({ styleRef: ref('clay_playful') }, ctx({ mode: 'entiere' })) as { motif: string }).motif).toContain('Passe le texte en calques, ou « Laisser choisir »');
    expect(etatStyleDuBrief(brief, CAT)).toEqual({ statut: 'aucun' });
    expect(etatStyleDuBrief(null, CAT)).toEqual({ statut: 'aucun' });
  });
});

describe('L2 · une proposition Jarvis de brief entier garde le style choisi', () => {
  const base = { objective: 'o', audience: '', hypothesisId: null, testedVariable: '', facts: [], invariants: [], variables: [], references: [], composition: '', styleIntent: '', texts: [], formats: [], exclusions: [] } as BriefCanonique;
  const sortie = (result: object) => ({ status: 'ready', questions: [], warnings: [], evidenceIds: [], result });
  const propose = (r: ReturnType<typeof propositionDepuisBrief>) => ((r as { proposition: { changes: Array<{ newValue: Record<string, unknown> }> } }).proposition.changes[0]!.newValue);
  it('la sortie sans styleRef reprend celui de la version de base', () => {
    const contenuBase = { ...contenuVide(), brief: { ...base, styleRef: { id: 'bold', version: '1.0.0' } } as unknown as Record<string, unknown> };
    const r = propositionDepuisBrief(sortie({ ...base, objective: 'Nouvel objectif' }), { baseVersionId: 'v1', contenuBase });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    expect(propose(r)).toMatchObject({ objective: 'Nouvel objectif', styleRef: { id: 'bold', version: '1.0.0' } });
  });
  it('sans style dans la base · rien n’est ajouté ; les autres champs V5 ne sont pas reportés (hors lot)', () => {
    const contenuBase = { ...contenuVide(), brief: { ...base, angle: 'Ancien angle' } as unknown as Record<string, unknown> };
    const v = propose(propositionDepuisBrief(sortie(base), { baseVersionId: 'v1', contenuBase }));
    expect('styleRef' in v).toBe(false);
    expect('angle' in v).toBe(false);
  });
});

describe('L2 · le résumé envoyé à la compilation dit que le style figé l’emporte sur l’intention libre', () => {
  const b = { objective: 'o', audience: '', hypothesisId: null, testedVariable: '', facts: [], invariants: [], variables: [], references: [], composition: '', styleIntent: 'Nuit cinématique, ambiance de piste', texts: [], formats: [], exclusions: [] } as BriefCanonique;
  const d = { origine: 'direction' as const, cle: 'bold', libelle: 'Aplat pop', lumiere: 'L', finition: 'F' };
  it('style figé (explicite ou automatique) · la ligne de priorité suit la direction', () => {
    const r = resumeBrief(b, { persona: null, direction: d, prime: true });
    expect(r).toContain('Intention de style : Nuit cinématique, ambiance de piste\nDirection artistique : Aplat pop (bold) · lumière · L ; finition · F\nPriorité : le style « Aplat pop » est figé pour le projet · l’intention de style libre n’est qu’indicative, en cas d’écart le style figé l’emporte.');
  });
  it('style reconnu ou aucun · pas de ligne de priorité (résumé de main)', () => {
    expect(lignesIdee(b, { persona: null, direction: d }).apresStyle).toHaveLength(1);
    expect(resumeBrief(b, { persona: null, direction: null })).not.toContain('Priorité');
  });
});
