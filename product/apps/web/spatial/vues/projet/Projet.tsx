'use client';

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { COULOIR_MIN, NOEUD_MIN_PILE, VIDE_COULOIR, dispositionCouloirs, elementsCouloir, largeurFrise, placementPanneauJarvis, rechercheDisposition, repliPossible, replierPerdants, type CibleJarvisNoeud, type ModeDispositionProjet, type NoeudSpatial, type PlacementPanneau } from '@tiktrends/core';
import { EnTete, Ic, Lien, Vue } from '../../communs';
import { Noeud } from './briques';
import { useNaviguer } from './naviguer';
import { PanneauJarvis } from './PanneauJarvis';
import { CanvasLibre } from './CanvasLibre';
import { OngletBrief } from './OngletBrief';
import { OngletCreations } from './OngletCreations';
import { OngletActivite } from './OngletActivite';
import type { OngletProjet, PropsProjet } from './types';

/**
 * La fiche d'un projet · `docs/spatial/reference/projet.html`, balisage à
 * l'identique (en-tête, `wshead`, canvas en couloirs, panneau Jarvis).
 *
 * Les trois onglets de la maquette portent TOUT ce que la fiche V5 portait :
 *  · « Brief & références » · brief, hypothèse, références, produit, fiche
 *    marque, ce qui manque, propositions (demander, relire, appliquer,
 *    rejeter), historique des versions, export du brief, ateliers du projet
 *    (produit, textes, identités et voix, image, vidéo, export) ;
 *  · « Canvas » · la LIGNÉE réelle (brief → hypothèse → créations → mesure →
 *    itération) et la conversation Jarvis liée au projet ;
 *  · « Créations » · lots et sorties livrées avec leur état réel (en file, en
 *    cours, échec, prête), variantes et tests, tâches.
 *
 * Le canvas a deux dispositions · les COULOIRS fixes de la maquette (par
 * défaut) et la disposition LIBRE (« Disposition libre », `?disposition=libre`) ·
 * le canvas métier de la V5, cartes déplaçables à la souris et au clavier,
 * disposition personnelle enregistrée par les actions V5 (`CanvasLibre`).
 *
 * Changer d'onglet n'écrit rien. Aucune génération n'est lancée d'ici · le
 * geste « Générer… » ouvre la préparation, où le devis est montré avant tout.
 * Le couloir « Itération » porte, pour chaque variante testée gagnante, le
 * geste « Itérer · choisir la variable » (écran Itérer, pub présélectionnée) ·
 * vide, il dit pourquoi (`iterationVide`).
 */

const ONGLETS: ReadonlyArray<{ cle: OngletProjet; libelle: string }> = [
  { cle: 'brief', libelle: 'Brief & références' },
  { cle: 'canvas', libelle: 'Canvas' },
  { cle: 'crea', libelle: 'Créations' },
];

const ANCRES: Record<string, OngletProjet> = { '#brief': 'brief', '#propositions': 'brief', '#canvas': 'canvas', '#creations': 'crea', '#variantes': 'crea', '#taches': 'crea', '#activite': 'activite', '#journal': 'activite', '#commentaires': 'activite' };

/** Lot 10 · quatrième onglet, HORS maquette · offert seulement quand la page a lu l'activité (`p.activite`). */
const ONGLET_ACTIVITE = { cle: 'activite' as const, libelle: 'Activité' };

/** La largeur de la boîte de contenu (sans les marges intérieures), lue tout de suite · 0 si l'élément n'est pas mis en page. */
function largeurContenu(el: HTMLElement): number {
  const cs = getComputedStyle(el);
  return Math.round(el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
}

/**
 * La largeur de contenu d'un élément VIVANT, suivie aux redimensionnements ·
 * `null` tant qu'elle n'est pas mesurée (rendu serveur). L'élément n'existe
 * que sur l'onglet Canvas · la ref de rappel le suit quand il naît, meurt
 * (Brief, Activité) et renaît · l'observateur est rebranché sur l'élément du
 * moment, jamais laissé sur un élément détaché. Lue au montage avant que le
 * navigateur ne peigne (`useLayoutEffect`) · pas de saut en navigation
 * client ; `relire` la fait relire quand la mise en page autour change.
 * Une largeur nulle (élément détaché ou caché) n'est jamais retenue.
 */
function useLargeurContenu(relire?: unknown) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [largeur, setLargeur] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!el) return;
    const lue = largeurContenu(el);
    if (lue > 0) setLargeur(lue);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entrees) => { const w = entrees[0]?.contentRect.width; if (typeof w === 'number' && w > 0) setLargeur(Math.round(w)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, relire]);
  return [setEl, largeur] as const;
}

