"use client";

import { useId } from "react";

/**
 * A picture of a grip (2026-11-24: "can the grips be visualised?", then "cleaner, like a flat fist icon"). Flat
 * silhouettes seen by the lifter facing the bar. Overhand: the fists cover the bar (palms down/away). Underhand: the
 * bar runs in front of the palms with the fingertips curled over it. Neutral: fists on upright handles, thumbs on top.
 * Width is where the hands sit. Rope, V-handle, straight bar and the angled bars hang from a cable.
 */
type Hold = "over" | "under" | "neutral";
type Spec =
  | { kind: "bar"; hold: Exclude<Hold, "neutral">; spread: number; shortBar?: boolean }
  | { kind: "handles"; spread: number }
  | { kind: "rope" }
  | { kind: "vhandle" }
  | { kind: "angled"; spread: number };

const SPECS: Record<string, Spec> = {
  "Overhand": { kind: "bar", hold: "over", spread: 24 },
  "Standard": { kind: "bar", hold: "over", spread: 24 },
  "Wide overhand": { kind: "bar", hold: "over", spread: 40 },
  "Wide": { kind: "bar", hold: "over", spread: 40 },
  "Close": { kind: "bar", hold: "over", spread: 14 },
  "Underhand": { kind: "bar", hold: "under", spread: 22 },
  "Straight bar": { kind: "bar", hold: "over", spread: 16, shortBar: true },
  "Neutral": { kind: "handles", spread: 22 },
  "Close neutral": { kind: "handles", spread: 13 },
  "Close (V-handle)": { kind: "vhandle" },
  "V-bar": { kind: "vhandle" },
  "Rope": { kind: "rope" },
  "Angled close": { kind: "angled", spread: 15 },
  "Angled mid": { kind: "angled", spread: 27 },
  "Angled wide": { kind: "angled", spread: 40 }
};

const W = 120;
const H = 60;
const CX = W / 2;
const BAR_Y = 30;

/** A right hand around 0,0. Finger gaps are cut with a mask so the icon works on any background. */
function RightHand({ hold, maskId }: { hold: Hold; maskId: string }) {
  if (hold === "neutral") {
    return (
      <>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="-20" y="-20" width="40" height="44">
          <rect x="-20" y="-20" width="40" height="44" fill="#fff" />
          {[-2, 3, 8].map((y) => <rect key={y} x="-8" y={y} width="7" height="1.3" rx="0.65" fill="#000" />)}
          <rect x="-8" y="13" width="16" height="1.4" fill="#000" />
        </mask>
        <g mask={`url(#${maskId})`} className="grip-hand">
          <rect x="-7.5" y="-10" width="15" height="24" rx="5" />
          <rect x="-9.5" y="-12" width="12" height="6" rx="3" />
          <rect x="-5.5" y="13" width="11" height="7" rx="2" />
        </g>
      </>
    );
  }
  const thumb = hold === "over"
    ? <rect x="-16" y="-1" width="10" height="6" rx="3" transform="rotate(-14 -11 2)" />
    : <rect x="6" y="-1" width="10" height="6" rx="3" transform="rotate(14 11 2)" />;
  return (
    <>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="-22" y="-22" width="44" height="48">
        <rect x="-22" y="-22" width="44" height="48" fill="#fff" />
        {[-5, 0, 5].map((x) => <rect key={x} x={x - 0.65} y="-13" width="1.3" height="9" rx="0.65" fill="#000" />)}
        <rect x="-10" y="12.6" width="20" height="1.4" fill="#000" />
      </mask>
      <g mask={`url(#${maskId})`} className="grip-hand">
        {[0, 1, 2, 3].map((index) => <rect key={index} x={-10 + index * 5} y={index === 1 || index === 2 ? -12.5 : -11} width="5" height="10" rx="2.5" />)}
        <rect x="-10" y="-6" width="20" height="19" rx="5" />
        <rect x="-6" y="13" width="12" height="7" rx="2" />
        {thumb}
      </g>
    </>
  );
}

