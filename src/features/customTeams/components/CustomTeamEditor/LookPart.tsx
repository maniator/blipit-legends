import * as React from "react";

import type { TeamColors } from "@storage/types";

import type { EditorAction, EditorState } from "./editorState";
import { TeamColorsSection } from "./TeamColorsSection";
import { TeamJerseySection } from "./TeamJerseySection";
import { TeamLogoSection } from "./TeamLogoSection";
import { LookTab, LookTabs, Scroller } from "./workspaceStyles";

const TABS = [
  { id: "colors", label: "Colors" },
  { id: "jersey", label: "Jersey" },
  { id: "mascot", label: "Mascot" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const STEP: Partial<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 };

type Props = {
  teamId: string;
  generatedColors?: TeamColors;
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
  /** What stops the team from being saved, or was kept. */
  children?: React.ReactNode;
};

/** Colors, jersey and mascot, one at a time so that they fit beside the 3D players. */
export const LookPart: React.FunctionComponent<Props> = ({
  teamId,
  generatedColors,
  state,
  dispatch,
  children,
}) => {
  const [open, setOpen] = React.useState<TabId>("colors");
  const tabs = React.useRef<HTMLDivElement>(null);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const at = TABS.findIndex(({ id }) => id === open);
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? TABS.length - 1
          : at + (STEP[event.key] ?? 0);
    if (to === at) return;
    event.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length].id;
    setOpen(next);
    tabs.current?.querySelector<HTMLElement>(`#look-tab-${next}`)?.focus();
  };

  return (
    <>
      <LookTabs ref={tabs} role="tablist" aria-label="Look" onKeyDown={onKeyDown}>
        {TABS.map(({ id, label }) => (
          <LookTab
            key={id}
            type="button"
            role="tab"
            id={`look-tab-${id}`}
            aria-selected={id === open}
            aria-controls="look-panel"
            tabIndex={id === open ? 0 : -1}
            onClick={() => setOpen(id)}
            data-testid={`look-tab-${id}`}
          >
            {label}
          </LookTab>
        ))}
      </LookTabs>
      <Scroller role="tabpanel" id="look-panel" aria-labelledby={`look-tab-${open}`}>
        {children}
        {open === "colors" && (
          <TeamColorsSection
            teamId={teamId}
            generatedColors={generatedColors}
            state={state}
            dispatch={dispatch}
          />
        )}
        {open === "jersey" && (
          <TeamJerseySection teamId={teamId} state={state} dispatch={dispatch} />
        )}
        {open === "mascot" && <TeamLogoSection teamId={teamId} state={state} dispatch={dispatch} />}
      </Scroller>
    </>
  );
};