/**
 * La mise en page des couloirs (`mise-en-page.ts`, noyau) · en FRISE, les
 * couloirs se partagent la largeur sans descendre sous `COULOIR_MIN` ; en
 * PILE, un couloir par rangée, ses nœuds en grille. En pile, la flèche de la
 * maquette (`.lane::after`, posée à droite du couloir) est rognée par le
 * couloir lui-même · elle sortirait du plateau et le ferait défiler de côté.
 */
function stylesCouloirs(disposition: 'frise' | 'pile', n: number) {
  const grille = `repeat(auto-fill, minmax(min(100%, ${NOEUD_MIN_PILE}px), 1fr))`;
  return disposition === 'frise'
    ? { lanes: { gridTemplateColumns: `repeat(${n}, minmax(${COULOIR_MIN}px, 1fr))`, minWidth: largeurFrise(n) } satisfies CSSProperties, lane: undefined, pleine: undefined, groupe: undefined }
    : {
      lanes: { gridTemplateColumns: 'minmax(0, 1fr)', minWidth: 0, gap: 24 } satisfies CSSProperties,
      lane: { gridTemplateColumns: grille, overflowX: 'clip', paddingInline: 6 } satisfies CSSProperties,
      pleine: { gridColumn: '1 / -1' } satisfies CSSProperties,
      groupe: { gridColumn: '1 / -1', gridTemplateColumns: grille } satisfies CSSProperties,
    };
}

