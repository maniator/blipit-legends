import * as React from "react";

import { automaticStripes, stripesAt } from "@blipit/scene3d/renderer/characters/stripes";
import { chestLogo } from "@feat/teamLogos/chestLogo";
import { useLogoArt } from "@feat/teamLogos/hooks/useLogoArt";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { svgAddress } from "@shared/utils/svgAddress";
import { uniformColors } from "@shared/utils/teamColors";

import type { JerseyStripes, TeamColors } from "@storage/types";

export type JerseyProps = {
  team: TeamWithLogo;
  colors: TeamColors;
  /** The short name, on the front unless a logo is there. */
  letters: string;
  site: "home" | "road";
};

/** Where a logo goes: small ones over the heart, which is on the right as we look at it. */
const LOGO_PLACES = {
  small: { x: 63, y: 61, size: 22 },
  big: { x: 40, y: 66, size: 40 },
} as const;

const SLEEVES = "M44 50c6 8 26 8 32 0M10 84l17 8M110 84l-17 8";
const FRONT = "M56 57V119M64 57V119";
const PINSTRIPES =
  "M39 53V120M45 52V120M51 55V120M57 57V120M63 57V120M69 55V120M75 52V120M81 53V120" +
  "M27 58 13 90M33 55 18 93M93 58 107 90M87 55 102 93";

const Stripes: React.FunctionComponent<{ stripes: JerseyStripes; color: string }> = ({
  stripes,
  color,
}) => {
  const onSleeves = stripes === "sleeves" || stripes === "frontAndSleeves";
  const onFront = stripes === "front" || stripes === "frontAndSleeves";
  return (
    <g fill="none" stroke={color} data-stripes={stripes}>
      {onSleeves && <path d={SLEEVES} strokeWidth="4" />}
      {onFront && <path d={FRONT} strokeWidth="2" />}
      {stripes === "pinstripes" && <path d={PINSTRIPES} strokeWidth="0.9" />}
    </g>
  );
};

/** Drawn again only when it changes, since the team editor shows a dozen jerseys at once. */
const useChestLogo = ({ team, colors, site }: Omit<JerseyProps, "letters">) => {
  const art = useLogoArt();
  // As text, because the editor makes new objects with every key typed. Stripes are left out.
  const wanted = JSON.stringify([{ ...team, jersey: { front: team.jersey?.front } }, colors, site]);
  return React.useMemo(() => {
    if (!art) return null;
    const [worn, inColors, at] = JSON.parse(wanted) as [TeamWithLogo, TeamColors, "home" | "road"];
    const logo = chestLogo(art, worn, { colors: inColors, site: at });
    return logo && { size: logo.size, address: svgAddress(logo.picture) };
  }, [art, wanted]);
};

/** The front of a team's shirt, in the box from 8, 50 to 112, 120. */
const Jersey: React.FunctionComponent<JerseyProps> = ({ team, colors, letters, site }) => {
  const { jersey, lettering } = uniformColors(colors, site);
  const logo = useChestLogo({ team, colors, site });
  const place = logo && LOGO_PLACES[logo.size];
  const stripes = team.jersey?.stripes ?? automaticStripes({ ...colors, abbreviation: letters });
  return (
    <>
      <path
        d="M44 50 20 60 8 88l17 8 9-15v39h52V81l9 15 17-8-12-28-24-10c-6 8-26 8-32 0z"
        fill={jersey}
      />
      <Stripes stripes={stripesAt(stripes, site === "home")} color={lettering} />
      {logo && place ? (
        <image href={logo.address} x={place.x} y={place.y} width={place.size} height={place.size} />
      ) : (
        <text
          x="60"
          y="90"
          textAnchor="middle"
          fontSize="19"
          fontWeight="800"
          fill={lettering}
          stroke={jersey}
          strokeWidth="3"
          paintOrder="stroke"
        >
          {letters}
        </text>
      )}
    </>
  );
};

export default Jersey;
