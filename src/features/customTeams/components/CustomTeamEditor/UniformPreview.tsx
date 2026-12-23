import * as React from "react";

import UniformDrawing from "@feat/customTeams/components/UniformDrawing";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";

import type { TeamColors } from "@storage/types";

import { UniformCaption, UniformFigure, UniformRow, UniformSvg } from "./teamColorsStyles";

type Props = {
  team: TeamWithLogo;
  colors: TeamColors;
  abbreviation: string;
  homeOnly?: boolean;
  /** Off where the picture around it has its own. */
  captions?: boolean;
};

const SITES = [
  { site: "home", label: "Home" },
  { site: "road", label: "Road" },
] as const;

/** The short name on a jersey, also before one is typed. */
export const lettersOf = (abbreviation: string): string =>
  (abbreviation.trim() || "BL").toUpperCase();

const UniformPreview: React.FunctionComponent<Props> = ({
  team,
  colors,
  abbreviation,
  homeOnly = false,
  captions = true,
}) => {
  const letters = lettersOf(abbreviation);
  return (
    <UniformRow>
      {(homeOnly ? SITES.slice(0, 1) : SITES).map(({ site, label }) => (
        <UniformFigure key={site}>
          <UniformSvg viewBox="0 0 120 150" aria-hidden="true" data-testid={`uniform-${site}`}>
            <UniformDrawing team={team} colors={colors} letters={letters} site={site} />
          </UniformSvg>
          {captions && <UniformCaption>{label}</UniformCaption>}
        </UniformFigure>
      ))}
    </UniformRow>
  );
};

export default UniformPreview;