export function Projet(p: PropsProjet) {
  const [onglet, setOnglet] = useState<OngletProjet>(p.ongletInitial ?? 'canvas');
  const [replie, setReplie] = useState(false);
  // « Cibler Jarvis » depuis un nœud · ouvre « Brief & références » sur le formulaire de propositions, cible choisie, rien d'envoyé.
  const [cibleJarvis, setCibleJarvis] = useState<(CibleJarvisNoeud & { jeton: number }) | null>(null);
  const cibler = (c: CibleJarvisNoeud) => { setCibleJarvis((p) => ({ ...c, jeton: (p?.jeton ?? 0) + 1 })); setOnglet('brief'); };
  const naviguer = useNaviguer();
  const libreOk = p.libre?.ok ? p.libre.canvas : null;
  const [disposition, setDisposition] = useState<ModeDispositionProjet>(libreOk && p.dispositionInitiale === 'libre' ? 'libre' : 'couloirs');
  // Le mode vit dans l'adresse · rien n'est écrit en base, l'historique n'est pas allongé.
  const basculerDisposition = () => {
    const mode: ModeDispositionProjet = disposition === 'libre' ? 'couloirs' : 'libre';
    setDisposition(mode);
    try { window.history.replaceState(window.history.state, '', `${window.location.pathname}${rechercheDisposition(window.location.search, mode)}${window.location.hash}`); } catch { /* navigateur sans historique */ }
  };

  // Une ancre (lien de tâche, retour de l'atelier, « Voir le journal ») ouvre l'onglet qui la porte.
  const aActivite = !!p.activite;
  useEffect(() => {
    const lire = () => { const o = ANCRES[window.location.hash]; if (o && (o !== 'activite' || aActivite)) setOnglet(o); };
    lire();
    window.addEventListener('hashchange', lire);
    return () => window.removeEventListener('hashchange', lire);
  }, [aActivite]);

  const repli = useMemo(() => repliPossible(p.couloirs), [p.couloirs]);
  const id = useId();
  const raisons = { generer: `${id}-generer`, replier: `${id}-replier`, libre: `${id}-libre` };
  const couloirs = useMemo(() => replierPerdants(p.couloirs, replie && repli.possible), [p.couloirs, replie, repli.possible]);
  const nCouloirs = couloirs.length;
  // `.ws` mesurée décide du panneau (dessous seulement s'il rend la frise possible) ; le plateau mesuré, de la frise ou de la pile.
  // Disposition libre · aucun couloir à rendre possible, le panneau reste à côté. Sinon, le placement affiché tient lieu
  // d'hystérésis (`MARGE_DEFILEMENT`) · la barre de défilement que le panneau fait paraître ne le fait pas remonter.
  const [refWs, largeurWs] = useLargeurContenu();
  const panneauAffiche = useRef<PlacementPanneau>('cote');
  const panneau: PlacementPanneau = disposition === 'libre' && libreOk ? 'cote' : placementPanneauJarvis(largeurWs, nCouloirs, panneauAffiche.current);
  useLayoutEffect(() => { panneauAffiche.current = panneau; }, [panneau]);
  const [refPlateau, interieur] = useLargeurContenu(panneau);
  const dispositionLue = dispositionCouloirs(interieur, nCouloirs);
  const mise = stylesCouloirs(dispositionLue, nCouloirs);
  const noeud = (n: NoeudSpatial) => (
    <Noeud key={n.id} n={n} geste={n.cible && (
      // Un « Cibler Jarvis » par nœud · le nom dit LEQUEL (il commence par le mot affiché).
      <button className="pill c" type="button" data-cibler-jarvis={n.cible.cible} style={{ justifySelf: 'start' }} aria-label={`Cibler Jarvis · ${n.titre ?? n.etiquette}`}
        title="Choisit cette cible dans les propositions · rien n’est envoyé" onClick={() => cibler(n.cible!)}><Ic n="spark" />Cibler Jarvis</button>
    )} />
  );

  return (
    <Vue>
      <EnTete titre={p.projet.titre} sous={p.projet.sousTitre} />
      <div className="wshead">
        <div className="seg" role="group" aria-label="Vue du projet">
          {(p.activite ? [...ONGLETS, ONGLET_ACTIVITE] : ONGLETS).map((o) => (
            <button key={o.cle} type="button" data-ptab={o.cle} aria-pressed={onglet === o.cle} onClick={() => setOnglet(o.cle)}>{o.libelle}</button>
          ))}
        </div>
        {p.retourVeille && <Lien className="btn sm" href={p.retourVeille.href} data-retour-veille=""><Ic n="back" />Revenir à la recherche de Veille{p.retourVeille.terme ? ` · « ${p.retourVeille.terme} »` : ''}</Lien>}
        <span className={`pill ${p.pastille.classe}`} style={{ marginLeft: 'auto' }}><Ic n={p.pastille.icone} />{p.pastille.libelle}</span>
        {p.demanderJarvis && <Lien className="btn sm" href={p.demanderJarvis.href} data-demander-jarvis="projet" title="Ouvre Jarvis en plein écran avec ce projet joint · la question est préparée, l’envoi reste à toi"><Ic n="spark" />Demander à Jarvis</Lien>}
        {p.exporterHref && <Lien className="btn sm" href={p.exporterHref}><Ic n="down" />Exporter</Lien>}
      </div>

      {onglet === 'canvas' && (
        // Le panneau Jarvis passe sous le plateau seulement quand cela rend la frise possible (`placementPanneauJarvis`, noyau) ·
        // à côté sinon, la feuille de la maquette décide (`.ws` en grille, panneau dessous sous 1100 px de fenêtre).
        <div className="ws" ref={refWs} data-panneau-jarvis={panneau} style={panneau === 'dessous' ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}>
          <div className="board" ref={refPlateau} data-disposition-couloirs={dispositionLue}>
            <div className="btool">
              {/* Une puce fermée reste FOCALISABLE (`aria-disabled`, atténuée par la feuille, clic ignoré) et dit pourquoi
                  en toutes lettres sous la barre (`aria-describedby`) · le `title` ne se lit ni au doigt ni au clavier. */}
              <button className="chip" type="button" data-puce="generer" aria-disabled={!p.generer.href || undefined} aria-describedby={!p.generer.href && p.generer.raison ? raisons.generer : undefined}
                title={p.generer.href ? 'Ouvre la préparation · le devis est montré avant tout lancement' : undefined}
                onClick={() => { if (p.generer.href) naviguer(p.generer.href); }}>
                <Ic n="spark" />{p.generer.libelle}
              </button>
              {disposition === 'couloirs' && (
                <button className="chip" type="button" data-fold="" aria-pressed={replie && repli.possible} aria-disabled={!repli.possible || undefined} aria-describedby={!repli.possible && repli.raison ? raisons.replier : undefined}
                  title={repli.possible ? 'Masque les créations battues par une mesure' : undefined}
                  onClick={() => { if (repli.possible) setReplie((r) => !r); }}>Replier les perdants</button>
              )}
              {p.libre && (
                <button className="chip" type="button" data-disposition-libre="" aria-pressed={disposition === 'libre'} aria-disabled={!libreOk || undefined} aria-describedby={libreOk ? undefined : raisons.libre}
                  title={p.libre.ok ? 'Déplace les cartes du canvas · ta disposition est enregistrée pour toi seul' : undefined}
                  onClick={() => { if (libreOk) basculerDisposition(); }}><Ic n="grid" />Disposition libre</button>
              )}
              {disposition === 'couloirs' && <span className="faint" style={{ marginLeft: 'auto', fontSize: '11.5px' }}>{p.aideCanvas}</span>}
            </div>
            {!p.generer.href && p.generer.raison && <p className="faint" id={raisons.generer} data-raison-ferme="generer" style={{ fontSize: '11.5px', margin: '0 0 10px' }}>{p.generer.raison}</p>}
            {disposition === 'couloirs' && !repli.possible && repli.raison && <p className="faint" id={raisons.replier} data-raison-ferme="replier" style={{ fontSize: '11.5px', margin: '0 0 10px' }}>{repli.raison}</p>}
            {p.libre && !p.libre.ok && <p className="faint" id={raisons.libre} data-libre-raison="" style={{ fontSize: '11.5px', margin: '0 0 10px' }}>{p.libre.raison}</p>}
            {disposition === 'libre' && libreOk ? <CanvasLibre c={libreOk} cibler={cibler} /> : (
            <div className="lanes" style={mise.lanes}>
              {couloirs.map((c) => (
                <div className="lane" key={c.cle} style={mise.lane}>
                  <span className="lh" style={mise.pleine}>{c.titre}</span>
                  {/* Lot 11 · un groupe de lot (calculé, jamais saisi) est un CADRE autour de ses membres · hors maquette, seul écart du couloir. */}
                  {elementsCouloir(c).map((e) => (e.type === 'noeud' ? noeud(e.noeud) : (
                    <div key={e.groupe.id} data-groupe-lot={e.groupe.id} data-nature={e.groupe.nature} role="group" aria-label={`${e.groupe.titre} · ${e.noeuds.length} nœud${e.noeuds.length > 1 ? 's' : ''}`}
                      style={{ display: 'grid', gap: '10px', padding: '8px', borderRadius: '22px', border: '1px dashed var(--edge)', background: 'var(--glass2)', ...mise.groupe }}>
                      {e.groupe.nature === 'test' && (
                        <div data-groupe-entete="" style={{ display: 'grid', gap: '4px', padding: '2px 4px', fontSize: '11.5px', color: 'var(--fg2)', ...mise.pleine }}>
                          <span style={{ font: '700 10px/1 var(--sf)', letterSpacing: '.1em', color: 'var(--fg3)' }}>{e.groupe.etiquette}</span>
                          <strong style={{ font: '600 13px/1.25 var(--sfd)', color: 'var(--fg)' }}>{e.groupe.titre}</strong>
                          {e.groupe.texte}
                          {e.groupe.lien && <Lien className="pill c" style={{ justifySelf: 'start' }} href={e.groupe.lien.href}>{e.groupe.lien.libelle}</Lien>}
                        </div>
                      )}
                      {e.noeuds.map(noeud)}
                    </div>
                  )))}
                  {c.noeuds.length === 0 && <span className="faint" style={{ fontSize: '11.5px', ...mise.pleine }} data-vide-couloir={c.cle}>{c.cle === 'iteration' && p.iterationVide ? p.iterationVide : VIDE_COULOIR[c.cle]}</span>}
                </div>
              ))}
            </div>
            )}
          </div>
          <PanneauJarvis {...p.jarvis} ouvrirBrief={() => setOnglet('brief')} />
        </div>
      )}

      {onglet === 'brief' && <OngletBrief {...p.brief} cibleJarvis={cibleJarvis} />}
      {onglet === 'crea' && <OngletCreations {...p.creations} />}
      {onglet === 'activite' && p.activite && <OngletActivite {...p.activite} />}
    </Vue>
  );
}
