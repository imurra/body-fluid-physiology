/*
 * Body Fluid Physiology: Volume and Osmolality
 * Copyright (c) 2026 Ian Victor Joseph Murray · CC BY-NC-SA 4.0
 * http://creativecommons.org/licenses/by-nc-sa/4.0/
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BASE, labs, run } from './engine';
import { CASES, Vol, Danger, Role } from './cases';

const TITLE = 'Body Fluid Physiology';
const STEPS = ['What is affected', 'ECF volume', 'Osmolality', 'Cells', 'Kidney', 'Summary'];
const NORMAL = 290;                         // serum osmolality, mOsm/kg
const NORMAL_TON = 285;                     // tonicity (effective osmolality): 2 × Na⁺ + glucose/18 at baseline
const CALC_TOL = 5;                         // mOsm/kg accepted for a student's calculation (rounding)
const EQ_BEFORE = 'Acute shift, before osmotic equilibration (conceptual)';
const EQ_AFTER = "Osmotic equilibrium: the patient's current state";
const OSM_LO = 275, OSM_HI = 295;           // reference range
const DIRWORD: Record<-1 | 0 | 1, string> = { [-1]: 'low', 0: 'normal', 1: 'high' };
const VOLWORD: Record<Vol, string> = { dry: 'decreased', euvolemic: 'normal', wet: 'increased' };
const CORE = CASES.length;
const caseLabel = (i: number) => `Case ${i + 1} of ${CORE}`;
const OSM_SNAPS: Record<-1 | 0 | 1, number> = { [-1]: 230, 0: NORMAL, 1: 350 };

type Snap = -1 | 0 | 1;
type Result = { aff?: boolean; vol?: boolean; osm?: boolean; icf?: boolean; water?: boolean; salt?: boolean; role?: boolean };
const SCORED: [keyof Result, string][] = [
  ['aff', 'What is affected'], ['vol', 'ECF volume'], ['osm', 'Osmolality'], ['icf', 'Cells: net water shift'],
  ['water', 'Kidney: water'], ['salt', 'Kidney: sodium'], ['role', 'Kidney: net effect'],
];

const f0 = (n: number) => Math.round(n).toString();
const dirOf = (d: number, eps: number): Snap => (d > eps ? 1 : d < -eps ? -1 : 0);

// ---------- Diagram ----------
type Line = { v: number; text: string; kind: 'pred' | 'truth' | 'wrong' };
type DiagramProps = {
  ecf: number | null; icf: number;
  osm: number;                       // cell osmolality (and ECF unless ecfOsm is given)
  ecfOsm?: number;                   // ECF osmolality when it differs from the cells (before water moves)
  showOsm?: boolean;                 // label each compartment's osmolality
  lines?: Line[];                    // osmolality lines: the student's prediction, the lab value
  preEcf?: { ecf: number; osm: number } | null;   // dotted ECF outline before water moved
  arrow?: Snap | null;               // water across the membrane: 1 into cells, -1 out, 0 none
  arrowGuess?: boolean;              // the arrow is the student's prediction
  max?: number;                      // top of the osmolality axis
  focus?: Focus;                     // the part of the diagram the current step is about
  ghost?: Ghost;                     // faint, tappable outlines for the answer options
  normal?: number;                   // normal value for the height axis (290 total osmolality; 285 tonicity)
  axisLabel?: string;                // height axis label
  stage?: string;                    // caption naming what the picture shows (e.g., before osmotic equilibration)
};
type Focus = 'labels' | 'width' | 'height' | 'membrane' | 'dim';
// Answer options drawn on the diagram. width: ECF litres; height: osmolality; arrow: 1 in, 0 none, -1 out.
type Ghost = { kind: 'width' | 'height' | 'arrow'; options: { v: any; label: string; val?: string; at: number }[]; chosen?: any; onPick?: (v: any) => void };

function Diagram({ ecf, icf, osm, ecfOsm, showOsm, lines = [], preEcf, arrow, arrowGuess, max = 380, focus, ghost, normal = NORMAL, axisLabel = 'Osmolality (mOsm/kg)', stage }: DiagramProps) {
  const W = 600, H = 320, PX = 9, left = 52, mem = left + 36 * PX, top = 24, bottom = 262, MAX = max;
  const y = (o: number) => bottom - (Math.min(o, MAX) / MAX) * (bottom - top);
  const icfY = y(osm);
  const ecfY = y(ecfOsm ?? osm);
  const box = (x: number, yy: number, w: number, h: number) =>
    ({ x, y: yy, width: w, height: h, style: { x, y: yy, width: w, height: h } as React.CSSProperties });
  const lowY = Math.max(icfY, ecfY);
  const ay = lowY + (bottom - lowY) * 0.42;
  const word = arrowGuess ? 'your prediction: ' : '';
  const ecfW = (ecf ?? BASE.ecf) * PX;         // width used for focus marks and height outlines
  const pick = (v: any) => ghost?.onPick && ghost.onPick(v);
  const shown = ghost ? (ghost.onPick ? ghost.options : ghost.options.filter(o => o.v === ghost.chosen)) : [];
  const tag = (o: { v: any; label: string }) => (!ghost?.onPick ? `your answer: ${o.label}` : o.label);
  const cls = (o: { v: any }) => `ghost${o.v === ghost?.chosen ? ' chosen' : ''}`;
  const tapProps = (o: { v: any; label: string }) => ghost?.onPick ? {
    className: 'pickable', role: 'button', tabIndex: 0, 'aria-label': o.label, onClick: () => pick(o.v),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(o.v); } },
  } : {};
  const zoneProps = (o: { v: any }) => ghost?.onPick ? { onClick: () => pick(o.v), 'aria-hidden': true } : {};
  // Two layers: the large tap zones first, then the labels on top. A label's own hit area is drawn last,
  // so a tap on a label records that label even where the label overhangs a neighboring zone.
  // Option labels are yellow pills: yellow means "tap here". The chosen one turns solid; the others fade.
  const pill = (o: { v: any; label: string; val?: string }, x: number, cy: number, anchor: 'start' | 'middle' | 'end', minX = left) => {
    const text = tag(o), val = o.val ? ` ${o.val}` : '', w = text.length * 8.4 + val.length * 7.2 + 22, h = 26;
    const raw = anchor === 'middle' ? x : anchor === 'start' ? x + w / 2 - 10 : x - w / 2 + 4;
    const cx = Math.min(W - 4 - w / 2, Math.max(minX + w / 2, raw));   // keep the pill inside the diagram
    const chosen = o.v === ghost?.chosen, picking = !!ghost?.onPick;
    const state = chosen ? ' chosen' : picking && ghost?.chosen != null ? ' faded' : '';
    return (
      <g className={`pill${state}${picking && ghost?.chosen == null ? ' pulse' : ''}`}>
        <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={h / 2} />
        <text x={cx} y={cy + 5} textAnchor="middle">{text}{val && <tspan className="pillval">{val}</tspan>}</text>
        {picking && <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} className="hit" />}
      </g>
    );
  };
  const byY = ghost?.kind === 'height' ? [...ghost.options].sort((a, b) => b.at - a.at) : [];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`dy-svg${focus === 'dim' ? ' dimmed' : ''}`} role="img"
      aria-label={`Cells (ICF) at ${f0(osm)} mOsm/kg${ecf != null ? `, ECF at ${f0(ecfOsm ?? osm)} mOsm/kg` : ''}${stage ? `. ${stage}` : ''}`}>
      {[0, 100, 200, 300, 400].filter(t => t <= MAX).map(t => (
        <g key={t}>
          <line x1={left} x2={W - 12} y1={y(t)} y2={y(t)} className="grid" />
          <text x={left - 8} y={y(t) + 4} textAnchor="end" className="tick">{t}</text>
        </g>
      ))}
      <text x={14} y={(top + bottom) / 2} textAnchor="middle" className="tick" transform={`rotate(-90 14 ${(top + bottom) / 2})`}>{axisLabel}</text>

      <rect {...box(mem - icf * PX, icfY, icf * PX, bottom - icfY)} className="icf" />
      {ecf != null && <rect {...box(mem, ecfY, ecf * PX, bottom - ecfY)} className="ecf" />}

      {preEcf && <>
        <rect x={mem} y={y(preEcf.osm)} width={preEcf.ecf * PX} height={bottom - y(preEcf.osm)} className="preoutline" />
        <text x={mem + preEcf.ecf * PX - 4} y={y(preEcf.osm) - 6} textAnchor="end" className="osmtext ecf-t">before water moved {f0(preEcf.osm)}</text>
      </>}

      <rect x={mem - BASE.icf * PX} y={y(normal)} width={BASE.icf * PX} height={bottom - y(normal)} className="normal" />
      <rect x={mem} y={y(normal)} width={BASE.ecf * PX} height={bottom - y(normal)} className="normal" />
      <line x1={left} x2={W - 12} y1={y(normal)} y2={y(normal)} className="ref" />
      <text x={left + 6} y={y(normal) - 6} className="reftext">normal {normal}</text>
      {stage && <text x={(left + W - 12) / 2} y={bottom + 50} textAnchor="middle" className="stagecap">{stage}</text>}

      {lines.map(l => (
        <g key={l.kind}>
          <line x1={left} x2={W - 12} y1={y(l.v)} y2={y(l.v)} className={l.kind === 'truth' ? 'tonline' : 'wrongline'} />
          <text x={left + 6} y={y(l.v) + (l.kind === 'truth' ? 16 : -6)} className="predtext">{l.text}</text>
        </g>
      ))}

      {showOsm && ecf != null && <>
        <text x={mem - 8} y={icfY - 6} textAnchor="end" className="osmtext icf-t">cells {f0(osm)}</text>
        <text x={mem + 8} y={ecfY - 6} className="osmtext ecf-t">ECF {f0(ecfOsm ?? osm)}</text>
      </>}

      <defs>
        <marker id="fh" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className="focushead" /></marker>
      </defs>

      {ghost && (() => {
        // Each option: a large tap zone plus its outline, and a label (pill). All zones are drawn first and all
        // labels last, so a label always sits above every zone and a tap on it records that label.
        const opts: { o: Ghost['options'][number]; zone: React.ReactNode; label: React.ReactNode }[] = [];
        if (ghost.kind === 'width') {
          const asc = [...ghost.options].sort((p, q) => p.at - q.at);
          for (const o of shown) {
            const k = asc.findIndex(p => p.v === o.v);
            const x0 = mem + (k === 0 ? 0 : (asc[k - 1].at + o.at) / 2 * PX);
            const x1 = k === asc.length - 1 ? W - 12 : mem + (asc[k + 1].at + o.at) / 2 * PX;
            const lx = ghost.onPick ? (x0 + x1) / 2 : mem + o.at * PX - 4;
            opts.push({ o,
              zone: <>{ghost.onPick && <rect x={x0} y={top - 8} width={x1 - x0} height={bottom - top + 8} className="hit" />}
                <rect x={mem} y={ecfY} width={o.at * PX} height={bottom - ecfY} className={cls(o)} /></>,
              label: pill(o, lx, ecfY + 24 + (ghost.onPick ? k * 30 : 0), ghost.onPick ? 'middle' : 'end', ghost.onPick ? mem + 6 : left) });
          }
        } else if (ghost.kind === 'height') {
          for (const o of shown) {
            const k = byY.findIndex(b => b.v === o.v);
            const yy = y(o.at), up = k > 0 ? y(byY[k - 1].at) : yy - 24, dn = k < byY.length - 1 ? y(byY[k + 1].at) : yy + 24;
            const t0 = k === 0 ? top - 8 : (yy + up) / 2, b0 = k === byY.length - 1 ? bottom : (yy + dn) / 2;
            opts.push({ o,
              zone: <>{ghost.onPick && <rect x={mem} y={t0} width={W - 12 - mem} height={b0 - t0} className="hit" />}
                <line x1={mem} x2={mem + ecfW} y1={yy} y2={yy} className={cls(o)} /></>,
              label: pill(o, mem + ecfW + 10, yy, 'start') });
          }
        } else {
          for (const o of shown) {
            const yy = ay + (ghost.onPick ? -o.at * 40 : 0);
            opts.push({ o,
              zone: <>{ghost.onPick && <rect x={left} y={yy - 20} width={W - 12 - left} height={40} className="hit" />}
                {o.at !== 0 && <line x1={mem + o.at * 50} x2={mem - o.at * 44} y1={yy} y2={yy} className={cls(o)} markerEnd="url(#fh)" />}</>,
              label: pill(o, o.at === 0 ? mem : mem + 88, yy, o.at === 0 ? 'middle' : 'start') });
          }
        }
        return <>
          {opts.map(({ o, zone }) => <g key={`z${String(o.v)}`} {...zoneProps(o)}>{zone}</g>)}
          {opts.map(({ o, label }) => <g key={`p${String(o.v)}`} {...tapProps(o)}>{label}</g>)}
        </>;
      })()}

      {focus === 'labels' && <>
        <text x={mem - (BASE.icf * PX) / 2} y={top + 16} textAnchor="middle" className="focuslab">brain (cells)</text>
        <text x={mem + (BASE.ecf * PX) / 2} y={top + 16} textAnchor="middle" className="focuslab">circulation (ECF)</text>
      </>}
      {focus === 'width' && <>
        <line x1={mem + 3} x2={mem + ecfW - 3} y1={top + 10} y2={top + 10} className="focusmark" markerStart="url(#fh)" markerEnd="url(#fh)" />
        <text x={mem + ecfW + 8} y={top + 14} className="focuslab">width = volume</text>
      </>}
      {focus === 'height' && <>
        <line x1={mem + ecfW - 14} x2={mem + ecfW - 14} y1={bottom - 3} y2={ecfY + 3} className="focusmark" markerStart="url(#fh)" markerEnd="url(#fh)" />
        <text x={left + 8} y={top + 14} className="focuslab">height = osmolality</text>
      </>}

      <line x1={mem} x2={mem} y1={top - 8} y2={bottom} className={`membrane${focus === 'membrane' ? ' focus' : ''}`} />
      <text x={mem} y={top - 12} textAnchor="middle" className="tick">cell membrane</text>

      {arrow === 1 && <g className={`arrow ${arrowGuess ? 'guess' : ''}`}>
        <line x1={mem + 56} x2={mem - 52} y1={ay} y2={ay} />
        <path d={`M ${mem - 64} ${ay} l 14 -8 v 16 z`} />
        <text x={mem} y={ay - 12} textAnchor="middle" className="arrowtext">{word}water in</text>
      </g>}
      {arrow === -1 && <g className={`arrow ${arrowGuess ? 'guess' : ''}`}>
        <line x1={mem - 56} x2={mem + 52} y1={ay} y2={ay} />
        <path d={`M ${mem + 64} ${ay} l -14 -8 v 16 z`} />
        <text x={mem} y={ay - 12} textAnchor="middle" className="arrowtext">{word}water out</text>
      </g>}
      {arrow === 0 && <text x={mem} y={ay} textAnchor="middle" className="arrowtext">{word}no net water shift</text>}

      <text x={mem - (icf * PX) / 2} y={bottom - 14} textAnchor="middle" className="lab icf-t">ICF (cells)</text>
      {ecf != null && <text x={mem + (ecf * PX) / 2} y={bottom - 14} textAnchor="middle" className="lab ecf-t">ECF</text>}
      {ecf == null && !ghost && <text x={mem + 12} y={(top + bottom) / 2 + 10} className="tick halo"><tspan x={mem + 12}>The ECF (green) appears</tspan><tspan x={mem + 12} dy="16">once you assess its</tspan><tspan x={mem + 12} dy="16">volume in step 2.</tspan></text>}

      <line x1={left} x2={W - 12} y1={bottom} y2={bottom} className="axis" />
      <text x={mem - 10} y={bottom + 24} textAnchor="end" className="tick">← ICF volume</text>
      <text x={mem + 10} y={bottom + 24} className="tick">ECF volume →</text>
    </svg>
  );
}

// ---------- small UI pieces ----------
function Choice<T extends string | number>({ options, value, onPick, disabled, label }: {
  options: { v: T; text: string }[]; value: T | undefined; onPick: (v: T) => void; disabled?: boolean; label: string;
}) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map(o => (
        <button key={String(o.v)} aria-pressed={value === o.v} disabled={disabled} onClick={() => onPick(o.v)}>{o.text}</button>
      ))}
    </div>
  );
}

const Verdict = ({ ok, label, children }: { ok: boolean | 'ok'; label?: string; children: React.ReactNode }) => (
  <div className={`verdict ${ok === true ? 'good' : ok === 'ok' ? 'meh' : 'bad'}`}>
    {label && <b>{label}: </b>}<b>{ok === true ? 'Correct.' : ok === 'ok' ? 'Partly.' : 'Not quite.'}</b> {children}
  </div>
);

const RefRanges = () => (
  <table className="reftable"><tbody>
    <tr><td>Serum Na⁺</td><td>135–145 mEq/L</td></tr>
    <tr><td>Glucose</td><td>70–100 mg/dL</td></tr>
    <tr><td>BUN</td><td>7–20 mg/dL</td></tr>
    <tr><td>Serum osmolality</td><td>{OSM_LO}–{OSM_HI} mOsm/kg</td></tr>
  </tbody></table>
);

const UrineGuide = () => (
  <>
    <table className="reftable"><tbody>
      <tr><td>Urine glucose present (e.g., 4+)</td><td>Losing water: glucose holds water in the tubule (osmotic diuresis). A high U<sub>osm</sub> can reflect glucose, ADH, or both; the large urine volume shows water is being lost</td></tr>
      <tr><td>U<sub>osm</sub> ≤ 100 mOsm/kg</td><td>Losing water: maximally dilute urine (ADH suppressed or not acting)</td></tr>
      <tr><td>U<sub>osm</sub> &gt; 100 mOsm/kg</td><td>Conserving water: ADH is acting</td></tr>
      <tr><td>U<sub>Na</sub> ≤ 30 mEq/L</td><td>Conserving sodium (sodium avid): the kidney senses low effective arterial blood volume</td></tr>
      <tr><td>U<sub>Na</sub> &gt; 30 mEq/L</td><td>Not sodium avid: excreting sodium (normal volume, diuretics, or renal sodium loss). A spot U<sub>Na</sub> does not measure total sodium loss</td></tr>
    </tbody></table>
    <p className="hint">Check for urine glucose first. Cutoffs from Spasovski et al., 2014.</p>
  </>
);

// ---------- Opening screen ----------
function Intro({ onStart, started }: { onStart: () => void; started: boolean }) {
  return (
    <section className="panel intro" aria-label="About this activity">
      <h2>Purpose of this activity:</h2>
      <p>Sodium disorders raise two related but distinct questions:</p>
      <ul>
        <li><b>What is happening to the extracellular fluid volume?</b> Total-body sodium content is a major determinant of <b>ECF volume</b>. Use the vital signs and physical examination to determine whether the effective circulation and tissue perfusion are affected.</li>
        <li><b>What is happening to the cells?</b> Serum sodium concentration, interpreted with glucose, is a major determinant of <b>effective osmolality (tonicity)</b>. Tonicity determines whether water moves into or out of cells. The effects are often most apparent in the brain.</li>
      </ul>
      <p>Each case begins where clinical assessment begins: Do the vital signs suggest impaired circulation? Does the mental status suggest altered brain function? Is one affected, both, or neither? The remainder of the case explains the underlying fluid-compartment changes.</p>
      <p>The diagnosis is provided. Your task is not to identify the disorder. Your task is to explain how it changes body-fluid volume and tonicity, how the kidneys respond, and which clinical findings demonstrate those changes.</p>
      <h3>Reading the diagram</h3>
      <ul>
        <li>The intracellular fluid compartment (<b>ICF</b>, pink) is on the left, and the extracellular fluid compartment (<b>ECF</b>, green) is on the right. The vertical line represents the cell membrane.</li>
        <li><b>Width</b> represents volume in liters. <b>Height</b> represents osmolality in mOsm/kg.</li>
        <li>Dashed outlines show the normal size of each compartment and normal osmolality. Widths are schematic: they show the direction and relative size of a change, not a measured volume.</li>
        <li>Water crosses cell membranes until effective osmolality is equal on both sides.</li>
      </ul>
      <h3>Each case has six steps</h3>
      <ol>
        <li><b>Identify what is affected:</b> From the vital signs and mental status, determine whether the circulation, the brain, both, or neither is affected.</li>
        <li><b>Assess ECF volume:</b> Use the clinical findings to classify ECF volume as decreased, normal, or increased.</li>
        <li><b>Calculate osmolality and tonicity:</b> Calculate total serum osmolality using sodium, glucose, and BUN; then calculate effective osmolality (tonicity) using sodium and glucose.</li>
        <li><b>Predict the cellular response:</b> Use tonicity to determine which way water moves, how cell volume changes, and what this means for the brain.</li>
        <li><b>Evaluate the kidney response:</b> Interpret the urine findings and decide whether the renal response is compensatory, maladaptive, or a primary driver of the disorder.</li>
        <li><b>Summarize the case:</b> Explain what happened physiologically and identify the findings that support your explanation.</li>
      </ol>
      <p className="hint">Four cases, about 5 minutes each.</p>
      <div className="row"><button className="primary" onClick={onStart}>{started ? 'Back to the case' : 'Start case 1'}</button></div>
    </section>
  );
}

// ---------- Reference ----------
// Each source carries a note on what it supports in this activity.
const SOURCES: { text: string; url?: string; why: string }[] = [
  { text: 'Asim M, Alkadi MM, Asim H, Ghaffar A. Dehydration and volume depletion: how to handle the misconceptions. World J Nephrol 2019;8:23–32', url: 'https://doi.org/10.5527/wjn.v8.i1.23',
    why: 'Names related misconceptions: “dehydration” used for ECF volume depletion, and hyponatremic, isonatremic and hypernatremic subtypes, which belong to volume depletion and depend on what is lost and what the patient drinks (case 1).' },
  { text: 'Bagby SP, Bennett WM. Differentiating disorders of ECF volume/Na content regulation from disorders of water/Na concentration regulation. Adv Physiol Educ 1998;20:S169–S184', url: 'https://doi.org/10.1152/advances.1998.275.6.S169',
    why: 'Describes the confusion this activity targets: the amount of sodium (ECF volume) versus its concentration (osmolality).' },
  { text: 'Cheng HM, Hoe SZ. Students lose balance over the yin-yang of sodium physiology. BLDE Univ J Health Sci 2018;3:54–57', url: 'https://doaj.org/article/71b5956a6951442aba58dff52ca47bf4',
    why: 'Shows that students still fail to separate sodium balance from sodium concentration.' },
  { text: 'Darrow DC, Yannet H. The changes in the distribution of body water accompanying increase and decrease in extracellular electrolyte. J Clin Invest 1935;14:266–275', url: 'https://doi.org/10.1172/JCI100674',
    why: 'Origin of the fluid compartment diagram used here (volume on one axis, osmolality on the other).' },
  { text: 'Mange K, Matsuura D, Cizman B, et al. Language guiding therapy: the case of dehydration versus volume depletion. Ann Intern Med 1997;127:848–853', url: 'https://pubmed.ncbi.nlm.nih.gov/9382413/',
    why: 'Separates dehydration (water deficit with hypertonicity, affecting cells) from ECF volume depletion (loss of total body sodium, affecting the circulation): the same split this activity teaches.' },
  { text: 'Spasovski G, et al. Clinical practice guideline on diagnosis and treatment of hyponatraemia. Eur J Endocrinol 2014;170:G1–G47', url: 'https://doi.org/10.1530/EJE-13-1020',
    why: 'Source of the urine cutoffs in the Kidney step (urine osmolality 100 mOsm/kg; urine Na⁺ 30 mEq/L) and of grading hyponatremia symptoms by severity, used in “What is affected?” (nausea without vomiting is moderately severe, but the guideline cautions against attributing nonspecific symptoms to mild hyponatremia; case 2 accepts “Brain only” or “Neither”). Defines chronic hyponatremia as present for more than 48 h.' },
  { text: 'Verbalis JG, et al. Diagnosis, evaluation, and treatment of hyponatremia: expert panel recommendations. Am J Med 2013;126:S1–S42', url: 'https://doi.org/10.1016/j.amjmed.2013.07.006',
    why: 'Diagnostic criteria for SIADH used in case 2: low serum osmolality, concentrated urine, urine Na⁺ above 30, clinical euvolemia, and normal thyroid and adrenal function. Also describes brain adaptation to hyponatremia (loss of electrolytes, then organic osmolytes, over 24–48 h).' },
  { text: 'Umpierrez GE, et al. Hyperglycemic crises in adults with diabetes: a consensus report. Diabetes Care 2024;47:1257–1275', url: 'https://doi.org/10.2337/dci24-0032',
    why: 'Diagnostic criteria for HHS used in case 4: glucose ≥ 600 mg/dL; effective osmolality > 300 or total osmolality > 320 mOsm/kg; β-hydroxybutyrate < 3.0 mmol/L (or urine ketones below 2+); pH ≥ 7.3 and bicarbonate ≥ 15 mmol/L. Altered mental status is no longer a diagnostic criterion.' },
  { text: 'White RT, Gunstone RF. Probing Understanding. London: Falmer Press; 1992',
    why: 'Predict–observe–explain, the structure of each step: students predict, the diagram shows the result, and the feedback explains it.' },
];

// Plain-language background on each condition (MedlinePlus, US National Library of Medicine)
const LEARN: Record<string, { text: string; url: string }> = {
  diarrhea: { text: 'Dehydration', url: 'https://medlineplus.gov/ency/article/000982.htm' },
  siadh: { text: 'SIADH', url: 'https://medlineplus.gov/ency/article/000314.htm' },
  hf: { text: 'Heart failure', url: 'https://medlineplus.gov/heartfailure.html' },
  hhs: { text: 'Hyperglycemic hyperosmolar syndrome', url: 'https://medlineplus.gov/ency/article/000304.htm' },
};

const STATES: [string, string, string, string][] = [
  ['Osm ↑ · ECF ↓', 'Hyperosmotic contraction', 'Water loss without enough intake, diabetes insipidus, hyperglycemia', 'Cells shrink'],
  ['Osm ↑ · ECF ↑', 'Hyperosmotic expansion', 'Hypertonic saline, salt ingestion, NaHCO₃', 'Cells shrink'],
  ['Osm — · ECF ↓', 'Isosmotic contraction', 'Diarrhea, hemorrhage, burns', 'No change'],
  ['Osm — · ECF ↑', 'Isosmotic expansion', 'Isotonic saline overload', 'No change'],
  ['Osm ↓ · ECF ↓', 'Hyposmotic contraction', 'Diuretics, adrenal insufficiency, losses replaced with water', 'Cells swell'],
  ['Osm ↓ · ECF ↑ or normal', 'Hyposmotic expansion', 'SIADH, water intoxication, heart failure, cirrhosis', 'Cells swell'],
];

function Reference({ onClose }: { onClose: () => void }) {
  return (
    <section className="panel refpage" aria-label="Reference">
      <div className="row"><h2 style={{ margin: 0 }}>Reference</h2><span className="spacer" style={{ flex: 1 }} /><button className="linkbtn" onClick={onClose}>Back to the case</button></div>

      <h3>Serum osmolality</h3>
      <ul>
        <li>Total serum osmolality = 2 × Na⁺ + glucose/18 + BUN/2.8 (glucose and BUN in mg/dL). The laboratory also measures it directly.</li>
        <li>Effective osmolality (tonicity) = 2 × Na⁺ + glucose/18. Urea crosses cell membranes, so it raises osmolality on both sides equally and does not cause a sustained water shift. Tonicity predicts water movement across cell membranes.</li>
        <li>Sodium salts usually set tonicity, so Na⁺ usually tracks it. Glucose matters when it is high: Na⁺ can be low while tonicity is high (case 4). BUN is raised in case 4.</li>
      </ul>
      <RefRanges />

      <h3>The diagram</h3>
      <ul>
        <li>The cell membrane is the vertical line. ICF (cells, pink) is on the left; ECF (green) is on the right.</li>
        <li>Width is volume (schematic). Height is osmolality (mOsm/kg). Dashed outlines show normal size and normal osmolality.</li>
        <li>Steps 1–3 show total serum osmolality (normal 290). From step 4 the height is tonicity (normal 285), because tonicity decides water movement.</li>
        <li>Water moves until both sides have the same tonicity: ECF tonicity down → cells swell; up → cells shrink. The step 3–4 picture with unequal heights is a conceptual snapshot before osmotic equilibration; in the patient, water has already redistributed.</li>
      </ul>

      <h3>The six states</h3>
      <table className="reftable"><thead><tr><th>Osmolality · ECF volume</th><th>State</th><th>Common causes</th><th>Cells</th></tr></thead>
        <tbody>{STATES.map(r => <tr key={r[1]}>{r.map((x, k) => <td key={k}>{x}</td>)}</tr>)}</tbody></table>

      <h3>Reading the urine</h3>
      <UrineGuide />

      <h3>Key points from the core cases</h3>
      <ul>
        <li><b>Case 1:</b> isotonic loss decreases ECF volume but leaves ICF volume unchanged, because osmolality does not change.</li>
        <li><b>Case 2:</b> in SIADH, most retained water moves into cells, so ECF volume looks normal at the bedside.</li>
        <li><b>Case 3:</b> in heart failure, low effective arterial blood volume keeps the kidney conserving sodium and water even though ECF volume is increased: maladaptive compensation.</li>
        <li><b>Case 4:</b> very high glucose lowers Na⁺ while raising tonicity, so cells shrink; glucosuria then drives ongoing water and sodium loss.</li>
      </ul>

      <h3>The cases</h3>
      <table className="reftable"><thead><tr><th>Case</th><th>What happened</th><th>Learn more</th></tr></thead><tbody>
        {CASES.map((k, i) => {
          const more = LEARN[k.id];
          return <tr key={k.id}><td>{i + 1}. {k.title}</td><td>{k.debrief.what}</td><td>{more && <a href={more.url} target="_blank" rel="noopener">{more.text}</a>}</td></tr>;
        })}
      </tbody></table>

      <h3>Teaching model</h3>
      <p>42 L total body water (ICF 28 L, ECF 14 L). Na⁺ salts and glucose stay in the ECF; ICF solute is fixed; urea spreads through all body water. Osmolality is shown in mOsm/kg, taking 1 L of body water as 1 kg. Compartment widths are schematic model outputs, not clinical measurements; the examination establishes the direction of change, not an exact volume. The model shows the acute water shift only; it does not show the brain's osmolyte adaptation over 24–48 hours. Urine values are typical values chosen to match the guideline cutoffs. This is a teaching tool, not a guide to treatment.</p>

      <h3>Sources</h3>
      <p className="hint">Each source is followed by what it supports in this activity.</p>
      <ol className="sources">{SOURCES.map(x => <li key={x.text}>{x.url ? <a href={x.url} target="_blank" rel="noopener">{x.text}</a> : x.text}<br /><span className="why">{x.why}</span></li>)}</ol>
    </section>
  );
}

// ---------- App ----------
export default function BedsideFlow() {
  const [showIntro, setShowIntro] = useState(true);
  const [started, setStarted] = useState(false);
  const [ci, setCi] = useState(0);
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [aff, setAff] = useState<Danger>();
  const [vol, setVol] = useState<Vol>();
  const [osmGuess, setOsmGuess] = useState<Snap>();
  const [osmChecked, setOsmChecked] = useState(false);
  const [totIn, setTotIn] = useState('');   // student's total serum osmolality
  const [effIn, setEffIn] = useState('');   // student's effective osmolality (tonicity)
  const [icfGuess, setIcfGuess] = useState<Snap>();
  const [icfChecked, setIcfChecked] = useState(false);
  const [water, setWater] = useState<'holding' | 'losing'>();
  const [salt, setSalt] = useState<'holding' | 'losing'>();
  const [role, setRole] = useState<Role>();
  const [kidneyChecked, setKidneyChecked] = useState(false);
  const [result, setResult] = useState<Result>({});
  const [flash, setFlash] = useState(0);
  const [history, setHistory] = useState<Record<string, Result>>({});
  const [showRef, setShowRef] = useState(false);
  const [shift, setShift] = useState<'before' | 'after'>('after');   // cells step: before or after water moves
  const timer = useRef<number>();
  // On narrow screens the diagram is pinned at the top; once it is pinned, it shrinks and hides its keys.
  const diagRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const el = diagRef.current;
      if (!el || window.innerWidth > 820) { setPinned(false); return; }
      const y = window.scrollY, atTop = el.getBoundingClientRect().top <= 1;
      // Hysteresis: pin past 120 px, unpin only near the top, so the size change cannot make it flicker.
      setPinned(prev => (prev ? y > 20 : atTop && y > 120));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);
  const playShift = () => {
    window.clearTimeout(timer.current);
    setShift('before');
    timer.current = window.setTimeout(() => setShift('after'), 2200);
  };
  const showShift = (v: 'before' | 'after') => { window.clearTimeout(timer.current); setShift(v); };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const c = CASES[ci];
  const truth = useMemo(() => run(c.events).final, [ci]);
  const L = labs(truth);
  const labNa = Math.round(L.na);
  const labGlu = Math.round(L.glucose);
  const labBun = Math.round(L.bun);
  const calcOsm = 2 * labNa + labGlu / 18 + labBun / 2.8;
  const osmDir: Snap = calcOsm < OSM_LO ? -1 : calcOsm > OSM_HI ? 1 : 0;
  const osmLab = Math.round(calcOsm);   // shown as the measured value
  const calcEff = 2 * labNa + labGlu / 18;   // effective osmolality (tonicity): urea left out
  const effLab = Math.round(calcEff);
  const totNum = parseFloat(totIn), effNum = parseFloat(effIn);
  const totOk = Math.abs(totNum - calcOsm) <= CALC_TOL, effOk = Math.abs(effNum - calcEff) <= CALC_TOL;
  const truthIcfDir = dirOf(truth.icf - BASE.icf, 0.1);
  // Cells start at their normal effective osmolality plus this patient's urea (urea crosses cell membranes).
  const cellsStart = NORMAL;   // steps 1–3: cells drawn at normal total osmolality; water has not moved yet
  const scaleMax = 380;

  const reset = (i: number) => {
    setCi(i); setStep(0); setMaxStep(0); setAff(undefined); setVol(undefined); setOsmGuess(undefined); setOsmChecked(false); setTotIn(''); setEffIn('');
    setIcfGuess(undefined); setIcfChecked(false); setWater(undefined); setSalt(undefined); setRole(undefined); setKidneyChecked(false);
    setResult({}); showShift('after');
  };

  const volOk = vol != null && (vol === c.volume || (c.volumeAlso ?? []).includes(vol));

  // What the diagram shows. Every value is the patient's own: ECF volume as examined, serum osmolality as measured.
  // The cells start at normal; in the Cells step water moves until they match the serum.
  const examEcf = { ecf: truth.ecf, icf: BASE.icf, osm: cellsStart };
  const gradient = { ...examEcf, ecfOsm: osmLab };
  // From step 4 the height is tonicity: cells start at normal tonicity, the ECF at the calculated effective osmolality.
  const TON = { normal: NORMAL_TON, axisLabel: 'Tonicity (mOsm/kg)' };
  const tonGradient = { ecf: truth.ecf, icf: BASE.icf, osm: NORMAL_TON, ecfOsm: effLab, ...TON };
  const final = { ecf: truth.ecf, icf: truth.icf, osm: effLab, ...TON };
  const osmLine: Line = { v: osmLab, text: `Serum osmolality ${osmLab}`, kind: 'truth' };
  const guessLine = (g: Snap | undefined): Line[] => g != null ? [{ v: OSM_SNAPS[g], text: 'your answer', kind: 'pred' }] : [];
  // Chart rows the current step uses are highlighted; the others are dimmed.
  // Other tests are highlighted in step 2 only when they bear on ECF volume (case 3: chest X-ray, BNP).
  const ROWS: Record<number, string[]> = { 0: ['vitals', 'mental', 'symptoms'], 1: ['exam', ...(c.testsVolume ? ['tests'] : [])], 2: ['serum'], 4: ['urine'] };
  const rowCls = (k: string) => { const on = ROWS[step]; return on ? (on.includes(k) ? 'hl' : 'dim') : undefined; };
  // The same handlers serve the panel buttons and the outlines on the diagram.
  const pickVol = (v: Vol) => { if (vol != null) return; setVol(v); setFlash(f => f + 1); record({ vol: v === c.volume || (c.volumeAlso ?? []).includes(v) }); };
  const pickOsm = (v: Snap) => { if (osmChecked) return; setOsmGuess(v); setFlash(f => f + 1); };
  const pickIcf = (v: Snap) => { if (icfChecked) return; setIcfGuess(v); setFlash(f => f + 1); };
  const VOL_OPTS = [{ v: 'dry' as Vol, label: 'decreased', at: 8 }, { v: 'euvolemic' as Vol, label: 'normal', at: BASE.ecf }, { v: 'wet' as Vol, label: 'increased', at: 20 }];
  const OSM_OPTS = [{ v: -1 as Snap, label: 'low', val: `< ${OSM_LO}`, at: OSM_SNAPS[-1] }, { v: 0 as Snap, label: 'normal', val: `${OSM_LO}–${OSM_HI}`, at: OSM_SNAPS[0] }, { v: 1 as Snap, label: 'high', val: `> ${OSM_HI}`, at: OSM_SNAPS[1] }];
  const ICF_OPTS = [{ v: 1 as Snap, label: 'water into cells', at: 1 }, { v: 0 as Snap, label: 'no net water shift', at: 0 }, { v: -1 as Snap, label: 'water out of cells', at: -1 }];
  let diag: React.ReactNode;
  if (step === 0) diag = <Diagram max={scaleMax} ecf={null} icf={BASE.icf} osm={cellsStart} focus="labels" />;
  else if (step === 1 && vol == null)
    diag = <Diagram max={scaleMax} ecf={null} icf={BASE.icf} osm={cellsStart} focus="width" ghost={{ kind: 'width', options: VOL_OPTS, onPick: pickVol }} />;
  else if (step === 1) diag = <Diagram max={scaleMax} {...examEcf} focus="width" ghost={{ kind: 'width', options: VOL_OPTS, chosen: vol }} />;
  else if (step === 2 && !osmChecked)
    diag = <Diagram max={scaleMax} {...examEcf} focus="height" ghost={{ kind: 'height', options: OSM_OPTS, chosen: osmGuess, onPick: pickOsm }} />;
  else if (step === 2) diag = <Diagram max={scaleMax} {...gradient} showOsm focus="height" stage={osmDir !== 0 ? EQ_BEFORE : undefined} lines={[osmLine, ...(osmGuess != null && osmGuess !== osmDir ? guessLine(osmGuess).map(l => ({ ...l, kind: 'wrong' as const })) : [])]} />;
  else if (step === 3 && !icfChecked)
    diag = <Diagram max={scaleMax} {...tonGradient} showOsm focus="membrane" stage={truthIcfDir !== 0 ? EQ_BEFORE : undefined} ghost={{ kind: 'arrow', options: ICF_OPTS, chosen: icfGuess, onPick: pickIcf }} />;
  else if (step === 3) diag = <Diagram max={scaleMax} {...final} showOsm focus="membrane" arrow={truthIcfDir} stage={EQ_AFTER} />;
  else diag = <Diagram max={scaleMax} {...final} showOsm focus={step === 4 ? 'dim' : undefined} stage={EQ_AFTER} />;

  // Only the first answer to each question is scored; Reset and Back never change it.
  const record = (r: Result) => setResult(prev => {
    const next: Result = { ...prev };
    (Object.keys(r) as (keyof Result)[]).forEach(k => { if (next[k] === undefined) (next as any)[k] = r[k]; });
    return next;
  });
  const go = (n: number) => { setStep(n); setMaxStep(m => Math.max(m, n)); };
  const redo = (n: number) => {
    if (n === 0) setAff(undefined);
    if (n === 1) setVol(undefined);
    if (n === 2) { setOsmGuess(undefined); setOsmChecked(false); setTotIn(''); setEffIn(''); }
    if (n === 3) { setIcfGuess(undefined); setIcfChecked(false); showShift('after'); }
    if (n === 4) { setWater(undefined); setSalt(undefined); setRole(undefined); setKidneyChecked(false); }
  };
  const resetBtn = (n: number) => (
    <button className="linkbtn" onClick={() => redo(n)} title="Clear your answer to this step and try again. Your first answer is still the one scored.">Reset this step</button>
  );
  const answered = [aff != null, vol != null, osmChecked, icfChecked, kidneyChecked, true][step] ?? false;
  const pts = SCORED.filter(([k]) => result[k] === true).length;

  const start = () => { setShowIntro(false); setStarted(true); };

  return (
    <div className="dy">
      <header className="top">
        <div>
          <div className="eyebrow">Volume and osmolality · four patient cases</div>
          <h1>{TITLE}</h1>
        </div>
        <label className="casepick">
          <span>Case</span>
          <select id="case-select" value={ci} onChange={e => { start(); setShowRef(false); reset(Number(e.target.value)); }}>
            {CASES.map((k, i) => <option key={k.id} value={i}>{i + 1}. {k.title}</option>)}
          </select>
        </label>
      </header>

      <ol className="progress" aria-label="Steps">
        <li className={showIntro ? 'now ref' : 'ref'}>
          <button onClick={() => { setShowRef(false); setShowIntro(true); }} aria-pressed={showIntro}><span>?</span>About</button>
        </li>
        {STEPS.map((s, i) => {
          const here = !showRef && !showIntro && i === step;
          return (
            <li key={s} className={here ? 'now' : i <= maxStep ? 'done' : ''}>
              {i <= maxStep && started
                ? <button onClick={() => { setShowRef(false); setShowIntro(false); setStep(i); }} aria-current={here ? 'step' : undefined}><span>{i + 1}</span>{s}</button>
                : <div><span>{i + 1}</span>{s}</div>}
            </li>
          );
        })}
        <li className={showRef ? 'now ref' : 'ref'}>
          <button onClick={() => { setShowIntro(false); setShowRef(r => !r); }} aria-pressed={showRef}><span>i</span>Reference</button>
        </li>
      </ol>

      {showIntro && <Intro onStart={start} started={started} />}
      {showRef && !showIntro && <Reference onClose={() => setShowRef(false)} />}

      <div className="layout" hidden={showRef || showIntro}>
        <section className="panel" aria-live="polite">
          <div className="story">
            <div className="eyebrow">{caseLabel(ci)}</div>
            <h2>{c.title}</h2>
            <p>{c.story}</p>
            <p className="dx"><b>Diagnosis:</b> {c.dx}</p>
          </div>

          <dl className="chart" aria-label="Patient chart">
            <div className={rowCls('vitals')}><dt>Vital signs</dt><dd><span>{c.danger.circulation}</span></dd></div>
            <div className={rowCls('mental')}><dt>Mental status</dt><dd><span>{c.danger.brain}</span></dd></div>
            {c.symptoms && <div className={rowCls('symptoms')}><dt>Symptoms</dt><dd><span>{c.symptoms}</span></dd></div>}
            {maxStep >= 1 && <div className={rowCls('exam')}><dt>Exam</dt><dd>{c.exam.map(x => <span key={x}>{x}</span>)}</dd></div>}
            {maxStep >= 1 && c.tests && c.tests.length > 0 && <div className={rowCls('tests')}><dt>Other tests</dt><dd>{c.tests.map(x => <span key={x}>{x}</span>)}</dd></div>}
            {maxStep >= 2 && <div className={rowCls('serum')}><dt>Serum</dt><dd>
              <span className="v">Na⁺ {labNa} mEq/L</span>
              <span className="v">Glucose {labGlu} mg/dL</span>
              <span className="v">BUN {labBun} mg/dL</span>
              <span className="v">Hct {f0(L.hct)}%</span>
              {(osmChecked || maxStep > 2) && <><span className="v">Osmolality {osmLab} mOsm/kg (measured)</span><span className="v">Effective osmolality {effLab} mOsm/kg (calculated)</span></>}
            </dd></div>}
            {maxStep >= 4 && <div className={rowCls('urine')}><dt>Urine</dt><dd>
              <span className="v">Osmolality {c.urine.osm} mOsm/kg</span>
              <span className="v">Na⁺ {c.urine.na} mEq/L</span>
              {c.urine.extra && <span>{c.urine.extra}</span>}
            </dd></div>}
          </dl>

          <div className="stepbar" role="progressbar" aria-label="Progress in this case" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
            <span className="stepbar-label">Case {ci + 1} of {CASES.length} · Step {step + 1} of {STEPS.length}</span>
            <div className="stepbar-track">{STEPS.map((s, i) => <i key={s} className={i < step || (i === step && maxStep > step) ? 'full' : i === step ? 'here' : i <= maxStep ? 'full' : ''} />)}</div>
          </div>
          <div className="stepnav">
            {step > 0 && <button className="linkbtn" onClick={() => setStep(step - 1)}>← Back</button>}
            <span className="spacer" />
            {(maxStep > 0 || answered) && <button className="linkbtn" onClick={() => reset(ci)}>Restart case</button>}
          </div>
          {answered && maxStep > step && <p className="hint">Reviewing an earlier step. Only your first answer is scored.</p>}

          {step === 0 && (
            <div className="stepbox">
              <h3>1 · What is affected?</h3>
              <p className="q">Based on the vital signs and mental status, which is currently affected?</p>
              <Choice label="What is affected" value={aff} disabled={aff != null}
                options={[{ v: 'circulation' as Danger, text: 'Circulation only' }, { v: 'brain' as Danger, text: 'Brain only' }, { v: 'both' as Danger, text: 'Both' }, { v: 'neither' as Danger, text: 'Neither' }]}
                onPick={v => { setAff(v); record({ aff: v === c.dangerKey || (c.dangerAlso ?? []).includes(v) }); }} />
              {aff != null && <>
                <Verdict ok={aff === c.dangerKey || (c.dangerAlso ?? []).includes(aff)}>{c.affectedNote}</Verdict>
                <p className="hint">The next steps explain the fluid changes behind these findings.</p>
                <div className="row"><button className="primary" onClick={() => go(1)}>Next: ECF volume</button>{resetBtn(0)}</div>
              </>}
            </div>
          )}

          {step === 1 && (
            <div className="stepbox">
              <h3>2 · Assess ECF volume</h3>
              <p className="lead">Use the orthostatic vital signs and exam: neck veins, mucous membranes, edema{c.exam.some(e => /weight/i.test(e)) ? ', weight change' : ''}.</p>
              <p className="q">What is the ECF volume?</p>
              {vol == null && <p className="hint tapcue">Tap a yellow label on the diagram: decreased, normal or increased.</p>}
              {vol != null && <>
                <Verdict ok={volOk}>{c.volumeNote}</Verdict>
                <p className="hint">The diagram now shows the direction and relative size of the ECF volume change (dashed = normal). The width is schematic, not a measured volume. Its height, the osmolality, comes next.</p>
                <div className="row"><button className="primary" onClick={() => go(2)}>Next: osmolality</button>{resetBtn(1)}</div>
              </>}
            </div>
          )}

          {step === 2 && (
            <div className="stepbox">
              <h3>3 · Calculate osmolality and tonicity</h3>
              <p className="lead">Use the highlighted serum results above. Sodium salts usually set tonicity; glucose matters when it is high. Urea (BUN) crosses cell membranes, so it adds to total osmolality but not to tonicity.</p>
              <p className="formula mono">Total serum osmolality = 2 × Na⁺ + glucose/18 + BUN/2.8</p>
              <p className="formula mono">Effective osmolality (tonicity) = 2 × Na⁺ + glucose/18</p>
              <details className="hintbox">
                <summary>Show reference values</summary>
                <RefRanges />
              </details>
              <div className="calcrow">
                <label>Total serum osmolality <input type="number" inputMode="decimal" value={totIn} disabled={osmChecked} onChange={e => setTotIn(e.target.value)} aria-label="Total serum osmolality, mOsm/kg" /> mOsm/kg</label>
                <label>Effective osmolality (tonicity) <input type="number" inputMode="decimal" value={effIn} disabled={osmChecked} onChange={e => setEffIn(e.target.value)} aria-label="Effective osmolality, mOsm/kg" /> mOsm/kg</label>
              </div>
              <p className="q">Total serum osmolality is:</p>
              {!osmChecked && <>
                <p className="hint tapcue">Enter both values, then tap a yellow label on the diagram: low, normal or high. Then Check.</p>
                <button className="primary" disabled={osmGuess == null || totIn.trim() === '' || effIn.trim() === ''}
                  onClick={() => { setOsmChecked(true); record({ osm: osmGuess === osmDir }); }}>Check</button>
              </>}
              {osmChecked && <>
                <Verdict label="Total" ok={totOk}>2 × {labNa} + {labGlu}/18 + {labBun}/2.8 = <b>{f0(calcOsm)} mOsm/kg</b>{!totOk && Number.isFinite(totNum) && <> (you entered {totIn})</>}.</Verdict>
                <Verdict label="Effective" ok={effOk}>2 × {labNa} + {labGlu}/18 = <b>{f0(calcEff)} mOsm/kg</b>{!effOk && Number.isFinite(effNum) && <> (you entered {effIn})</>}. Effective osmolality leaves out urea, which does not cause a sustained water shift.</Verdict>
                <Verdict label="Classification" ok={osmGuess === osmDir}>
                  Total serum osmolality of {f0(calcOsm)} mOsm/kg is {osmDir === 0 ? 'within' : osmDir < 0 ? 'below' : 'above'} the normal range ({OSM_LO}–{OSM_HI}). The measured value, now in the chart, agrees. {c.osmNote}
                </Verdict>
                <p className="hint">{osmDir === 0
                  ? 'The ECF is now drawn at the total serum osmolality, the same as the cells.'
                  : `The ECF is now drawn at the total serum osmolality; the cells are still drawn at normal (${cellsStart}). This is a conceptual picture of the acute change before osmotic equilibration, not the patient's current state: in the patient, water has already redistributed. The next step shows the new equilibrium.`}</p>
                <div className="row"><button className="primary" onClick={() => go(3)}>Next: cells</button>{resetBtn(2)}</div>
              </>}
            </div>
          )}

          {step === 3 && (
            <div className="stepbox">
              <h3>4 · Predict the cellular response</h3>
              <p className="lead">From here the diagram shows tonicity (effective osmolality), because tonicity decides water movement. ECF tonicity is {effLab} mOsm/kg{truthIcfDir !== 0 ? <>; the cells are drawn at normal tonicity ({NORMAL_TON}) to show the acute shift before osmotic equilibration.</> : <>, the same as the cells ({NORMAL_TON}).</>}</p>
              <p className="q">What is the net direction of water movement across the cell membrane?</p>
              {!icfChecked && <>
                <p className="hint tapcue">Tap a yellow label on the diagram: water into cells, no net water shift, or water out of cells. Then Check.</p>
                <button className="primary" disabled={icfGuess == null}
                  onClick={() => { setIcfChecked(true); record({ icf: icfGuess === truthIcfDir }); showShift('after'); }}>Check</button>
              </>}
              {icfChecked && <>
                <Verdict label="Water" ok={icfGuess === truthIcfDir}>{truthIcfDir !== 0 && <>Water moves toward the higher tonicity. </>}{c.icfNote}</Verdict>
                <p className="brain"><b>Brain:</b> {c.brainNote}</p>
                <p className="hint">{truthIcfDir === 0 ? 'On the diagram, the cells stay at their normal size.' : 'On the diagram, the dashed outline is the normal cell size, where the cells started; the pink block is the cells at osmotic equilibrium, the patient’s current state.'}</p>
                <div className="row"><button className="primary" onClick={() => go(4)}>Next: kidney</button>{resetBtn(3)}</div>
              </>}
            </div>
          )}

          {step === 4 && (
            <div className="stepbox">
              <h3>5 · Interpret the kidney response</h3>
              <p className="lead">Urine osmolality {c.urine.osm} mOsm/kg, urine Na⁺ {c.urine.na} mEq/L{c.urine.extra ? `, ${c.urine.extra.toLowerCase()}` : ''}.</p>
              <details className="hintbox">
                <summary>Show how to read the urine</summary>
                <UrineGuide />
              </details>
              <p className="q">Water: is the kidney conserving water (concentrated urine) or losing water?</p>
              <Choice label="Water" value={water} disabled={kidneyChecked}
                options={[{ v: 'holding' as const, text: 'Conserving water' }, { v: 'losing' as const, text: 'Losing water' }]} onPick={setWater} />
              <p className="q">Sodium: is the kidney sodium avid (conserving sodium)?</p>
              <Choice label="Sodium" value={salt} disabled={kidneyChecked}
                options={[{ v: 'holding' as const, text: 'Conserving sodium (sodium avid)' }, { v: 'losing' as const, text: 'Excreting sodium (not sodium avid)' }]} onPick={setSalt} />
              <p className="q">Net effect: the renal response is</p>
              <Choice label="Net renal effect" value={role} disabled={kidneyChecked}
                options={[
                  { v: 'compensatory' as Role, text: 'Compensatory: corrects the disturbance' },
                  { v: 'maladaptive' as Role, text: 'Maladaptive: responds to a real physiologic signal but worsens the disorder' },
                  { v: 'driver' as Role, text: 'Primary driver: causes or sustains the disorder' },
                ]} onPick={setRole} />
              {!kidneyChecked && <button className="primary" disabled={water == null || salt == null || role == null}
                onClick={() => { setKidneyChecked(true); record({ water: water === c.water, salt: salt === c.salt, role: role === c.kidneyRole }); }}>Check</button>}
              {kidneyChecked && <>
                <Verdict label="Water" ok={water === c.water}>{c.waterNote}</Verdict>
                <Verdict label="Sodium" ok={salt === c.salt}>{c.saltNote}</Verdict>
                <Verdict label="Net effect" ok={role === c.kidneyRole}>{c.roleNote}</Verdict>
                <div className="row"><button className="primary" onClick={() => { go(5); setHistory(h => ({ ...h, [c.id]: result })); }}>Next: case summary</button>{resetBtn(4)}</div>
              </>}
            </div>
          )}

          {step === 5 && (() => {
            const done = Object.keys({ ...history, [c.id]: result }).length;
            return (
              <div className="stepbox">
                <>
                  <div className="debrief">
                    <h3>6 · Case summary: {c.title}</h3>
                    <dl>
                      <div><dt>Patient</dt><dd>{c.debrief.who}</dd></div>
                      <div><dt>Diagnosis</dt><dd>{c.dx}</dd></div>
                      <div><dt>What happened</dt><dd>{c.debrief.what}</dd></div>
                      <div><dt>Key findings</dt><dd>{c.debrief.findings}</dd></div>
                      <div><dt>On the diagram</dt><dd className="ondiagram">{(() => {
                        // Read the final picture: what you see → what it means → what it affects.
                        const dE = truth.ecf - BASE.ecf, dI = truth.icf - BASE.icf;
                        const circ = c.dangerKey === 'circulation' || c.dangerKey === 'both';
                        const size = (d: number, more: string, less: string) => Math.abs(d) < 1.5 ? (Math.abs(d) < 0.1 ? 'the same as' : `close to`) : d > 0 ? more : less;
                        return <>
                          <span><b>Width:</b> ECF {size(dE, 'wider than', 'narrower than')} the dashed normal → ECF volume {c.volume === 'euvolemic' ? 'clinically normal' : VOLWORD[c.volume]} → circulation {circ ? 'affected' : 'not affected'}.</span>
                          <span><b>Height:</b> {truthIcfDir === 0 ? 'at' : truthIcfDir > 0 ? 'below' : 'above'} the normal line (tonicity {effLab} vs {NORMAL_TON}; total osmolality {osmLab}) → tonicity {truthIcfDir === 0 ? 'normal' : truthIcfDir > 0 ? 'low' : 'high'} → {truthIcfDir > 0 ? 'net water shift into the cells' : truthIcfDir < 0 ? 'net water shift out of the cells' : 'no net water shift'}.</span>
                          <span><b>ICF (cells):</b> {Math.abs(dI) < 0.1 ? 'the same size as' : `${Math.abs(dI) < 1.5 ? 'slightly ' : ''}${dI > 0 ? 'larger' : 'smaller'} than`} the dashed normal → ICF volume {truthIcfDir > 0 ? 'increased' : truthIcfDir < 0 ? 'decreased' : 'unchanged'} → brain {c.brainShort}.</span>
                        </>;
                      })()}</dd></div>
                      <div><dt>Affected</dt><dd>{c.debrief.affected}</dd></div>
                    </dl>
                    {LEARN[c.id] && <p className="hint">Learn more: <a href={LEARN[c.id].url} target="_blank" rel="noopener">{LEARN[c.id].text}</a> (MedlinePlus)</p>}
                  </div>
                  <div className="scorebig mono">{pts} / {SCORED.length}</div>
                  <ul className="tally">
                    {SCORED.map(([k, label]) => <li key={k} className={result[k] ? 'y' : result[k] === false ? 'n' : ''}>{label}</li>)}
                  </ul>
                  <p className="hint">{done} of {CORE} cases done.</p>
                  <div className="row">
                    {ci < CORE - 1 && <button className="primary" onClick={() => reset(ci + 1)}>Next case</button>}
                  </div>
                </>
              </div>
            );
          })()}
        </section>

        <section className="figure" aria-label="Fluid compartment diagram">
          {flash > 0 && <div key={flash} className="flash" aria-hidden="true" />}
          <div className={`diagwrap${pinned ? ' pinned' : ''}`} ref={diagRef}>
            {maxStep >= 2 && <div className="minilabs mono" aria-hidden="true">
              <span>Na⁺ {labNa}</span><span>Glu {labGlu}</span><span>BUN {labBun}</span>
              {(osmChecked || maxStep > 2) && <><span>Osm {osmLab}</span><span>Eff {effLab}</span></>}
              {maxStep >= 4 && <><span>U<sub>osm</sub> {c.urine.osm}</span><span>U<sub>Na</sub> {c.urine.na}</span></>}
            </div>}
            {diag}
            <div className="legend">
              <span><i className="sw icf" />ICF (cells)</span>
              <span><i className="sw ecf" />ECF (interstitial and vascular)</span>
              <span><i className="sw normal" />normal</span>
            </div>
            <p className="diagnote">The diagram updates with each step.</p>
            <p className="diagkey">Width = volume in the compartments · Height = osmolality · Water moves until the heights match</p>
          </div>
        </section>
      </div>

      <footer>© 2026 Ian V. J. Murray · CC BY-NC-SA 4.0 · Teaching model: 42 L body water.</footer>
    </div>
  );
}
