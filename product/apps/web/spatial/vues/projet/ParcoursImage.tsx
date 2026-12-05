'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  capacitesDuRefus, detailSansEtat, raisonFermeture, libelleCaseControleVisuel, libelleCredits, libellePrix, mentionAppelTexte, creditsAppelAnnonceMicros, phraseCreditsDevis, MENTION_INCLUS,
  LIBELLES_PORTEE, LIBELLES_ROLE, VALIDITE_DEVIS_MS, ALLOWED_PATHS_BRIEF, motifStyleInadmis,
  type ErreurStudio, type ModeImage, type PorteeReference, type RoleReference, type SortieStyle,
} from '@tiktrends/core';
// Pub entière · le choix des textes, ce qu'il garantit, la copie dessinée, la relecture sur le rendu.
import { LIBELLES_TYPOGRAPHIE, PORTEE_TYPOGRAPHIE, TYPOGRAPHIE_PAR_DEFAUT, controleCocheParDefaut, libelleCaseRelecturePubEntiere, type CopieDessinee, type TypographieImage } from '@tiktrends/core';
import type { ConsigneVue, JobImageVue, VueParcoursImage } from '../../../lib/studios/image/parcours';
import {
  approuverEtLancerImage, compilerConsigneImage, controlerMediaImage, demanderDevisImage, lireParcoursImage, retenirConsigneImage,
} from '../../../app/actions/studios/image';
import { accepterMedia, annulerJob, rejeterMedia } from '../../../app/actions/studios/execution';
import { trancherComposants } from '../../../app/actions/studios/produit';
import { appliquerProposition, creerPropositionManuelle } from '../../../app/actions/studios/propositions';
import { MESSAGE_APPEL_PAYANT, resultatPayantIncertain, useAppelPayant } from '../../../lib/studios/appel-payant';
import { useRegime, useSpatial } from '../../coquille/contexte';
import { Ic, Lien } from '../../communs';
import { boutonAction, replacerFocus } from './action-serveur';
import { CIBLE, Message, RaisonFermee } from './briques';
import { useHorsLigne } from './hors-ligne';
import { AnnonceLogos } from './LogosAReimporter';

/**
 * Le parcours image d'un projet (atelier « Produit »), porté du parcours V5
 * (`ParcoursImage` / `VueParcours`) sur les MÊMES actions serveur :
 *
 *  1. « Préparer mon visuel avec Jarvis » · appel texte PAYANT (compilation de
 *     la consigne) · coût annoncé sous le bouton, puis un second clic de
 *     confirmation · verrou d'appel payant (`useAppelPayant`) ;
 *  2. « Valider et voir le prix » · retient la consigne (gratuit) puis demande
 *     le devis (gratuit, prix figé) ;
 *  3. « Générer mon visuel · N crédits » · débit annoncé, second clic de
 *     confirmation, clé d'idempotence gardée par devis (un double clic ou une
 *     reconnexion retrouvent le même job) ;
 *  4. les visuels · état réel relu toutes les 4 s tant qu'un job travaille,
 *     annulation, relecture des composants obligatoires.
 * Rien n'est lancé à l'ouverture · la page ne fait que lire.
 *
 * Chaque bouton qui part au serveur passe par la brique `boutonAction` ·
 * le bouton pressé garde le focus et dit qu'il travaille (`aria-busy`), un
 * bouton fermé dit pourquoi à côté de lui (`raisonFermeture`), hors ligne rien
 * ne part, et quand le bouton disparaît (confirmation, consigne retenue, job
 * annulé), le focus rejoint la suite logique (`replacerFocus`), jamais `<body>`.
 */

const RELECTURE_MS = 4_000;
const heure = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const date = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const messageErreur = (r: ErreurStudio) => `${r.violations?.length ? r.violations.map((v) => v.raison).join(' · ') : r.message}${r.traceId ? ` · identifiant support ${r.traceId}` : ''}`;
const CLASSE_ETAT: Record<string, string> = { completed: 'g', failed: 'w', reconciliation_required: 'w', cancel_requested: 'w', cancelled: '' };
const CLASSE_QUALITE: Record<string, string> = { passed: 'g', rejected: 'w', requires_review: 'w', pending: '' };
/** Le titre de la tuile · cible de repli du focus (`tabIndex={-1}`), jamais `<body>`. */
const TITRE = '[data-titre="parcours-image"]';
/** Où va le focus quand le bouton pressé a disparu · la suite logique de chaque geste, puis le titre. */
function apres(nom: string): string[] {
  if (nom === 'compiler') return ['[data-bouton="retenir"]', '[data-bouton="compiler"]', TITRE];
  if (nom === 'retenir') return ['[data-bouton="lancer"]', '[data-bouton="devis"]', '[data-bouton="retenir"]', TITRE];
  if (nom === 'devis') return ['[data-bouton="lancer"]', '[data-bouton="devis"]', TITRE];
  if (nom === 'lancer') return ['[data-bouton="annuler"]', '[data-bouton="lancer"]', TITRE];
  const job = nom.split(':')[1];
  return job ? [`[data-job="${job}"] [data-bouton="annuler"]`, `[data-job="${job}"] [data-bouton="relire"]`, TITRE] : [TITRE];
}

function cleDuClic(quoteId: string): string {
  const k = `tt-studio-image-cle-${quoteId}`;
  try {
    const deja = window.sessionStorage.getItem(k);
    if (deja) return deja;
    const cle = `img-${crypto.randomUUID()}`;
    window.sessionStorage.setItem(k, cle);
    return cle;
  } catch { return `img-${quoteId}`; }
}

