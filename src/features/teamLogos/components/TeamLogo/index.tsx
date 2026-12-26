import * as React from "react";

import { useLogoArt } from "../../hooks/useLogoArt";
import { logoTeamOf, type TeamWithLogo } from "../../logoTeam";
import { logoAddress } from "./logoAddress";
import { LogoBox, LogoImage } from "./styles";

/** Up to this many pixels, the simpler drawing reads better. */
const LARGEST_SMALL_LOGO = 40;

type Props = {
  /** Undefined while the team is being looked up. */
  team: TeamWithLogo | null | undefined;
  /** Width and height in pixels. */
  size: number;
  /** Leaves room for a name right after the logo. Off inside rows that space their own parts. */
  gap?: boolean;
};

/** A team's mascot. Decorative: the team's name always stands beside it. */
const TeamLogo: React.FunctionComponent<Props> = ({ team, size, gap = false }) => {
  const art = useLogoArt();
  const variant = size <= LARGEST_SMALL_LOGO ? "small" : "full";
  const address = art && team ? logoAddress(art, logoTeamOf(team), variant) : null;
  return (
    <LogoBox $size={size} $gap={gap} aria-hidden="true" data-testid="team-logo">
      {address && <LogoImage src={address} alt="" draggable={false} />}
    </LogoBox>
  );
};

export default TeamLogo;
