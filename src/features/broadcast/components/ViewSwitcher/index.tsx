import * as React from "react";

import { chooseWatching, useBroadcastSettings } from "../settings";
import { SrOnly } from "../shared.styles";
import { Beta, Choice, LongLabel, Reason, Switch } from "./styles";

export type GameView = "classic" | "broadcast";

export interface ViewSwitcherProps {
  view: GameView;
  onViewChange: (view: GameView) => void;
  /** Why 3D cannot be used here, in words for the viewer. Null when it can. */
  unavailableReason?: string | null;
  /** Why 3D did not start last time. It can be tried again. */
  lastFailure?: string | null;
  /**
   * For the game's top row, where only two choices fit on a small phone: classic, and the way of
   * following the broadcast that is in use. "Ways to watch" inside the broadcast has them all.
   */
  compact?: boolean;
}

/** Radio is a broadcast without the picture, so it needs neither the download nor a 3D device. */
type Choosable = GameView | "radio";

const VIEWS: { value: Choosable; label: string }[] = [
  { value: "classic", label: "Classic" },
  { value: "broadcast", label: "3D" },
  { value: "radio", label: "Radio" },
];

export const ViewSwitcher: React.FunctionComponent<ViewSwitcherProps> = ({
  view,
  onViewChange,
  unavailableReason = null,
  lastFailure = null,
  compact = false,
}) => {
  const note = unavailableReason ?? lastFailure;
  const name = React.useId();
  const reasonId = React.useId();
  const [settings, setSettings] = useBroadcastSettings();
  const onRadio = settings.watching === "radio";
  const possible = onRadio || unavailableReason === null;
  const chosen: Choosable = view === "classic" || !possible ? "classic" : onRadio ? "radio" : view;
  const spare = onRadio ? "broadcast" : "radio";
  const views =
    compact && unavailableReason === null ? VIEWS.filter(({ value }) => value !== spare) : VIEWS;
  const choose = (value: Choosable) => {
    if (value === "radio") setSettings(chooseWatching(settings, "radio"));
    else if (value === "broadcast" && onRadio) setSettings(chooseWatching(settings, "tv"));
    onViewChange(value === "classic" ? "classic" : "broadcast");
  };
  return (
    <div data-testid="view-switcher">
      <Switch aria-describedby={note ? reasonId : undefined}>
        <SrOnly as="legend">Game view</SrOnly>
        {views.map(({ value, label }) => (
          <Choice key={value}>
            <input
              type="radio"
              name={name}
              value={value}
              checked={chosen === value}
              disabled={value === "broadcast" && unavailableReason !== null}
              onChange={() => choose(value)}
            />
            {label}
            {value === "broadcast" && (
              <>
                <LongLabel>&nbsp;Broadcast</LongLabel>
                <Beta>&nbsp;(Beta)</Beta>
              </>
            )}
          </Choice>
        ))}
      </Switch>
      {note && (
        <Reason id={reasonId} role="status" data-testid="broadcast-unavailable">
          {note}
        </Reason>
      )}
    </div>
  );
};
