import * as React from "react";

import type { LogoTeam } from "@feat/teamLogos/art/types";
import { useLogoArt } from "@feat/teamLogos/hooks/useLogoArt";
import { logoTeamOf } from "@feat/teamLogos/logoTeam";
import { svgAddress } from "@shared/utils/svgAddress";
import { uniformColors } from "@shared/utils/teamColors";

import Jersey, { type JerseyProps } from "./Jersey";

/** The team's decorated letter, or a plain one for a team that took its logo off. */
const CapLetter: React.FunctionComponent<Omit<JerseyProps, "site"> & { color: string }> = ({
  team,
  colors,
  letters,
  color,
}) => {
  const art = useLogoArt();
  const isPlain = team.logo?.hiddenOnUniforms;
  // As text, because the editor makes new objects with every key typed.
  const wanted = JSON.stringify(logoTeamOf({ ...team, colors }));
  const address = React.useMemo(
    () => (art && !isPlain ? svgAddress(art.drawCapLetter(JSON.parse(wanted) as LogoTeam)) : null),
    [art, isPlain, wanted],
  );
  if (address) return <image href={address} x="51" y="11.5" width="18" height="18" />;
  return (
    <text x="60" y="28" textAnchor="middle" fontSize="14" fontWeight="800" fill={color}>
      {Array.from(letters)[0]}
    </text>
  );
};

/** Cap, shirt and pants of a team, for an svg with the viewBox "0 0 120 150". */
const UniformDrawing: React.FunctionComponent<JerseyProps> = (props) => {
  const { colors, site } = props;
  const uniform = uniformColors(colors, site);
  return (
    <>
      <path d="M38 118h44l3 30H64l-4-18-4 18H35z" fill={uniform.pants} />
      <Jersey {...props} />
      <path d="M37 32a23 23 0 0 1 46 0z" fill={uniform.cap} />
      <path d="M35 32h50c5 0 8 7 2 8-16-4-38-4-54 0-6-1-3-8 2-8z" fill={uniform.cap} />
      <CapLetter {...props} color={uniform.capLetter} />
    </>
  );
};

export default UniformDrawing;
