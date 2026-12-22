import * as React from "react";

import { uniformColors } from "@shared/utils/teamColors";

import type { TeamColors } from "@storage/types";

import { UniformCaption, UniformFigure, UniformRow, UniformSvg } from "./teamColorsStyles";

type Props = {
  colors: TeamColors;
  abbreviation: string;
};

const SITES = [
  { site: "home", label: "Home" },
  { site: "road", label: "Road" },
] as const;

const UniformPreview: React.FunctionComponent<Props> = ({ colors, abbreviation }) => {
  const letters = abbreviation.trim() || "BL";
  return (
    <UniformRow>
      {SITES.map(({ site, label }) => {
        const uniform = uniformColors(colors, site);
        return (
          <UniformFigure key={site}>
            <UniformSvg viewBox="0 0 120 150" aria-hidden="true" data-testid={`uniform-${site}`}>
              <path d="M38 118h44l3 30H64l-4-18-4 18H35z" fill={uniform.pants} />
              <path
                d="M44 50 20 60 8 88l17 8 9-15v39h52V81l9 15 17-8-12-28-24-10c-6 8-26 8-32 0z"
                fill={uniform.jersey}
              />
              <path
                d="M44 50c6 8 26 8 32 0M10 84l17 8M110 84l-17 8"
                fill="none"
                stroke={uniform.lettering}
                strokeWidth="4"
              />
              <text
                x="60"
                y="90"
                textAnchor="middle"
                fontSize="19"
                fontWeight="800"
                fill={uniform.lettering}
              >
                {letters}
              </text>
              <path d="M37 32a23 23 0 0 1 46 0z" fill={uniform.cap} />
              <path d="M35 32h50c5 0 8 7 2 8-16-4-38-4-54 0-6-1-3-8 2-8z" fill={uniform.cap} />
              <text
                x="60"
                y="28"
                textAnchor="middle"
                fontSize="14"
                fontWeight="800"
                fill={uniform.capLetter}
              >
                {Array.from(letters)[0]}
              </text>
            </UniformSvg>
            <UniformCaption>{label}</UniformCaption>
          </UniformFigure>
        );
      })}
    </UniformRow>
  );
};

export default UniformPreview;
