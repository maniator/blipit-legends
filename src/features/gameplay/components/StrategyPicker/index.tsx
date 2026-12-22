import * as React from "react";

import type { Strategy } from "@feat/gameplay/context/index";
import Icon from "@shared/components/Icon";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import { mq } from "@shared/utils/mediaQueries";

import { STRATEGIES } from "./strategies";
import StrategyChoices from "./StrategyChoices";
import {
  Arrow,
  CloseButton,
  Current,
  Effect,
  OpenButton,
  Picker,
  Sheet,
  SheetHeader,
  SheetTitle,
} from "./styles";

/** How long a press meant for the sheet can still land after it has gone. */
const LATE_PRESS_MS = 600;

type Props = {
  strategy: Strategy;
  onChange: (strategy: Strategy) => void;
  /** A timed question is waiting. One that arrives puts the phone's sheet away. */
  decisionWaiting?: boolean;
};

/**
 * The team's strategy, and a list of them all to change it. A phone's own list has no room to say
 * what each one does. On phones the list is a sheet from the bottom of the screen, where all five
 * fit; elsewhere it opens in place. Neither blocks the page, because the game goes on behind it, and
 * neither moves elsewhere in the page, because 3D in full screen shows only what is in the stage.
 */
const StrategyPicker: React.FunctionComponent<Props> = ({
  strategy,
  onChange,
  decisionWaiting = false,
}) => {
  const [open, setOpen] = React.useState(false);
  const pickerRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const sheetRef = React.useRef<HTMLDivElement>(null);
  const id = React.useId();
  const upright = useMediaQuery(mq.mobile);
  const sideways = useMediaQuery(mq.phoneLandscape);
  const asSheet = upright || sideways;
  const current = STRATEGIES.find(({ value }) => value === strategy) ?? STRATEGIES[0];

  // Start at the strategy in use, with as much of the list in view as fits.
  React.useEffect(() => {
    if (!open) return;
    // The browser's top layer: no panel around the sheet can cut it off or cover it.
    if (asSheet) sheetRef.current?.showPopover?.();
    else pickerRef.current?.scrollIntoView?.({ block: "nearest" });
    pickerRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [open, asSheet]);

  const close = React.useCallback(() => {
    // Focus that has already gone elsewhere, such as to a decision, stays there.
    if (pickerRef.current?.contains(document.activeElement)) buttonRef.current?.focus();
    setOpen(false);
  }, []);

  // A layout effect, so that focus is back on the button before the decision remembers where it was.
  React.useLayoutEffect(() => {
    if (!decisionWaiting || !asSheet || !sheetRef.current) return;
    close();
    // The decision's buttons appear where the sheet was. A press already on its way to the sheet
    // must not answer it.
    const swallow = (e: MouseEvent) => {
      if (e.detail === 0 || pickerRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("click", swallow, true);
    const stop = () => document.removeEventListener("click", swallow, true);
    setTimeout(stop, LATE_PRESS_MS);
  }, [decisionWaiting, asSheet, close]);

  // A tap beside the sheet puts it away.
  React.useEffect(() => {
    if (!open || !asSheet) return;
    const handlePress = (e: PointerEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", handlePress);
    return () => document.removeEventListener("pointerdown", handlePress);
  }, [open, asSheet, close]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open || e.key !== "Escape") return;
    // Escape also closes the panel around this and leaves the filled view.
    e.preventDefault();
    e.stopPropagation();
    close();
  };

  // Tabbing on past the sheet would move through controls hidden under it.
  const handleBlur = (e: React.FocusEvent) => {
    if (asSheet && e.relatedTarget && !pickerRef.current?.contains(e.relatedTarget)) {
      setOpen(false);
    }
  };

  const list = (
    <>
      <Effect id={`${id}-hint`}>Counts from the next pitch, whenever your team bats.</Effect>
      <StrategyChoices
        label="Strategy"
        describedBy={`${id}-hint`}
        value={strategy}
        onChoose={(chosen) => {
          onChange(chosen);
          close();
        }}
      />
    </>
  );

  return (
    <Picker
      ref={pickerRef}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      data-testid="strategy-picker"
    >
      <OpenButton
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup={asSheet ? "dialog" : undefined}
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
      {(!open || asSheet) && <Effect id={`${id}-effect`}>{current.effect}</Effect>}
      {open && !asSheet && <div id={`${id}-list`}>{list}</div>}
      {open && asSheet && (
        <Sheet
          ref={sheetRef}
          id={`${id}-list`}
          popover="manual"
          role="dialog"
          aria-labelledby={`${id}-title`}
          data-testid="strategy-sheet"
        >
          <SheetHeader>
            <SheetTitle id={`${id}-title`}>Strategy</SheetTitle>
            <CloseButton type="button" aria-label="Close strategies" onClick={close}>
              <Icon name="close" />
            </CloseButton>
          </SheetHeader>
          {list}
        </Sheet>
      )}
    </Picker>
  );
};

export default StrategyPicker;