function Hand({ x, y, hold, side, id, tilt = 0 }: { x: number; y: number; hold: Hold; side: "left" | "right"; id: string; tilt?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${side === "left" ? -1 : 1} 1) rotate(${tilt})`}><RightHand hold={hold} maskId={id} /></g>;
}

export function GripIcon({ grip }: { grip: string }) {
  const id = useId().replace(/:/g, "");
  const spec = SPECS[grip];
  if (!spec) return null;
  const pair = (spread: number, y: number, hold: Hold, tilt = 0) => (
    <>
      <Hand x={CX - spread} y={y} hold={hold} side="left" id={`${id}l`} tilt={tilt} />
      <Hand x={CX + spread} y={y} hold={hold} side="right" id={`${id}r`} tilt={tilt} />
    </>
  );
  return (
    <svg className="training-grip-icon" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      {spec.kind === "bar" ? (
        <>
          {spec.shortBar ? (
            <>
              <line x1={CX} y1="0" x2={CX} y2={BAR_Y} className="grip-cable" />
              <rect x={CX - 32} y={BAR_Y - 2.5} width="64" height="5" rx="2.5" className="grip-steel" />
            </>
          ) : (
            <>
              <rect x="10" y={BAR_Y - 2.25} width={W - 20} height="4.5" rx="2.25" className="grip-steel" />
              <rect x="1" y={BAR_Y - 10} width="7" height="20" rx="2" className="grip-steel" />
              <rect x={W - 8} y={BAR_Y - 10} width="7" height="20" rx="2" className="grip-steel" />
              <rect x="7" y={BAR_Y - 4.5} width="4" height="9" rx="1.2" className="grip-steel" />
              <rect x={W - 11} y={BAR_Y - 4.5} width="4" height="9" rx="1.2" className="grip-steel" />
            </>
          )}
          {spec.hold === "under" ? (
            <>
              {/* Palms toward you: the bar runs in front of the hands. */}
              {pair(spec.spread, BAR_Y, "under")}
              <rect x={CX - spec.spread - 13} y={BAR_Y - 2.25} width="26" height="4.5" className="grip-steel" />
              <rect x={CX + spec.spread - 13} y={BAR_Y - 2.25} width="26" height="4.5" className="grip-steel" />
            </>
          ) : pair(spec.spread, BAR_Y, "over")}
        </>
      ) : spec.kind === "handles" ? (
        <>
          <rect x={CX - spec.spread - 7} y="4" width={spec.spread * 2 + 14} height="5" rx="2.5" className="grip-steel" />
          <rect x={CX - spec.spread - 2.5} y="4" width="5" height={BAR_Y + 4} rx="2.5" className="grip-steel" />
          <rect x={CX + spec.spread - 2.5} y="4" width="5" height={BAR_Y + 4} rx="2.5" className="grip-steel" />
          {pair(spec.spread, BAR_Y + 1, "neutral")}
        </>
      ) : spec.kind === "vhandle" ? (
        <>
          <line x1={CX} y1="0" x2={CX} y2="6" className="grip-cable" />
          <path d={`M${CX - 13} 52 L${CX} 6 L${CX + 13} 52`} className="grip-steel-line" />
          <circle cx={CX} cy="6" r="3.5" className="grip-steel" />
          {pair(13, 40, "neutral")}
        </>
      ) : spec.kind === "angled" ? (
        <>
          {/* The V-shaped cable bar: sloping arms from the middle, ends angled down where the hands go. */}
          <line x1={CX} y1="0" x2={CX} y2="12" className="grip-cable" />
          <path d={`M${CX - spec.spread - 4} 56 L${CX - spec.spread} 25 L${CX} 14 L${CX + spec.spread} 25 L${CX + spec.spread + 4} 56`} className="grip-steel-line" />
          <circle cx={CX} cy="14" r="3.5" className="grip-steel" />
          {pair(spec.spread + 2.5, 44, "neutral", -8)}
        </>
      ) : (
        <>
          <line x1={CX} y1="0" x2={CX} y2="5" className="grip-cable" />
          <path d={`M${CX - 17} 50 Q${CX - 3} 16 ${CX} 5 Q${CX + 3} 16 ${CX + 17} 50`} className="grip-rope" />
          <circle cx={CX} cy="5.5" r="4" className="grip-steel" />
          {pair(17, 40, "neutral")}
        </>
      )}
    </svg>
  );
}
