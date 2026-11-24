/**
 * A small picture of a grip (2026-11-24: "can the grips be visualised?"). Seen from the front: the bar or handle,
 * and two hands showing width and direction. Overhand wraps over the bar (∩), underhand cups under it (∪), neutral
 * holds vertical handles with palms facing; rope, V-handle and straight bar are drawn as the attachment itself.
 */
type Hold = "over" | "under" | "neutral";
type Spec = { kind: "bar"; hold: Hold; spread: number; shortBar?: boolean } | { kind: "rope" } | { kind: "vhandle" };

const SPECS: Record<string, Spec> = {
  "Overhand": { kind: "bar", hold: "over", spread: 10 },
  "Standard": { kind: "bar", hold: "over", spread: 10 },
  "Wide overhand": { kind: "bar", hold: "over", spread: 16 },
  "Wide": { kind: "bar", hold: "over", spread: 16 },
  "Close": { kind: "bar", hold: "over", spread: 5 },
  "Underhand": { kind: "bar", hold: "under", spread: 9 },
  "Neutral": { kind: "bar", hold: "neutral", spread: 9 },
  "Close neutral": { kind: "bar", hold: "neutral", spread: 5 },
  "Straight bar": { kind: "bar", hold: "over", spread: 7, shortBar: true },
  "Close (V-handle)": { kind: "vhandle" },
  "V-bar": { kind: "vhandle" },
  "Rope": { kind: "rope" }
};

const CX = 22;

function Hand({ x, hold }: { x: number; hold: Hold }) {
  if (hold === "over") return <path d={`M${x - 3.6} 18.5 Q${x - 3.6} 9.5 ${x} 9.5 Q${x + 3.6} 9.5 ${x + 3.6} 18.5`} className="grip-hand" />;
  if (hold === "under") return <path d={`M${x - 3.6} 13.5 Q${x - 3.6} 22.5 ${x} 22.5 Q${x + 3.6} 22.5 ${x + 3.6} 13.5`} className="grip-hand" />;
  // Neutral: a fist around a vertical handle, palm toward the middle.
  const side = x < CX ? -1 : 1;
  return <path d={`M${x - side * 3.4} 11 Q${x + side * 4} 11 ${x + side * 4} 16 Q${x + side * 4} 21 ${x - side * 3.4} 21`} className="grip-hand" />;
}

export function GripIcon({ grip }: { grip: string }) {
  const spec = SPECS[grip];
  if (!spec) return null;
  return (
    <svg className="training-grip-icon" viewBox="0 0 44 28" width="44" height="28" aria-hidden="true" focusable="false">
      {spec.kind === "bar" ? (
        <>
          {spec.hold === "neutral" ? (
            <>
              <line x1={CX - spec.spread} y1="7" x2={CX + spec.spread} y2="7" className="grip-bar" />
              <line x1={CX - spec.spread} y1="7" x2={CX - spec.spread} y2="24" className="grip-bar" />
              <line x1={CX + spec.spread} y1="7" x2={CX + spec.spread} y2="24" className="grip-bar" />
            </>
          ) : (
            <line x1={spec.shortBar ? CX - 13 : 3} y1="16" x2={spec.shortBar ? CX + 13 : 41} y2="16" className="grip-bar" />
          )}
          {spec.shortBar ? <line x1={CX} y1="3" x2={CX} y2="16" className="grip-cable" /> : null}
          <Hand x={CX - spec.spread} hold={spec.hold} />
          <Hand x={CX + spec.spread} hold={spec.hold} />
        </>
      ) : spec.kind === "vhandle" ? (
        <>
          <line x1={CX} y1="3" x2={CX} y2="7" className="grip-cable" />
          <path d={`M${CX} 7 L${CX - 5} 24 M${CX} 7 L${CX + 5} 24`} className="grip-bar" />
          <Hand x={CX - 5} hold="neutral" />
          <Hand x={CX + 5} hold="neutral" />
        </>
      ) : (
        <>
          <line x1={CX} y1="2" x2={CX} y2="6" className="grip-cable" />
          <path d={`M${CX} 6 Q${CX - 4} 14 ${CX - 8} 22 M${CX} 6 Q${CX + 4} 14 ${CX + 8} 22`} className="grip-rope" />
          <circle cx={CX - 8} cy="23.5" r="1.8" className="grip-knot" />
          <circle cx={CX + 8} cy="23.5" r="1.8" className="grip-knot" />
          <Hand x={CX - 8} hold="neutral" />
          <Hand x={CX + 8} hold="neutral" />
        </>
      )}
    </svg>
  );
}