export function ParcoursImage({ projectId, versionId, initial = null }: { projectId: string; versionId: string; initial?: VueParcoursImage | null }) {
  const router = useRouter();
  const { toast } = useSpatial();
  const regime = useRegime();
  const appel = useAppelPayant(projectId, 'compilation-image');
  const [vue, setVue] = useState<VueParcoursImage | null>(initial);
  const [erreur, setErreur] = useState<{ texte: string; horsLigne: boolean } | null>(null);
  const [rechargement, setRechargement] = useState(false);
  const horsLigne = useHorsLigne();
  const id = useId();
  const [nonActive, setNonActive] = useState<string | null>(null);
  const [mode, setMode] = useState<ModeImage | ''>('');
  // Pub entière · « calques » par défaut, jusqu'à ce que le propriétaire tranche sur un lot de contrôle.
  const [typographie, setTypographie] = useState<TypographieImage>(TYPOGRAPHIE_PAR_DEFAUT);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [retour, setRetour] = useState<{ ton: 'ok' | 'err'; texte: string; horsLigne?: boolean } | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  // Un geste payant armé (premier clic) · le second clic le lance.
  const [arme, setArme] = useState<'compiler' | 'lancer' | null>(null);
  // Régime V2 · le contrôle visuel se paie en crédits, non mesuré : décoché d'office (29/10).
  // Pub entière · même règle que le devis (`controleCocheParDefaut`) : cochée d'office, même en V2.
  // Avant toute consigne retenue : la règle d'avant ; l'effet ci-dessous la rejoue sur la consigne retenue.
  const [controleVision, setControleVision] = useState(() => controleCocheParDefaut({ regime, pubEntiere: false }));
  const operation = useRef(false);
  // Le focus à replacer quand la vue relue sera RENDUE · le `setTimeout(0)` seul peut passer avant ce
  // rendu (ordonnanceur de React) · il voit alors le bouton pressé encore là, puis le rendu le retire et
  // le focus tombe sur `<body>`. L'effet ci-dessous rejoue le replacement après chaque rendu de la vue.
  const focusApresVue = useRef<string[] | null>(null);
  const controles = useRef(new Set<string>());
  // Pub entière · le contrôle (visuel + relecture) est coché par défaut, même en V2 · une fois par consigne retenue.
  const relectureCochee = useRef<string | null>(null);
  useEffect(() => {
    const r = vue?.retenue;
    if (r && relectureCochee.current !== r.runId) { relectureCochee.current = r.runId; setControleVision(controleCocheParDefaut({ regime, pubEntiere: r.typographie === 'entiere' })); }
  }, [vue, regime]);

  const charger = useCallback(async () => {
    try {
      const r = await lireParcoursImage({ projectId });
      if (r.ok) { setVue(r.vue); setErreur(null); setNonActive(null); }
      else if (capacitesDuRefus(r).length) setNonActive(r.message);
      else setErreur({ texte: messageErreur(r), horsLigne: false });
    } catch { setErreur({ texte: 'Le serveur n’a pas répondu · recharge la page.', horsLigne: true }); }
  }, [projectId]);

  useEffect(() => { if (!initial) void charger(); }, [charger, versionId, initial]);
  useEffect(() => {
    const cibles = focusApresVue.current;
    if (!cibles) return;
    focusApresVue.current = null;
    replacerFocus('si-perdu', ...cibles);
  }, [vue]);
  useEffect(() => {
    if (vue && !mode) {
      const voulu = vue.enAttente?.mode ?? vue.retenue?.mode ?? 'generative_scene';
      const m = vue.modes.find((x) => x.mode === voulu && x.pret) ?? vue.modes.find((x) => x.pret);
      if (m) setMode(m.mode);
    }
  }, [vue, mode]);
  useEffect(() => {
    if (!vue || !vue.jobs.some((j) => !j.terminal)) return;
    const t = setTimeout(() => { void charger(); }, RELECTURE_MS);
    return () => clearTimeout(t);
  }, [vue, charger]);
  useEffect(() => {
    if (!vue?.peutRelire) return;
    for (const j of vue.jobs) {
      if (j.etat === 'completed' && j.qualite === 'pending' && !controles.current.has(j.id)) {
        controles.current.add(j.id);
        // Un refus (issue incertaine, plafond…) est DIT, jamais avalé.
        void controlerMediaImage({ jobId: j.id }).then((r) => { if (!r.ok) setRetour({ ton: 'err', texte: r.message }); return charger(); }).catch(() => undefined);
      }
    }
  }, [vue, charger]);

  async function agir(nom: string, f: () => Promise<{ ok: true } | ErreurStudio>, succes: string) {
    if (operation.current || horsLigne) return;
    const tentative = nom === 'compiler' ? appel.commencer() : null;
    if (nom === 'compiler' && !tentative) return;
    operation.current = true; setEnCours(nom); setRetour(null);
    // Le second clic d'un geste payant fait disparaître la confirmation · le bouton du geste, pressé, reprend le focus.
    if (arme) { setArme(null); replacerFocus('si-perdu', `[data-bouton="${arme}"]`); }
    try {
      const r = await f();
      if (tentative) appel.terminer(tentative, resultatPayantIncertain(r));
      if (r.ok) { setRetour({ ton: 'ok', texte: succes }); toast(succes); } else setRetour({ ton: 'err', texte: messageErreur(r) });
    } catch {
      if (tentative) appel.terminer(tentative, true);
      setRetour({ ton: 'err', texte: tentative ? MESSAGE_APPEL_PAYANT : 'Le serveur n’a pas répondu · rien n’a été confirmé. Recharge avant de réessayer.', horsLigne: true });
    } finally {
      setEnCours(null); await charger(); operation.current = false;
      focusApresVue.current = apres(nom);
      replacerFocus('si-perdu', ...apres(nom));
    }
  }
  async function actualiser() {
    setRechargement(true);
    try { await charger(); } finally { setRechargement(false); replacerFocus('si-perdu', TITRE, '[data-bouton="actualiser"]'); }
  }

  if (nonActive) {
    return (
      <section className="tile sec" data-zone="parcours-image" data-etat="non-active">
        <div className="lbl"><Ic n="lock" />Génération d’images · non activée pour cet espace</div>
        <p className="muted" style={{ fontSize: '12.5px' }} role="status">{nonActive}</p>
        <p className="faint" style={{ fontSize: '11.5px', marginTop: 6 }}>Le produit, les références et l’éditeur de calques restent disponibles. L’ouverture se fait d’abord pour des espaces pilotes, puis pour tous après recette.</p>
      </section>
    );
  }
  if (!vue || erreur) {
    return (
      <section className="tile sec" data-zone="parcours-image" aria-busy={!erreur}>
        {erreur ? <Message ton="err" horsLigne={erreur.horsLigne}>{erreur.texte}</Message> : <p className="muted" style={{ fontSize: '12.5px' }}>Chargement de l’état de l’image…</p>}
        <p className="faint" style={{ fontSize: '11.5px', marginTop: 6 }}>Rien n’est lancé à l’ouverture de la page.</p>
        {erreur && (
          <div className="kc" style={{ marginTop: 8, alignItems: 'center' }}>
            <button className="btn sm" type="button" data-bouton="actualiser" style={CIBLE} aria-describedby={horsLigne ? `${id}-actualiser` : undefined}
              {...boutonAction({ presse: rechargement, occupe: rechargement, ferme: horsLigne, surClic: () => void actualiser() })}>{rechargement ? 'Actualisation…' : 'Actualiser l’état du visuel'}</button>
            {horsLigne && <RaisonFermee id={`${id}-actualiser`} cle="actualiser">{raisonFermeture(true)}</RaisonFermee>}
          </div>
        )}
      </section>
    );
  }

  const d = appel.bloque ? { ...vue.disponibilite, compilation: { disponible: false, raison: MESSAGE_APPEL_PAYANT } } : vue.disponibilite;
  const modeChoisi = vue.modes.find((m) => m.mode === mode);
  // Les raisons écrites à côté des boutons fermés · l'action en cours n'en est pas une (le bouton pressé le dit lui-même).
  const pe = vue.pubEntiere;
  const raisonEntiere = !pe ? 'Indisponible · relis l’état du visuel.' : !pe.prix ? `Indisponible · ${pe.motif}.` : pe.raisonSansCopie ? `Indisponible · ${pe.raisonSansCopie}` : '';
  // Lot L2 · un style CHOISI qui ne peut pas partir (retiré, changé de version, ou sans typographie en pub
  // entière) ferme la préparation AVANT tout clic payant, et offre ses sorties gratuites.
  const st = vue.style;
  const styleBloque = st?.statut === 'perime' ? { motif: st.motif, sorties: st.sorties }
    : st?.statut === 'valide' && typographie === 'entiere' && !st.modes.includes('entiere') ? { motif: motifStyleInadmis(st, 'entiere'), sorties: st.sorties } : null;
  const raisonCompiler = raisonFermeture(horsLigne, !d.compilation.disponible && `Indisponible · ${d.compilation.raison}`, !modeChoisi?.pret && 'Indisponible · choisis une méthode de création disponible.', typographie === 'entiere' && !!raisonEntiere && raisonEntiere, !!styleBloque && `Indisponible · ${styleBloque.motif}`);
  const retenueEntiere = vue.retenue?.typographie === 'entiere';
  const prixAffiche = retenueEntiere && pe?.prix ? pe.prix : vue.prix;
  const raisonRetenir = raisonFermeture(horsLigne, !d.retenir.disponible && d.retenir.raison);
  const raisonLancer = raisonFermeture(horsLigne, !d.lancement.disponible && d.lancement.raison);
  const ancienneFidele = vue.enAttente?.mode === 'faithful_composite';
  const propositionDisponible = !!vue.enAttente && !ancienneFidele;
  const verdictOk = !!vue.retenue && vue.retenue.verdict.ok;
  const raisonDevis = horsLigne ? raisonFermeture(true) : !vue.retenue ? 'Retiens d’abord une consigne compilée.' : !vue.retenue.verdict.ok ? vue.retenue.verdict.motif : !d.devis.disponible ? d.devis.raison : '';
  const titre = vue.jobs.some((j) => !j.terminal) ? 'Ton visuel est en cours de création' : vue.devis && verdictOk ? 'Générer ton visuel' : propositionDisponible ? 'Valide ta direction créative' : verdictOk ? 'Ton visuel est prêt à être généré' : 'Préparer ton visuel';
  const coutCompilation = mentionAppelTexte(regime, vue.coutCompilationUsd);

  const compiler = () => agir('compiler', async () => {
    setQuestions([]);
    const r = await compilerConsigneImage({ projectId, mode, ...(typographie === 'entiere' ? { typographie } : {}) });
    // Des questions · rien n'est compilé, le geste n'a pas réussi (même lecture que la V5).
    if (r.ok && r.statut === 'questions') {
      setQuestions(r.questions);
      return { ok: false, code: 'INVALID_SCHEMA', status: 422, message: 'La consigne n’est pas compilée · réponds aux questions dans le brief puis recompile.', targetIds: [], recoverable: true, traceId: '' } as ErreurStudio;
    }
    return r;
  }, 'Ta direction créative est prête à être relue.');
  // Lot L2 · la sortie gratuite d'un style bloqué · une proposition manuelle sur `brief.styleRef`, appliquée tout de suite.
  const sortirStyle = (s: SortieStyle) => agir(`style-${s.cle}`, async () => {
    const cree = await creerPropositionManuelle({ projectId, baseVersionId: vue.version.id, cible: 'brief', changes: [s.changement], explication: `${s.libelle} · style du projet, sans appel IA`, allowedPaths: ALLOWED_PATHS_BRIEF });
    if (!cree.ok) return cree;
    if (cree.statut !== 'proposee') return { ok: false, code: 'INVALID_SCHEMA', status: 422, message: 'Le style n’a pas pu être mis à jour · relis le projet.', targetIds: [], recoverable: true, traceId: '' } as ErreurStudio;
    const a = await appliquerProposition({ projectId, baseVersionId: vue.version.id, proposalId: cree.proposition.id });
    if (!a.ok) return a;
    router.refresh();
    return { ok: true };
  }, s.cle === 'reprendre' ? 'Style repris à sa version actuelle · tu peux préparer ton visuel.' : 'Style retiré · Jarvis suivra ton intention de style.');
  const retenir = (runId: string) => agir('retenir', async () => {
    const r = await retenirConsigneImage({ projectId, baseVersionId: vue.version.id, runId });
    if (!r.ok) return r;
    router.refresh();
    return demanderDevisImage({ projectId, controleVision: !!vue.controleVision?.disponible });
  }, 'Direction validée · vérifie le prix avant de générer.');
  const lancer = () => {
    const x = vue.devis;
    if (!x) return;
    void agir('lancer', () => approuverEtLancerImage({ quoteId: x.id, inputHash: x.inputHash, creditsAnnonces: x.credits, idempotencyKey: cleDuClic(x.id) }), 'Ton image est en cours de création · elle apparaîtra ici dès qu’elle sera prête.');
  };

  return (
    <section className="tile sec" data-zone="parcours-image" style={{ display: 'grid', gap: 12 }}>
      <div className="sech" style={{ margin: 0 }}><h2 data-titre="parcours-image" tabIndex={-1}>{titre}</h2><span className="faint" style={{ fontSize: '12.5px' }}>Jarvis prépare, tu vérifies le prix avant de lancer, puis le produit sur l’image</span></div>
      {appel.bloque && <div className="banner" role="status" style={{ margin: 0 }}><span className="orb" style={{ width: 32, height: 32, fontSize: '12.5px' }}>J</span><span>{MESSAGE_APPEL_PAYANT} <Lien href={`/studio/projets/${projectId}#taches`}>Voir le suivi</Lien></span></div>}
      {retour && <div data-retour={retour.ton === 'ok' ? 'ok' : 'refus'}><Message ton={retour.ton} horsLigne={retour.horsLigne}>{retour.texte}</Message></div>}
      <AnnonceLogos a={vue.logosAReimporter} />
      <small className="faint" style={{ fontSize: '11.5px' }}>Format {vue.format.largeur} × {vue.format.hauteur} · {vue.format.libelle}{vue.format.depuisBrief ? ' · lu dans le brief' : ' · défaut, le brief ne précise pas de format'}.</small>

      {!(propositionDisponible || verdictOk) && (
        <div style={{ display: 'grid', gap: 10 }} data-etape="consigne">
          <div className="kc" role="group" aria-label="Méthode de création">
            {vue.modes.map((m) => (
              <button key={m.mode} type="button" className="chip" aria-pressed={m.mode === mode} data-mode={m.mode} {...boutonAction({ occupe: !!enCours, ferme: !m.pret, surClic: () => setMode(m.mode) })}>
                {m.mode === 'faithful_composite' ? 'Conserver la photo du produit, créer le décor' : 'Créer une mise en scène à partir de la photo'}{m.pret ? '' : ' · indisponible'}
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gap: 6 }} data-etape="typographie">
            <div className="kc" role="group" aria-label="Textes de la pub">
              {(['calques', 'entiere'] as const).map((t) => (
                <button key={t} type="button" className="chip" style={CIBLE} aria-pressed={t === typographie} data-typographie={t}
                  aria-describedby={t === 'entiere' && raisonEntiere ? `${id}-entiere` : undefined}
                  {...boutonAction({ occupe: !!enCours, ferme: t === 'entiere' && !!raisonEntiere, surClic: () => setTypographie(t) })}>
                  {LIBELLES_TYPOGRAPHIE[t]}{t === TYPOGRAPHIE_PAR_DEFAUT ? ' · par défaut' : ''}
                </button>
              ))}
            </div>
            {raisonEntiere && <RaisonFermee id={`${id}-entiere`} cle="typographie-entiere">{raisonEntiere}</RaisonFermee>}
            {styleBloque && (
              <div className="sugg" data-zone="style-bloque">
                <p style={{ fontSize: '12.5px' }} data-champ="motif-style">{styleBloque.motif}</p>
                <div className="kc" style={{ marginTop: 8, alignItems: 'center' }}>
                  {styleBloque.sorties.map((s) => (
                    <button key={s.cle} className="btn sm" type="button" style={CIBLE} data-sortie-style={s.cle}
                      {...boutonAction({ presse: enCours === `style-${s.cle}`, occupe: !!enCours, ferme: horsLigne || !vue.peutRelire, surClic: () => void sortirStyle(s) })}>{s.libelle}</button>
                  ))}
                  <small className="faint" style={{ fontSize: '11.5px' }}>{vue.peutRelire ? 'Gratuit · aucun appel IA, seul le style du brief change.' : 'Tes droits ne permettent pas de modifier le brief.'}</small>
                </div>
              </div>
            )}
            <small className="faint" style={{ fontSize: '11.5px' }} data-champ="portee-typographie">{PORTEE_TYPOGRAPHIE[typographie].garantit} {PORTEE_TYPOGRAPHIE[typographie].reserve}</small>
            {typographie === 'entiere' && pe?.copie && (
              <div className="sugg" data-champ="copie-dessinee">
                <p style={{ fontSize: '12.5px' }}>Textes dessinés mot pour mot par le générateur{pe.libelleMoteur ? ` (${pe.libelleMoteur})` : ''}{pe.prix ? ` · une image · ${libelleCredits(pe.prix.credits)}` : ''}.</p>
                <CopieListe c={pe.copie} />
                {pe.formatServi && <small className="faint" style={{ display: 'block', fontSize: '11.5px', marginTop: 4 }} data-champ="format-servi">{pe.formatServi}</small>}
                {pe.ecartes.length > 0 && <small className="faint" style={{ display: 'block', fontSize: '11.5px', marginTop: 4 }} data-champ="textes-ecartes">Hors de l’image · {pe.ecartes.map((x) => `« ${x.texte} » (${x.raison})`).join(' · ')}</small>}
              </div>
            )}
          </div>
          {arme === 'compiler' ? (
            <div className="sugg" data-confirmation="compiler">
              <p style={{ fontSize: '12.5px' }}>{coutCompilation} · préparation uniquement, l’image sera facturée séparément.</p>
              <div className="kc" style={{ marginTop: 8, alignItems: 'center' }}>
                <button className="btn sm pri" type="button" data-bouton="confirmer-compiler" style={CIBLE} aria-describedby={raisonCompiler ? `${id}-compiler` : undefined}
                  {...boutonAction({ occupe: !!enCours, ferme: !!raisonCompiler, surClic: () => void compiler() })}>Confirmer la préparation</button>
                <button className="btn sm" type="button" style={CIBLE} onClick={() => { setArme(null); replacerFocus('toujours', '[data-bouton="compiler"]'); }}>Annuler</button>
              </div>
            </div>
          ) : (
            <div className="kc" style={{ alignItems: 'center' }}>
              <button className="btn sm pri" type="button" data-bouton="compiler" style={CIBLE} aria-describedby={raisonCompiler ? `${id}-compiler` : undefined}
                {...boutonAction({ presse: enCours === 'compiler', occupe: !!enCours, ferme: !!raisonCompiler, surClic: () => { setArme('compiler'); replacerFocus('toujours', '[data-bouton="confirmer-compiler"]'); } })}><Ic n="spark" />{enCours === 'compiler' ? 'Jarvis prépare…' : 'Préparer mon visuel avec Jarvis'}</button>
              <small className="faint" style={{ fontSize: '11.5px' }} data-cout="compilation">{coutCompilation} · préparation uniquement, l’image sera facturée séparément.</small>
            </div>
          )}
          {raisonCompiler && <RaisonFermee id={`${id}-compiler`} cle="compiler" data-indisponible={d.compilation.disponible ? undefined : 'compilation'}>{raisonCompiler}</RaisonFermee>}
          {questions.length > 0 && (
            <div className="sugg" data-champ="questions">
              <p style={{ fontSize: '12.5px' }}>La consigne n’est pas compilée · il manque des informations.</p>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: '12.5px' }}>{questions.map((q) => <li key={q}>{q}</li>)}</ul>
              <Lien className="btn sm" href={`/studio/projets/${projectId}#brief`} style={{ marginTop: 8 }}>Préciser le brief</Lien>
            </div>
          )}
        </div>
      )}

      {ancienneFidele && <Message ton="info">Cette ancienne direction demandait une conservation exacte de la photo, non disponible ici. Pour une mise en scène, prépare une nouvelle direction avec Jarvis · son coût est indiqué avant le clic.</Message>}
      {propositionDisponible && vue.enAttente && (
        <div className="sugg" data-consigne="en-attente">
          <div className="rights"><strong style={{ fontSize: 13 }}>La direction proposée pour ton image</strong><span className="pill c">À valider</span></div>
          <DetailsConsigne c={vue.enAttente} />
          <div className="kc" style={{ marginTop: 8, alignItems: 'center' }}>
            <button className="btn sm pri" type="button" data-bouton="retenir" style={CIBLE} aria-describedby={raisonRetenir ? `${id}-retenir` : undefined}
              {...boutonAction({ presse: enCours === 'retenir', occupe: !!enCours, ferme: !!raisonRetenir, surClic: () => void retenir(vue.enAttente!.runId) })}>{enCours === 'retenir' ? 'Enregistrement…' : 'Valider et voir le prix'}</button>
            {raisonRetenir ? <RaisonFermee id={`${id}-retenir`} cle="retenir">{raisonRetenir}</RaisonFermee> : <small className="faint" style={{ fontSize: '11.5px' }}>Validation gratuite · aucune génération.</small>}
          </div>
        </div>
      )}
      {vue.retenue ? (
        <details className="sugg" data-consigne="retenue" data-pret={vue.retenue.verdict.ok ? 'oui' : 'non'}>
          <summary style={{ cursor: 'pointer', fontSize: '12.5px' }}><span className={`pill ${vue.retenue.verdict.ok ? 'g' : 'w'}`}>{vue.retenue.verdict.ok ? 'Prête' : 'Bloquée'}</span> Direction créative validée</summary>
          {!vue.retenue.verdict.ok && <p style={{ fontSize: '12.5px', marginTop: 6 }} data-champ="verdict">{vue.retenue.verdict.motif}</p>}
          <DetailsConsigne c={vue.retenue} />
        </details>
      ) : !vue.enAttente && <small className="faint" style={{ fontSize: '11.5px' }} data-consigne="aucune">Aucune consigne retenue pour ce projet.</small>}

      {verdictOk && (
        <div style={{ display: 'grid', gap: 8 }} data-etape="devis">
          <div className="lbl" style={{ margin: 0 }}>Prix de ton image</div>
          <p style={{ fontSize: '12.5px' }} data-prix="annonce">Une image · {libellePrix(prixAffiche)} · {retenueEntiere ? `pub entière${pe?.libelleMoteur ? `, ${pe.libelleMoteur}` : ''}, prix du catalogue` : 'barème du produit'}.</p>
          {vue.controleVision?.disponible && (
            <button type="button" className="chip" style={CIBLE} aria-pressed={controleVision} data-case="controle-vision" onClick={() => setControleVision((c) => !c)}>
              <Ic n={controleVision ? 'check' : 'x'} />{retenueEntiere && pe
                ? libelleCaseRelecturePubEntiere(creditsAppelAnnonceMicros(regime, pe.borneControleParImageUsdMicros))
                : libelleCaseControleVisuel(creditsAppelAnnonceMicros(regime, vue.controleVision.borneParImageUsdMicros))}
            </button>
          )}
          {retenueEntiere && !vue.controleVision?.disponible && <small className="faint" style={{ fontSize: '11.5px' }} data-champ="sans-relecture">Relecture indisponible ici · la pub entière sera livrée sans relecture automatique, relis-la toi-même.</small>}
          <div className="kc" style={{ alignItems: 'center' }}>
            <button className="btn sm" type="button" data-bouton="devis" style={CIBLE} aria-describedby={raisonDevis ? `${id}-devis` : undefined}
              {...boutonAction({ presse: enCours === 'devis', occupe: !!enCours, ferme: !d.devis.disponible || horsLigne, surClic: () => void agir('devis', () => demanderDevisImage({ projectId, controleVision: !!vue.controleVision?.disponible && controleVision }), 'Devis prêt · relis le prix avant d’approuver.') })}>
              {enCours === 'devis' ? 'Calcul du prix…' : vue.devis ? 'Actualiser le prix' : 'Voir le prix de la génération'}
            </button>
            {raisonDevis ? <RaisonFermee id={`${id}-devis`} cle="devis">{raisonDevis}</RaisonFermee> : <small className="faint" style={{ fontSize: '11.5px' }}>{`Le devis ne débite rien · il fige le prix pendant ${Math.round(VALIDITE_DEVIS_MS / 60_000)} minutes.`}</small>}
          </div>
          {vue.devis && (
            <div className="sugg" data-devis={vue.devis.id}>
              <p style={{ fontSize: '12.5px' }} data-prix="devis">Devis · {libelleCredits(vue.devis.credits)} · {phraseCreditsDevis(vue.devis.credits)} · valable jusqu’à {heure(vue.devis.expiresAt)}.</p>
              {vue.devis.lignes.length > 1 && (
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: '11.5px' }} data-lignes="devis">
                  {vue.devis.lignes.map((l, i) => <li key={i} data-ligne-nature={l.natureCout}>{l.libelle} · {l.credits > 0 ? libelleCredits(l.credits) : MENTION_INCLUS}</li>)}
                </ul>
              )}
              <div className="kc" style={{ marginTop: 8, alignItems: 'center' }}>
                {arme === 'lancer'
                  ? <>
                    <button className="btn sm pri" type="button" data-confirmation="lancer" style={CIBLE} aria-describedby={raisonLancer ? `${id}-lancer` : undefined}
                      {...boutonAction({ occupe: !!enCours, ferme: !!raisonLancer, surClic: lancer })}>{`Confirmer · débiter ${libelleCredits(vue.devis.credits)}`}</button>
                    <button className="btn sm" type="button" style={CIBLE} onClick={() => { setArme(null); replacerFocus('toujours', '[data-bouton="lancer"]'); }}>Annuler</button>
                  </>
                  : <button className="btn sm pri" type="button" data-bouton="lancer" style={CIBLE} aria-describedby={raisonLancer ? `${id}-lancer` : undefined}
                    {...boutonAction({ presse: enCours === 'lancer', occupe: !!enCours, ferme: !!raisonLancer, surClic: () => { setArme('lancer'); replacerFocus('toujours', '[data-confirmation="lancer"]'); } })}><Ic n="spark" />{enCours === 'lancer' ? 'Lancement…' : `Générer mon visuel · ${libelleCredits(vue.devis.credits)}`}</button>}
                {raisonLancer ? <RaisonFermee id={`${id}-lancer`} cle="lancer">{raisonLancer}</RaisonFermee> : <small className="faint" style={{ fontSize: '11.5px' }}>{`Débite ${libelleCredits(vue.devis.credits)} au second clic · rendus si aucune image n’est livrée.`}</small>}
              </div>
            </div>
          )}
          {!d.lancement.disponible && !vue.devis && <small className="faint" style={{ fontSize: '11.5px' }} data-indisponible="lancement">Lancement indisponible · {d.lancement.raison}</small>}
        </div>
      )}

      {vue.jobs.length === 0 && <small className="faint" style={{ fontSize: '11.5px' }} data-etat="sans-job">Aucune génération lancée pour ce projet.</small>}
      {vue.jobs.length > 0 && (
        <div style={{ display: 'grid', gap: 10 }} data-etape="generation">
          <div className="lbl" style={{ margin: 0 }}>Tes visuels</div>
          {vue.jobs.map((j) => <CarteJob key={j.id} j={j} vue={vue} enCours={enCours} horsLigne={horsLigne} devisPossible={d.devis.disponible}
            surAnnuler={() => void agir(`annuler:${j.id}`, () => annulerJob({ jobId: j.id }), 'Annulation demandée.')}
            surRelire={(constats) => void agir(`relire:${j.id}`, () => trancherComposants({ jobId: j.id, constats }), 'Relecture enregistrée.')}
            surDecider={(vers) => void agir(vers === 'passed' ? `accepter:${j.id}` : `ecarter:${j.id}`, () => (vers === 'passed'
              ? accepterMedia({ jobId: j.id, raison: 'Pub entière relue « à reprendre », acceptée par une personne' })
              : rejeterMedia({ jobId: j.id, raison: 'Pub entière écartée après relecture' })), vers === 'passed' ? 'Pub acceptée.' : 'Pub écartée.')} />)}
        </div>
      )}
    </section>
  );
}

