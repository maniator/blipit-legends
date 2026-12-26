import * as React from "react";

import Icon from "@shared/components/Icon";
import { compactNavigation } from "@shared/utils/mediaQueries";

import { Bar, Brand, Control, Label, More, Panel, Row, Tools } from "./styles";

export type HeaderItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
  onSelect: () => void;
  current?: boolean;
  essential?: boolean;
  testId?: string;
  accessibleName?: string;
};

type Props = {
  brand: React.ReactNode;
  home: Pick<HeaderItem, "label" | "href" | "current" | "onSelect" | "testId">;
  items: HeaderItem[];
  settings: React.ReactNode;
  onPanelChange: (open: boolean) => void;
  route: string;
};

type PanelName = "more" | "settings" | null;

/** The host supplies URLs, actions, settings and branding. The bar owns only disclosure and focus. */
export default function AppHeader({ brand, home, items, settings, onPanelChange, route }: Props) {
  const [panel, setPanel] = React.useState<PanelName>(null);
  const [compact, setCompact] = React.useState(
    () => window.matchMedia?.(compactNavigation).matches ?? false,
  );
  const bar = React.useRef<HTMLElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const panelId = React.useId();

  React.useLayoutEffect(() => {
    const element = bar.current!;
    const root = document.documentElement.style;
    const measure = () => root.setProperty("--header-height", `${element.offsetHeight}px`);
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.removeProperty("--header-height");
    };
  }, []);

  React.useEffect(() => {
    const media = window.matchMedia?.(compactNavigation);
    const resize = () => {
      setCompact(media.matches);
      setPanel(null);
    };
    media?.addEventListener("change", resize);
    return () => media?.removeEventListener("change", resize);
  }, []);

  React.useLayoutEffect(() => setPanel(null), [route]);
  React.useLayoutEffect(() => onPanelChange(panel !== null), [panel, onPanelChange]);

  const close = () => {
    setPanel(null);
    trigger.current?.focus({ preventScroll: true });
  };

  React.useEffect(() => {
    if (!panel) return;
    const outside = (event: Event) => {
      if (!bar.current?.contains(event.target as Node)) setPanel(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [panel]);

  const select = (item: Pick<HeaderItem, "href" | "onSelect">) => (event: React.MouseEvent) => {
    if (
      item.href &&
      (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
    )
      return;
    event.preventDefault();
    if (panel) close();
    item.onSelect();
  };

  const action = (item: HeaderItem) => (
    <Control
      key={item.id}
      as={item.href ? "a" : "button"}
      href={item.href}
      data-testid={item.testId ?? `header-${item.id}`}
      aria-label={item.accessibleName ?? item.label}
      title={item.label}
      aria-current={item.current ? "page" : undefined}
      onClick={select(item)}
    >
      {item.icon}
      <Label>{item.label}</Label>
    </Control>
  );
  const overflow = items.filter((item) => !item.essential);
  const settingsButton = (
    <Control
      type="button"
      data-testid="header-settings"
      aria-label="Settings"
      title="Settings"
      ref={compact ? undefined : trigger}
      aria-controls={panel ? panelId : undefined}
      aria-expanded={panel === "settings"}
      onClick={() => {
        if (panel === "settings") close();
        else {
          if (compact) trigger.current?.focus();
          setPanel("settings");
        }
      }}
    >
      <Icon name="settings" size={20} />
      <Label>Settings</Label>
    </Control>
  );

  return (
    <Bar ref={bar} data-testid="global-header">
      <Row>
        <Brand
          href={home.href}
          onClick={select(home)}
          aria-label={home.label}
          aria-current={home.current ? "page" : undefined}
          data-testid={home.testId ?? "header-home"}
        >
          {brand}
        </Brand>
        <Tools aria-label="Main">
          {items.filter((item) => !compact || item.essential).map(action)}
          {compact ? (
            <More
              type="button"
              ref={trigger}
              aria-expanded={!!panel}
              aria-controls={panel ? panelId : undefined}
              data-active={overflow.some((item) => item.current)}
              aria-label="More pages and settings"
              data-testid="header-more"
              onClick={() => setPanel(panel ? null : "more")}
            >
              <Icon name="more" size={20} />
              More
            </More>
          ) : (
            settingsButton
          )}
        </Tools>
      </Row>
      {panel && (
        <Panel
          id={panelId}
          aria-label={panel === "more" ? "More" : "Settings"}
          data-testid="header-panel"
        >
          {panel === "more" ? (
            <>
              {overflow.map(action)}
              {settingsButton}
            </>
          ) : (
            settings
          )}
          <Control type="button" aria-label="Close" onClick={close} data-testid="header-close">
            <Icon name="close" size={18} />
            Close
          </Control>
        </Panel>
      )}
    </Bar>
  );
}
