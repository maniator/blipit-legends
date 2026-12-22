import * as React from "react";

import type { TeamColors } from "@storage/types";

import { Chip } from "./styles";

type Props = { colors: TeamColors };

/** Small two-color dot beside a team's name. Decorative: the name already says which team it is. */
const TeamColorChip: React.FunctionComponent<Props> = ({ colors }) => (
  <Chip
    aria-hidden="true"
    data-testid="team-color-chip"
    data-colors={`${colors.primary} ${colors.secondary}`}
    style={{
      background: `linear-gradient(135deg, ${colors.primary} 50%, ${colors.secondary} 50%)`,
    }}
  />
);

export default TeamColorChip;