function DetailsConsigne({ c }: { c: ConsigneVue }) {
  return (
    <div style={{ display: 'grid', gap: 4, marginTop: 6, fontSize: '12.5px' }}>
      <p data-champ="instruction">{c.generationInstruction}</p>
      <small className="faint" style={{ fontSize: '11.5px' }}>Mode · {c.libelleMode} · format {c.format.largeur} × {c.format.hauteur} · compilée le {date(c.compileeLe)}</small>
      {c.libelleTypographie && <small className="faint" style={{ fontSize: '11.5px' }} data-champ="typographie">Textes · {c.libelleTypographie}</small>}
      {c.copie && <CopieListe c={c.copie} />}
      {c.limitesPubEntiere && c.limitesPubEntiere.length > 0 && <small className="faint" style={{ fontSize: '11.5px' }} data-champ="limites-pub-entiere">{c.limitesPubEntiere.join(' ')}</small>}
      {c.protectedComponents.length > 0 && <small className="faint" style={{ fontSize: '11.5px' }} data-champ="proteges">Composants protégés · {c.protectedComponents.join(', ')}.</small>}
      {c.negativeConstraints.length > 0 && <small className="faint" style={{ fontSize: '11.5px' }} data-champ="interdits">À éviter · {c.negativeConstraints.join(' · ')}</small>}
      <small className="faint" style={{ fontSize: '11.5px' }} data-champ="liaisons">
        {c.liaisons.length
          ? `Fichiers transmis au fournisseur · ${c.liaisons.map((l) => `${l.libelle} (rôle ${LIBELLES_ROLE[l.role as RoleReference] ?? l.role}, portée ${LIBELLES_PORTEE[l.scope as PorteeReference] ?? l.scope})`).join(' ; ')}.`
          : 'Aucun fichier transmis au fournisseur · génération à partir du texte seul.'}
      </small>
    </div>
  );
}

