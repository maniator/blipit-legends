import * as React from "react";

import type { EditorPlayer, EditorState, RosterSection } from "./editorState";
import { SectionHeading } from "./styles";
import { OpenRow, RosterList, RowName, RowNumber, RowPosition } from "./workspaceStyles";

type Props = {
  state: EditorState;
  savedNumbers: ReadonlyMap<string, number>;
  openId: string;
  onOpenPlayer: (playerId: string) => void;
};

const LISTS: readonly { section: RosterSection; title: string }[] = [
  { section: "lineup", title: "Lineup" },
  { section: "bench", title: "Bench" },
  { section: "pitchers", title: "Pitchers" },
];

const numberText = (number: number | undefined): string =>
  number === undefined ? "" : `#${number}`;

/** On a desktop, everybody stays beside the open player. */
export const PlayerIndex: React.FunctionComponent<Props> = ({
  state,
  savedNumbers,
  openId,
  onOpenPlayer,
}) => (
  <nav aria-label="Players">
    {LISTS.filter(({ section }) => state[section].length > 0).map(({ section, title }) => (
      <React.Fragment key={section}>
        <SectionHeading>{title}</SectionHeading>
        <RosterList>
          {(state[section] as EditorPlayer[]).map(({ id, name, position, jerseyNumber }) => (
            <li key={id}>
              <OpenRow
                type="button"
                $short
                aria-current={id === openId ? "true" : undefined}
                onClick={() => onOpenPlayer(id)}
              >
                <RowPosition>{position || "–"}</RowPosition>
                <RowName>{name.trim() || "New player"}</RowName>
                <RowNumber>{numberText(jerseyNumber ?? savedNumbers.get(id))}</RowNumber>
              </OpenRow>
            </li>
          ))}
        </RosterList>
      </React.Fragment>
    ))}
  </nav>
);
