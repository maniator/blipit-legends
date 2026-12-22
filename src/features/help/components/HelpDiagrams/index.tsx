import * as React from "react";

import { Caption, Dot, DotRow, Drawing, Figure, MiniScore } from "./styles";

/** The infield with the running order. The caption says the same in words. */
export const DiamondDiagram: React.FunctionComponent = () => (
  <Figure>
    <Drawing viewBox="0 0 320 236" aria-hidden="true">
      <path className="grass" d="M160 214 L40 94 A170 170 0 0 1 280 94 Z" />
      <path className="dirt" d="M160 214 L76 130 L160 46 L244 130 Z" />
      <path className="grass" d="M160 184 L106 130 L160 76 L214 130 Z" />
      <circle className="dirt" cx="160" cy="130" r="13" />
      <path
        className="path"
        d="M172 190 L220 142 M232 118 L172 58 M148 58 L88 118 M88 142 L148 202"
      />
      <path className="arrow" d="M224 138 L222 150 L212 140 Z" />
      <path className="arrow" d="M168 54 L180 56 L170 66 Z" />
      <path className="arrow" d="M84 122 L86 110 L96 120 Z" />
      <path className="arrow" d="M152 206 L140 204 L150 194 Z" />
      <rect className="base" x="153" y="39" width="14" height="14" transform="rotate(45 160 46)" />
      <rect className="base" x="69" y="123" width="14" height="14" transform="rotate(45 76 130)" />
      <rect
        className="base"
        x="237"
        y="123"
        width="14"
        height="14"
        transform="rotate(45 244 130)"
      />
      <path className="base" d="M151 206 H169 V214 L160 223 L151 214 Z" />
      <text x="256" y="134">
        1st
      </text>
      <text x="160" y="32" textAnchor="middle">
        2nd
      </text>
      <text x="64" y="134" textAnchor="end">
        3rd
      </text>
      <text x="180" y="224">
        Home
      </text>
      <text x="160" y="112" textAnchor="middle">
        Pitcher
      </text>
    </Drawing>
    <Caption>Runners go from home to first, second and third, then back home.</Caption>
  </Figure>
);

const INNINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

type CountProps = {
  label: string;
  lit: number;
  total: number;
  color: "bsoBall" | "bsoStrike" | "bsoOut";
};

const CountDots: React.FunctionComponent<CountProps> = ({ label, lit, total, color }) => (
  <span>
    {label}
    {Array.from({ length: total }, (_, index) => (
      <Dot key={index} $lit={index < lit} $color={color} />
    ))}
  </span>
);

/** A made-up score in the style of the real scoreboard. The caption reads it out. */
export const ScoreboardDiagram: React.FunctionComponent = () => (
  <Figure>
    <div aria-hidden="true">
      <MiniScore>
        <thead>
          <tr>
            <th />
            {INNINGS.map((inning) => (
              <th key={inning}>{inning}</th>
            ))}
            <th className="total">R</th>
            <th className="total">H</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>LAK</th>
            {INNINGS.map((inning) => (
              <td key={inning}>{[2, 0, 1][inning - 1] ?? "-"}</td>
            ))}
            <td className="total">3</td>
            <td className="total">5</td>
          </tr>
          <tr>
            <th>RIV</th>
            {INNINGS.map((inning) => (
              <td key={inning}>{[0, 1][inning - 1] ?? "-"}</td>
            ))}
            <td className="total">1</td>
            <td className="total">2</td>
          </tr>
        </tbody>
      </MiniScore>
      <DotRow>
        <CountDots label="B" lit={2} total={3} color="bsoBall" />
        <CountDots label="S" lit={1} total={2} color="bsoStrike" />
        <CountDots label="O" lit={2} total={2} color="bsoOut" />
      </DotRow>
    </div>
    <Caption>
      An example: LAK lead 3 to 1 in the third inning. The batter has two balls and one strike, and
      there are two outs.
    </Caption>
  </Figure>
);