/** La copie dessinée, rôle par rôle · ce que la relecture comparera mot pour mot. */
function CopieListe({ c }: { c: CopieDessinee }) {
  const lignes: Array<[string, string]> = [['Accroche', c.headline], ...(c.subhead ? [['Sous-titre', c.subhead] as [string, string]] : []), ...c.benefits.map((b, i) => [`Puce ${i + 1}`, b] as [string, string]), ...(c.cta ? [['Bouton', c.cta] as [string, string]] : [])];
  return <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: '12.5px' }} data-champ="copie">{lignes.map(([r, t]) => <li key={r}>{r} · « {t} »</li>)}</ul>;
}

/**
 * Pub entière · le verdict de la relecture sur le rendu · « à reprendre » dit
 * pourquoi et n'est pas définitif : la personne accepte quand même ou écarte
 * (`deciderQualite`). Aucune reprise automatique. Une relecture absente dit sa
 * VRAIE raison (pas au devis, non enregistrée, ou le motif écrit par le serveur).
 */
function RelectureJob({ j, enCours, horsLigne, surDecider }: { j: JobImageVue; enCours: string | null; horsLigne: boolean; surDecider: (vers: 'passed' | 'rejected') => void }) {
  const id = useId();
  if (!j.pubEntiere || j.etat !== 'completed') return null;
  const r = j.relecture;
  if (!r) {
    const texte = j.qualite === 'pending' && j.relectureAuDevis ? 'Pub entière · relecture en attente.'
      : !j.relectureAuDevis ? 'Pub entière · non relue (la relecture n’était pas au devis) · relis les textes toi-même.'
      : 'Pub entière · relecture au devis mais non enregistrée · relis les textes toi-même.';
    return <small className="faint" style={{ display: 'block', fontSize: '11.5px' }} data-relecture-pub="aucune">{texte}</small>;
  }
  const raisonDecider = raisonFermeture(horsLigne);
  return (
    <div style={{ marginTop: 4 }} data-relecture-pub={r.statut}>
      <small style={{ display: 'block', fontSize: '11.5px' }}><span className={`pill ${r.statut === 'conforme' ? 'g' : 'w'}`}>{r.libelle}</span>{r.statut === 'a_reprendre' ? ' Raison' : ''}</small>
      {r.raisons.length > 0 && <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: '11.5px' }} data-champ="raisons-relecture">{r.raisons.map((x) => <li key={x}>{x}</li>)}</ul>}
      {r.nonVerifie.length > 0 && <small className="faint" style={{ display: 'block', fontSize: '11.5px' }}>Non vérifié · {r.nonVerifie.join(' · ')}</small>}
      {r.statut === 'a_reprendre' && <small className="faint" style={{ display: 'block', fontSize: '11.5px' }}>Aucune reprise automatique · pour régénérer, redemande un prix, rien n’est débité sans ton accord.</small>}
      {r.statut !== 'conforme' && j.qualite === 'requires_review' && (
        <div className="kc" style={{ marginTop: 6, alignItems: 'center' }} data-decision-pub={j.id}>
          <button className="btn sm" type="button" data-bouton="accepter-pub" style={CIBLE} aria-describedby={raisonDecider ? `${id}-decider` : undefined}
            {...boutonAction({ presse: enCours === `accepter:${j.id}`, occupe: !!enCours, ferme: !!raisonDecider, surClic: () => surDecider('passed') })}>Accepter quand même</button>
          <button className="btn sm" type="button" data-bouton="ecarter-pub" style={CIBLE} aria-describedby={raisonDecider ? `${id}-decider` : undefined}
            {...boutonAction({ presse: enCours === `ecarter:${j.id}`, occupe: !!enCours, ferme: !!raisonDecider, surClic: () => surDecider('rejected') })}>Écarter cette pub</button>
          {raisonDecider && <RaisonFermee id={`${id}-decider`} cle="decider-pub">{raisonDecider}</RaisonFermee>}
        </div>
      )}
    </div>
  );
}

