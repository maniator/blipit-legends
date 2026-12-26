import * as React from "react";

import type { TvShow } from "../../booth/writer/phrases/promos";

/** The pictures are drawn for this many units, and keep their colors on any background. */
export const DRAWING = { width: 78, height: 82 } as const;

const INK = "#141820";
const CLOTH = "#283854";
const SKIN = "#e9b48c";
const PETAL = "#ffd640";
const FLY = "#4a5470";
const HAT = "#97683c";

const outline = { stroke: INK, strokeWidth: 2.4 } as const;
const strokes = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const Eyes: React.FunctionComponent<{ at: readonly [number, number]; fill: string }> = ({
  at: [x, y],
  fill,
}) => (
  <g fill={fill}>
    <ellipse cx={x - 4.3} cy={y} rx={1.8} ry={2.2} />
    <ellipse cx={x + 4.3} cy={y} rx={1.8} ry={2.2} />
  </g>
);

/** A fly in a detective's hat. */
const InfieldFly: React.FunctionComponent = () => (
  <>
    {[-1, 1].map((side) => (
      <React.Fragment key={side}>
        <ellipse cx={39 + side * 22} cy={42} rx={14} ry={9} fill="#def1ff" {...outline} />
        <path
          d={`M${39 + side * 9} 54L${39 + side * 17} 60M${39 + side * 8} 49L${39 + side * 17} 51`}
          {...strokes}
          stroke={INK}
          strokeWidth={2.6}
        />
      </React.Fragment>
    ))}
    <ellipse cx={39} cy={53} rx={12} ry={15} fill={FLY} {...outline} />
    <path d="M30 52H48M31 58H47" {...strokes} stroke={INK} strokeWidth={2.2} />
    <ellipse cx={39} cy={34} rx={12} ry={11} fill={FLY} {...outline} />
    <circle cx={33} cy={35} r={5.6} fill="#e23d33" stroke={INK} strokeWidth={1.6} />
    <circle cx={45} cy={35} r={5.6} fill="#e23d33" stroke={INK} strokeWidth={1.6} />
    <circle cx={33} cy={35} r={1.6} fill={INK} />
    <circle cx={45} cy={35} r={1.6} fill={INK} />
    <rect x={28} y={13} width={22} height={14} rx={6} fill={HAT} {...outline} />
    <rect x={29} y={21} width={20} height={4} fill="#4a2e1c" />
    <rect x={21} y={23.5} width={36} height={6} rx={3} fill={HAT} {...outline} />
  </>
);

/** A sunflower in a chef's hat. */
const DugoutKitchen: React.FunctionComponent = () => (
  <>
    {Array.from({ length: 12 }, (_, i) => (
      <circle
        key={i}
        cx={39 + 15 * Math.cos((i * Math.PI) / 6)}
        cy={46 + 15 * Math.sin((i * Math.PI) / 6)}
        r={5.8}
        fill={PETAL}
        stroke={INK}
        strokeWidth={1.8}
      />
    ))}
    <circle cx={39} cy={46} r={12.5} fill={PETAL} />
    <circle cx={39} cy={46} r={11} fill="#6e4426" stroke={INK} strokeWidth={1.8} />
    <Eyes at={[39, 45]} fill="#ffffff" />
    <path d="M34.5 49.5Q39 54.5 43.5 49.5" {...strokes} stroke="#ffffff" strokeWidth={1.8} />
    <path
      d="M28.5 31.5V22.5A7 7 0 1 1 31.5 9.5A8.5 8.5 0 0 1 46.5 9.5A7 7 0 1 1 49.5 22.5V31.5Z"
      fill="#ffffff"
      {...outline}
      strokeLinejoin="round"
    />
  </>
);

/** An umpire with his arms out: safe. */
const EverybodysSafe: React.FunctionComponent = () => (
  <>
    <path d="M9 45L28 50M50 50L69 45" {...strokes} stroke={INK} strokeWidth={11.8} />
    <path d="M9 45L28 50M50 50L69 45" {...strokes} stroke={CLOTH} strokeWidth={7} />
    <circle cx={8} cy={44.5} r={5} fill={SKIN} {...outline} />
    <circle cx={70} cy={44.5} r={5} fill={SKIN} {...outline} />
    <path d="M25 90V52Q25 44 33 44H45Q53 44 53 52V90Z" fill={CLOTH} {...outline} />
    <path d="M34 45H44L39 54Z" fill="#ffffff" {...outline} strokeLinejoin="round" />
    <ellipse cx={39} cy={31} rx={13} ry={14} fill={SKIN} {...outline} />
    <rect x={25.5} y={16} width={27} height={11} rx={5} fill="#1c263c" {...outline} />
    <rect x={23} y={23} width={32} height={5} rx={2.5} fill="#1c263c" {...outline} />
    <Eyes at={[39, 33]} fill={INK} />
    <path d="M33 38Q39 43.5 45 38" {...strokes} stroke={INK} strokeWidth={2.2} />
  </>
);

export const DRAWINGS: Record<TvShow["id"], React.FunctionComponent> = {
  infield_fly: InfieldFly,
  dugout_kitchen: DugoutKitchen,
  everybodys_safe: EverybodysSafe,
};
