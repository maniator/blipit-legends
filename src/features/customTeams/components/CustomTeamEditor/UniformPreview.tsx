import * as React from "react";

import UniformDrawing from "@feat/customTeams/components/UniformDrawing";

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
      {SITES.map(({ site, label }) => (
        <UniformFigure key={site}>
          <UniformSvg viewBox="0 0 120 150" aria-hidden="true" data-testid={`uniform-${site}`}>
            <UniformDrawing colors={colors} letters={letters} site={site} />
          </UniformSvg>
          <UniformCaption>{label}</UniformCaption>
        </UniformFigure>
      ))}
    </UniformRow>
  );
};

export default UniformPreview;
