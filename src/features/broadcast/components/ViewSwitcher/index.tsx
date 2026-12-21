import * as React from "react";

import { SrOnly } from "../shared.styles";
import { Choice, LongLabel, Reason, Switch } from "./styles";

export type GameView = "classic" | "broadcast";

export interface ViewSwitcherProps {
  view: GameView;
  onViewChange: (view: GameView) => void;
  /** Why 3D cannot be used here, in words for the viewer. Null when it can. */
  unavailableReason?: string | null;
}

const VIEWS: { value: GameView; label: string }[] = [
  { value: "classic", label: "Classic" },
  { value: "broadcast", label: "3D" },
];

export const ViewSwitcher: React.FunctionComponent<ViewSwitcherProps> = ({
  view,
  onViewChange,
  unavailableReason = null,
}) => {
  const name = React.useId();
  const reasonId = React.useId();
  return (
    <div data-testid="view-switcher">
      <Switch aria-describedby={unavailableReason ? reasonId : undefined}>
        <SrOnly as="legend">Game view</SrOnly>
        {VIEWS.map(({ value, label }) => (
          <Choice key={value}>
            <input
              type="radio"
              name={name}
              value={value}
              checked={view === value}
              disabled={value === "broadcast" && unavailableReason !== null}
              onChange={() => onViewChange(value)}
            />
            {label}
            {value === "broadcast" && <LongLabel>&nbsp;Broadcast</LongLabel>}
          </Choice>
        ))}
      </Switch>
      {unavailableReason && <Reason id={reasonId}>{unavailableReason}</Reason>}
    </div>
  );
};
