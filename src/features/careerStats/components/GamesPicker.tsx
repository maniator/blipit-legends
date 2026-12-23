import * as React from "react";

import {
  TeamSelect,
  TeamSelectLabel,
  TeamSelectorRow,
} from "@feat/careerStats/pages/CareerStatsPage/styles";
import type { CareerParts, GamePart } from "@feat/careerStats/utils/gameChoices";

type Props = { parts: CareerParts; chosen: GamePart; onChoose: (key: string) => void };

const Choice: React.FunctionComponent<{ part: GamePart | null; name?: string }> = ({
  part,
  name,
}) =>
  part &&
  part.games.length > 0 && (
    <option value={part.key}>
      {name ?? part.fullName}
      {part.note === "Abandoned" && " (abandoned)"}
    </option>
  );

/** Picks the games that the numbers below it are of. */
const GamesPicker: React.FunctionComponent<Props> = ({ parts, chosen, onChoose }) => {
  const id = React.useId();
  const { all, league, playoffs, exhibitions, older, olderPlayoffs, leagues } = parts;
  const seasonCount = leagues.reduce((count, { seasons }) => count + seasons.length, 0);
  // With a single season, "League games" would be that season again.
  const isLeagueWorthIt = seasonCount > 1 || (older && seasonCount > 0);
  return (
    <TeamSelectorRow>
      <TeamSelectLabel htmlFor={id}>Games:</TeamSelectLabel>
      <TeamSelect
        id={id}
        data-testid="career-games-select"
        value={chosen.key}
        onChange={(event) => onChoose(event.target.value)}
      >
        <option value={all.key}>{all.fullName}</option>
        {(isLeagueWorthIt || chosen === league) && <Choice part={league} />}
        {(seasonCount > 1 || chosen === playoffs) && <Choice part={playoffs} name="All playoffs" />}
        <Choice part={exhibitions} />
        <Choice part={older} />
        <Choice part={olderPlayoffs} />
        {leagues.map(({ key, name, whole, seasons }) => (
          <optgroup key={key} label={name}>
            {(seasons.length > 1 || chosen === whole) && <Choice part={whole} name="All seasons" />}
            {[...seasons].reverse().map((season) => (
              <React.Fragment key={season.key}>
                <Choice part={season} name={season.label} />
                <Choice part={season.playoffs} name={`${season.label}, playoffs`} />
              </React.Fragment>
            ))}
          </optgroup>
        ))}
      </TeamSelect>
    </TeamSelectorRow>
  );
};

export default GamesPicker;