function CarteJob({ j, vue, enCours, horsLigne, devisPossible, surAnnuler, surRelire, surDecider }: {
  j: JobImageVue; vue: VueParcoursImage; enCours: string | null; horsLigne: boolean; devisPossible: boolean;
  surAnnuler: () => void; surRelire: (constats: Array<{ composant: string; present: boolean | null }>) => void;
  surDecider: (vers: 'passed' | 'rejected') => void;
}) {
  const [choix, setChoix] = useState<Record<string, boolean>>({});
  const id = useId();
  const complet = vue.composantsObligatoires.every((c) => typeof choix[c] === 'boolean');
  const raisonRelire = raisonFermeture(horsLigne, !complet && 'Choisis « Présent » ou « Absent » pour chaque composant.');
  const raisonAnnuler = raisonFermeture(horsLigne);
  return (
    <div className="prow" data-job={j.id} data-etat-job={j.etat} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
      {j.media && <img src={j.media.url} alt={`Image générée${j.media.largeur && j.media.hauteur ? `, ${j.media.largeur} × ${j.media.hauteur}` : ''}`} loading="lazy" />}
      <div className="t">
        <strong style={{ fontSize: '12.5px' }}><span className={`pill ${CLASSE_ETAT[j.etat] ?? 'c'}`}>{j.libelleEtat}</span> <span data-champ="message">{detailSansEtat(j.libelleEtat, j.message)}</span></strong>
        <small className="faint" style={{ display: 'block', fontSize: '11.5px' }}>Lancée le {date(j.creeLe)} · {libelleCredits(j.creditsReserves)} réservé{j.creditsReserves > 1 ? 's' : ''}{j.creditsRendus ? ` · ${libelleCredits(j.creditsRendus)} rendu${j.creditsRendus > 1 ? 's' : ''}` : ''}</small>
        {j.raisonEchec && <small style={{ display: 'block', fontSize: '11.5px' }} data-champ="raison">Raison · {j.raisonEchec}</small>}
        {j.media && <small className="faint" style={{ display: 'block', fontSize: '11.5px' }}>Ton image est enregistrée dans le projet.</small>}
        {j.media && <small style={{ display: 'block', fontSize: '11.5px' }}><span className={`pill ${CLASSE_QUALITE[j.qualite] ?? ''}`} data-qualite={j.qualite}>Qualité</span> {j.libelleQualite}</small>}
        <RelectureJob j={j} enCours={enCours} horsLigne={horsLigne} surDecider={surDecider} />
        {!j.media && j.etat === 'completed' && <small style={{ display: 'block', fontSize: '11.5px' }}>Le fichier n’est pas lisible dans les médias du projet · écris au support avec l’identifiant {j.id}.</small>}
        {j.qualite === 'requires_review' && vue.peutRelire && vue.composantsObligatoires.length > 0 && (
          <div className="sugg" data-relecture={j.id} style={{ marginTop: 8, display: 'grid', gap: 6 }}>
            <span style={{ fontSize: '12.5px' }}>Relis les composants obligatoires · aucun n’est présumé présent.</span>
            {vue.composantsObligatoires.map((c) => (
              <div className="kc" key={c} role="group" aria-label={`Composant ${c}`}>
                <span style={{ fontSize: '12.5px', minWidth: 120 }}>{c}</span>
                {([true, false] as const).map((v) => <button key={String(v)} type="button" className="chip" aria-pressed={choix[c] === v} onClick={() => setChoix((p) => ({ ...p, [c]: v }))}>{v ? 'Présent' : 'Absent'}</button>)}
              </div>
            ))}
            <div className="kc" style={{ alignItems: 'center' }}>
              <button className="btn sm" type="button" data-bouton="relire" style={CIBLE} aria-describedby={raisonRelire ? `${id}-relire` : undefined}
                {...boutonAction({ presse: enCours === `relire:${j.id}`, occupe: !!enCours, ferme: !!raisonRelire, surClic: () => surRelire(vue.composantsObligatoires.map((c) => ({ composant: c, present: choix[c] ?? null }))) })}>{enCours === `relire:${j.id}` ? 'Enregistrement…' : 'Enregistrer la relecture'}</button>
              {raisonRelire && <RaisonFermee id={`${id}-relire`} cle="relire">{raisonRelire}</RaisonFermee>}
            </div>
          </div>
        )}
      </div>
      <div className="kc" style={{ alignItems: 'center' }}>
        {j.media && <a className="btn sm" href={j.media.url} download style={CIBLE}>Télécharger mon visuel</a>}
        {j.media && <Lien className="btn sm" href={`/studio/projets/${vue.projet.id}/image`} style={CIBLE}>Modifier dans l’éditeur</Lien>}
        {j.annulable && devisPossible && <button className="btn sm" type="button" data-bouton="annuler" style={CIBLE} title="Si l’envoi est déjà parti, le fournisseur peut facturer · le coût réel est réconcilié" aria-describedby={raisonAnnuler ? `${id}-annuler` : undefined}
          {...boutonAction({ presse: enCours === `annuler:${j.id}`, occupe: !!enCours, ferme: !!raisonAnnuler, surClic: surAnnuler })}>{enCours === `annuler:${j.id}` ? 'Annulation…' : 'Annuler la génération'}</button>}
        {j.annulable && devisPossible && raisonAnnuler && <RaisonFermee id={`${id}-annuler`} cle="annuler">{raisonAnnuler}</RaisonFermee>}
      </div>
    </div>
  );
}
