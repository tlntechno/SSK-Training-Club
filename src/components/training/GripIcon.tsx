/**
 * A picture of a grip (2026-11-24: "can the grips be visualised?", then "draw an actual hand"). Seen by the lifter,
 * facing the bar: overhand shows the back of the hands with the knuckles over the bar and the thumbs inside; underhand
 * shows the palms with the fingers curled over the bar and the thumbs outside; neutral shows fists around upright
 * handles with the thumbs on top. Width is where the hands sit. Rope, V-handle and straight bar hang from a cable.
 */
type Hold = "over" | "under" | "neutral";
type Spec =
  | { kind: "bar"; hold: Exclude<Hold, "neutral">; spread: number; shortBar?: boolean }
  | { kind: "handles"; spread: number }
  | { kind: "rope" }
  | { kind: "vhandle" };

const SPECS: Record<string, Spec> = {
  "Overhand": { kind: "bar", hold: "over", spread: 24 },
  "Standard": { kind: "bar", hold: "over", spread: 24 },
  "Wide overhand": { kind: "bar", hold: "over", spread: 40 },
  "Wide": { kind: "bar", hold: "over", spread: 40 },
  "Close": { kind: "bar", hold: "over", spread: 15 },
  "Underhand": { kind: "bar", hold: "under", spread: 22 },
  "Straight bar": { kind: "bar", hold: "over", spread: 17, shortBar: true },
  "Neutral": { kind: "handles", spread: 22 },
  "Close neutral": { kind: "handles", spread: 14 },
  "Close (V-handle)": { kind: "vhandle" },
  "V-bar": { kind: "vhandle" },
  "Rope": { kind: "rope" }
};

const W = 120;
const CX = W / 2;
const BAR_Y = 30;

/** A right hand in local coordinates: the grip point at 0,0, the forearm going down. Mirrored for the left hand. */
function HandShape({ hold }: { hold: Hold }) {
  const forearm = <path className="grip-skin" d="M-6.5 12 L-7 26 L7 26 L6.5 12 Z" />;
  if (hold === "over") {
    // Back of the hand: four folded fingers along the top, knuckle line, thumb tucked in on the inner side.
    return (
      <>
        {forearm}
        <path className="grip-skin" d="M-11 -4 L11 -4 L10.5 9 Q9 17 0 17 Q-9 17 -10.5 9 Z" />
        {[0, 1, 2, 3].map((index) => <rect key={index} className="grip-skin" x={-11 + index * 5.5} y={-11 - (index === 1 || index === 2 ? 1.5 : 0)} width={5.5} height={11} rx={2.75} />)}
        {[-5.5, 0, 5.5].map((x) => <path key={x} className="grip-line" d={`M${x} 4 L${x} 9`} />)}
        <rect className="grip-skin" x={-19} y={-2.5} width={12} height={6} rx={3} transform="rotate(-18 -13 0.5)" />
      </>
    );
  }
  if (hold === "under") {
    // Palm toward you: the fingers come over the bar toward you, thumb on the outer side.
    return (
      <>
        {forearm}
        <path className="grip-skin" d="M-11 -2 L11 -2 L10.5 9 Q9 17 0 17 Q-9 17 -10.5 9 Z" />
        <path className="grip-line" d="M-6 9 Q0 12 7 6" />
        <rect className="grip-skin" x={7} y={-4} width={12} height={6} rx={3} transform="rotate(-35 8 2)" />
        {[0, 1, 2, 3].map((index) => {
          const x = -11 + index * 5.5;
          const top = -9 - (index === 1 || index === 2 ? 1.5 : 0);
          const tip = index === 3 ? 2 : 4;
          return (
            <g key={index}>
              <rect className="grip-skin" x={x} y={top} width={5.5} height={tip - top} rx={2.75} />
              <path className="grip-line" d={`M${x + 1.5} ${tip - 1.4} Q${x + 2.75} ${tip - 3} ${x + 4} ${tip - 1.4}`} />
            </g>
          );
        })}
      </>
    );
  }
  // Neutral: a fist around an upright handle, seen from the thumb side, palm toward the middle (negative x).
  return (
    <>
      <path className="grip-skin" d="M-5.5 12 L-6 24 L7 24 L6.5 12 Z" />
      <rect className="grip-skin" x={-9} y={-11} width={18} height={25} rx={7} />
      {[-4, 1.5, 7].map((y) => <path key={y} className="grip-line" d={`M-9 ${y} Q-4 ${y + 1.5} 1 ${y}`} />)}
      <rect className="grip-skin" x={-11} y={-14} width={17} height={6.5} rx={3.25} />
    </>
  );
}

