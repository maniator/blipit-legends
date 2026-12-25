import * as React from "react";

import { ChangedDot, PlayerTabButton, PlayerTabs } from "./playerStyles";
import { SrOnly } from "./workspaceStyles";

type Props<T extends string> = {
  label: string;
  tabs: readonly { id: T; label: string }[];
  open: T;
  /** The id of the panel that they open. */
  panelId: string;
  /** Tabs with something in them that was changed by hand. */
  changed?: ReadonlySet<string>;
  testId: string;
  onOpen: (tab: T) => void;
};

const STEP: Partial<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 };

/** The id of a tab's button, which names the panel. */
export const tabId = (panelId: string, tab: string): string => `${panelId}-tab-${tab}`;

/** Tabs that the arrow keys, Home and End go through. */
export const Tabs = <T extends string>({
  label,
  tabs,
  open,
  panelId,
  changed,
  testId,
  onOpen,
}: Props<T>) => {
  const onKeyDown = (event: React.KeyboardEvent) => {
    const at = tabs.findIndex(({ id }) => id === open);
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : at + (STEP[event.key] ?? 0);
    if (to === at) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length].id;
    onOpen(next);
    document.getElementById(tabId(panelId, next))?.focus();
  };
  return (
    <PlayerTabs role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <PlayerTabButton
          key={tab.id}
          type="button"
          role="tab"
          id={tabId(panelId, tab.id)}
          aria-selected={tab.id === open}
          aria-controls={panelId}
          tabIndex={tab.id === open ? 0 : -1}
          onClick={() => onOpen(tab.id)}
          data-testid={`${testId}-${tab.id}`}
        >
          {tab.label}
          {changed?.has(tab.id) && (
            <>
              <ChangedDot />
              <SrOnly>, changed</SrOnly>
            </>
          )}
        </PlayerTabButton>
      ))}
    </PlayerTabs>
  );
};
