import * as React from "react";

import { useTheme } from "styled-components";

import type { ScorebugView } from "../scorebugView";

/** First, second, third. */
const SPOTS = [
  [30, 18],
  [20, 8],
  [10, 18],
] as const;
const HALF = 6;

const BaseDiamond: React.FunctionComponent<{ bases: ScorebugView["bases"] }> = ({ bases }) => {
  const { colors } = useTheme();
  return (
    <svg viewBox="0 0 40 26" width="44" height="29" aria-hidden="true">
      {SPOTS.map(([x, y], i) => (
        <rect
          key={`${x}-${y}`}
          data-testid={`bug-base-${i + 1}`}
          data-occupied={bases[i].occupied}
          x={x - HALF}
          y={y - HALF}
          width={HALF * 2}
          height={HALF * 2}
          transform={`rotate(45 ${x} ${y})`}
          fill={bases[i].occupied ? colors.accentBright : "transparent"}
          stroke={bases[i].occupied ? colors.accentBright : colors.textDimmer}
          strokeWidth="1.5"
        />
      ))}
    </svg>
  );
};

export default BaseDiamond;
