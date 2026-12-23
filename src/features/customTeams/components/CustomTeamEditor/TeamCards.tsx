import * as React from "react";

import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { TEAM_COLOR_OPTIONS, teamColorsOf } from "@shared/utils/teamColors";

import { type EditorState, logoChoiceOf } from "./editorState";
import { CardDetail, Chevron, PartCard } from "./workspaceStyles";

type Props = {
  teamId: string;
  state: EditorState;
  /** The lists are on the page already where there is room for them. */
  withRoster: boolean;
  onOpen: (part: "name" | "look" | "players", list?: "bench" | "pitchers") => void;
};

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

export const colorName = (value: string): string =>
  TEAM_COLOR_OPTIONS.find((option) => option.value === value)?.name ?? "Custom color";

/** The way to each part of a saved team, with how it is now. */
export const TeamCards: React.FunctionComponent<Props> = ({
  teamId,
  state,
  withRoster,
  onOpen,
}) => {
  const { name, city, abbreviation, lineup, bench, pitchers } = state;
  const colors = teamColorsOf({ id: teamId, colors: state.colors });
  const starters = pitchers.filter(({ position }) => position === "SP").length;
  const cards = [
    {
      id: "look",
      title: "Look",
      detail: `${colorName(colors.primary)} and ${colorName(colors.secondary)}, jersey, mascot`,
      open: () => onOpen("look"),
      picture: (
        <TeamLogo team={{ id: teamId, name, city, colors, logo: logoChoiceOf(state) }} size={40} />
      ),
    },
    ...(withRoster
      ? [
          {
            id: "lineup",
            title: "Lineup",
            detail: `${lineup.length} of 9, in batting order`,
            open: () => onOpen("players"),
          },
          {
            id: "bench",
            title: "Bench",
            detail: bench.length ? plural(bench.length, "hitter") : "Nobody yet. Optional.",
            open: () => onOpen("players", "bench"),
          },
          {
            id: "pitchers",
            title: "Pitchers",
            detail: pitchers.length
              ? `${plural(starters, "starter")}, ${plural(pitchers.length - starters, "reliever")}`
              : "Nobody yet",
            open: () => onOpen("players", "pitchers"),
          },
        ]
      : []),
    {
      id: "name",
      title: "Name and city",
      detail: [name, abbreviation, city].filter((text) => text.trim()).join(" · "),
      open: () => onOpen("name"),
    },
  ];
  return cards.map(({ id, title, detail, open, ...card }) => (
    <PartCard key={id} type="button" onClick={open} data-testid={`team-card-${id}`}>
      {"picture" in card && card.picture}
      <span>
        {title}
        <CardDetail>{detail}</CardDetail>
      </span>
      <Chevron aria-hidden="true">›</Chevron>
    </PartCard>
  ));
};
