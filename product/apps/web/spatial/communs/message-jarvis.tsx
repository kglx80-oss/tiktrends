import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { blocsMarkdown, questionLisible, type LigneMd } from '@tiktrends/core';

/**
 * Les bulles d'un fil Jarvis · UN composant pour le tiroir de la coquille,
 * l'écran Jarvis et Jarvis depuis la Veille (recette du 1er décembre).
 *
 *  · la question · le JSON d'une pub jointe devient un libellé « Pub · <annonceur> »
 *    (`questionLisible`, noyau), dont le texte s'ouvre à la demande ;
 *  · la réponse · le markdown léger est rendu en éléments React (`blocsMarkdown`,
 *    noyau) · le texte du modèle reste du texte, aucun HTML injecté ;
 *  · la bulle de la question tient sa hauteur · la feuille de la maquette donne
 *    `height:38px` à `.me` (l'avatar de l'en-tête), qui s'applique aussi à
 *    `.jm.me` · la boîte restait à 38 px, la bulle la débordait et la réponse
 *    suivante la recouvrait. La feuille est figée · la correction est en ligne.
 */

/** Ce que `.me` (avatar) imposait à la bulle `.jm.me` · hauteur, cadre, fond. */
export const STYLE_QUESTION_JARVIS: CSSProperties = { height: 'auto', border: 0, background: 'none' };

const JOINT: CSSProperties = { display: 'block', marginTop: 8, paddingTop: 2, borderTop: '1px solid color-mix(in srgb,currentColor 25%,transparent)', fontSize: 12.5 };
const JOINT_RESUME: CSSProperties = { cursor: 'pointer', padding: '12px 0', lineHeight: '20px', fontWeight: 600 };
const JOINT_NOTE: CSSProperties = { display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 6 };
const CODE: CSSProperties = { font: '12.5px ui-monospace,SFMono-Regular,Menlo,monospace', padding: '1px 5px', borderRadius: 6, background: '#ffffff1f' };

const lignes = (t: string) => t.split('\n').map((l, i) => <Fragment key={i}>{i > 0 && <br />}{l}</Fragment>);

function Ligne({ l }: { l: LigneMd }) {
  return (
    <>
      {l.map((s, i) => {
        let n: ReactNode = s.code ? <code style={CODE}>{s.t}</code> : s.t;
        if (s.italique) n = <em>{n}</em>;
        if (s.gras) n = <strong>{n}</strong>;
        return <Fragment key={i}>{n}</Fragment>;
      })}
    </>
  );
}

/** Le contenu d'une bulle de Jarvis (à placer dans `.jb`) · un seul paragraphe reste du texte nu, comme avant. */
export function TexteJarvis({ texte }: { texte: string }) {
  const blocs = blocsMarkdown(texte);
  const seul = blocs.length === 1 ? blocs[0]! : null;
  if (!blocs.length) return null;
  if (seul?.type === 'paragraphe') return <>{seul.lignes.map((l, i) => <Fragment key={i}>{i > 0 && <br />}<Ligne l={l} /></Fragment>)}</>;
  return (
    <>
      {blocs.map((b, i) => {
        const marge = i ? '10px 0 0' : 0;
        if (b.type === 'titre') return <p key={i} style={{ margin: marge }}><strong><Ligne l={b.ligne} /></strong></p>;
        if (b.type === 'paragraphe') return <p key={i} style={{ margin: marge }}>{b.lignes.map((l, k) => <Fragment key={k}>{k > 0 && <br />}<Ligne l={l} /></Fragment>)}</p>;
        const items = b.items.map((it, k) => <li key={k} style={{ marginTop: k ? 4 : 0 }}><Ligne l={it} /></li>);
        return b.ordonnee
          ? <ol key={i} start={b.debut} style={{ margin: marge, paddingLeft: 20 }}>{items}</ol>
          : <ul key={i} style={{ margin: marge, paddingLeft: 18 }}>{items}</ul>;
      })}
    </>
  );
}

/** La bulle d'une question (`.jm.me`) · `children` suit la bulle (l'heure, sur l'écran Jarvis). */
export function QuestionJarvis({ contenu, children }: { contenu: string; children?: ReactNode }) {
  const q = questionLisible(contenu);
  return (
    <div className="jm me" style={STYLE_QUESTION_JARVIS}>
      <div className="jb">
        {lignes(q.texte)}
        {q.joints.map((j, i) => {
          const cadre = q.texte || i ? JOINT : { ...JOINT, marginTop: 0, borderTop: 0 };
          // Rien à déplier · le libellé seul, pas un bouton qui n'ouvre rien.
          if (!j.note && !j.texte) return <span key={i} data-joint="" style={{ ...cadre, ...JOINT_RESUME, cursor: 'auto' }}>{j.libelle}</span>;
          return (
            <details key={i} data-joint="" style={cadre}>
              <summary style={JOINT_RESUME}>{j.libelle}</summary>
              {j.note && <small style={JOINT_NOTE}>{j.note}</small>}
              {j.texte && <span style={{ display: 'block', paddingBottom: 6 }}>{lignes(j.texte)}</span>}
            </details>
          );
        })}
      </div>
      {children}
    </div>
  );
}