function Hand({ x, y, hold, side }: { x: number; y: number; hold: Hold; side: "left" | "right" }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${side === "left" ? -1.2 : 1.2} 1.2)`}>
      <HandShape hold={hold} />
    </g>
  );
}

function Pair({ spread, y, hold }: { spread: number; y: number; hold: Hold }) {
  return (
    <>
      <Hand x={CX - spread} y={y} hold={hold} side="left" />
      <Hand x={CX + spread} y={y} hold={hold} side="right" />
    </>
  );
}

export function GripIcon({ grip }: { grip: string }) {
  const spec = SPECS[grip];
  if (!spec) return null;
  return (
    <svg className="training-grip-icon" viewBox={`0 0 ${W} 62`} aria-hidden="true" focusable="false">
      {spec.kind === "bar" ? (
        <>
          {spec.shortBar ? <line x1={CX} y1="0" x2={CX} y2={BAR_Y} className="grip-cable" /> : null}
          <line x1={spec.shortBar ? CX - 30 : 4} y1={BAR_Y} x2={spec.shortBar ? CX + 30 : W - 4} y2={BAR_Y} className="grip-bar" />
          {spec.shortBar ? null : <><line x1="10" y1={BAR_Y - 7} x2="10" y2={BAR_Y + 7} className="grip-bar grip-bar--sleeve" /><line x1={W - 10} y1={BAR_Y - 7} x2={W - 10} y2={BAR_Y + 7} className="grip-bar grip-bar--sleeve" /></>}
          <Pair spread={spec.spread} y={BAR_Y} hold={spec.hold} />
        </>
      ) : spec.kind === "handles" ? (
        <>
          <path d={`M${CX - spec.spread} 10 L${CX - spec.spread} 56 M${CX + spec.spread} 10 L${CX + spec.spread} 56 M${CX - spec.spread - 6} 10 L${CX + spec.spread + 6} 10`} className="grip-bar" />
          <Pair spread={spec.spread} y={BAR_Y + 2} hold="neutral" />
        </>
      ) : spec.kind === "vhandle" ? (
        <>
          <line x1={CX} y1="0" x2={CX} y2="5" className="grip-cable" />
          <path d={`M${CX} 5 L${CX - 14} 46 M${CX} 5 L${CX + 14} 46`} className="grip-bar" />
          <circle cx={CX} cy="6" r="3" className="grip-knot" />
          <Pair spread={13} y={42} hold="neutral" />
        </>
      ) : (
        <>
          <line x1={CX} y1="0" x2={CX} y2="5" className="grip-cable" />
          <path d={`M${CX} 5 Q${CX - 4} 14 ${CX - 18} 46 M${CX} 5 Q${CX + 4} 14 ${CX + 18} 46`} className="grip-rope" />
          <path d={`M${CX} 5 Q${CX - 4} 14 ${CX - 18} 46 M${CX} 5 Q${CX + 4} 14 ${CX + 18} 46`} className="grip-rope-twist" />
          <circle cx={CX} cy="6" r="3.5" className="grip-knot" />
          <Pair spread={17} y={42} hold="neutral" />
        </>
      )}
    </svg>
  );
}
