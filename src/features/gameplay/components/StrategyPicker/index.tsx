import * as React from "react";

import type { Strategy } from "@feat/gameplay/context/index";

import { STRATEGIES } from "./strategies";
import StrategyChoices from "./StrategyChoices";
import { Arrow, Current, Effect, OpenButton, Picker } from "./styles";

type Props = {
  strategy: Strategy;
  onChange: (strategy: Strategy) => void;
};

/**
 * The team's strategy, and a list that opens in place to change it. A phone's own list has no room
 * to say what each one does. It isn't a dialog, because the game goes on behind it, and it isn't
 * moved elsewhere in the page, because 3D in full screen shows only what is inside the stage.
 */
const StrategyPicker: React.FunctionComponent<Props> = ({ strategy, onChange }) => {
  const [open, setOpen] = React.useState(false);
  const pickerRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const current = STRATEGIES.find(({ value }) => value === strategy) ?? STRATEGIES[0];

  // Start at the strategy in use, with as much of the list in view as fits.
  React.useEffect(() => {
    if (!open) return;
    pickerRef.current?.scrollIntoView?.({ block: "nearest" });
    pickerRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open || e.key !== "Escape") return;
    // Escape also closes the panel around this and leaves the filled view.
    e.preventDefault();
    e.stopPropagation();
    close();
  };

  return (
    <Picker ref={pickerRef} onKeyDown={handleKeyDown} data-testid="strategy-picker">
      <OpenButton
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-describedby={open ? undefined : `${id}-effect`}
        onClick={() => setOpen((was) => !was)}
        data-testid="strategy-button"
      >
        <span>
          Strategy: <Current>{current.name}</Current>
        </span>
        <Arrow $open={open} aria-hidden="true">
          ▾
        </Arrow>
      </OpenButton>
      {open ? (
        <div id={`${id}-list`}>
          <Effect>Counts from the next pitch, whenever your team bats.</Effect>
          <StrategyChoices
            label="Strategy"
            value={strategy}
            onChoose={(chosen) => {
              onChange(chosen);
              close();
            }}
          />
        </div>
      ) : (
        <Effect id={`${id}-effect`}>{current.effect}</Effect>
      )}
    </Picker>
  );
};

export default StrategyPicker;
