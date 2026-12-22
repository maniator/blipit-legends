import * as React from "react";

import type { Director, DirectorSnapshot } from "@feat/broadcast/director/Director";
import { useAutoReplay } from "@feat/broadcast/hooks/useAutoReplay";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useIdleControls } from "./useIdleControls";

type Options = Parameters<typeof useIdleControls>[1];

const Stage: React.FunctionComponent<Partial<Options>> = (options) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const state = useIdleControls(ref, {
    held: false,
    locked: false,
    tapEndsReplay: false,
    ...options,
  });
  return (
    <section>
      <canvas data-testid="picture" />
      <div ref={ref} data-testid="overlay" data-state={JSON.stringify(state)}>
        <button type="button">Pause</button>
      </div>
    </section>
  );
};

const setUp = (options: Partial<Options> = {}) => {
  const { getByTestId, getByRole, rerender } = render(<Stage {...options} />);
  const picture = getByTestId("picture");
  const send = (type: string, x: number, more: object = {}) =>
    fireEvent(
      picture,
      Object.assign(
        new MouseEvent(type, { bubbles: true, clientX: x, clientY: 50, button: 0 }),
        { isPrimary: true, pointerType: "touch" },
        more,
      ),
    );
  return {
    send,
    button: getByRole("button"),
    tap: (more: object = {}) => {
      send("pointerdown", 100, more);
      send("pointerup", 100, more);
      send("click", 100, more);
    },
    drag: () => {
      send("pointerdown", 100);
      send("pointermove", 160);
      // Back where it began, which is still no tap.
      send("pointermove", 100);
      send("pointerup", 100);
      send("click", 100);
    },
    change: (next: Partial<Options>) => rerender(<Stage {...next} />),
    shown: () => !JSON.parse(getByTestId("overlay").dataset.state!).idle,
    dismissed: () => JSON.parse(getByTestId("overlay").dataset.state!).dismissed,
  };
};

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the controls over the picture", () => {
  it("leave by themselves, and hide or show with a tap", () => {
    const { tap, shown, dismissed } = setUp();
    wait(8000);
    expect(shown()).toBe(false);
    expect(dismissed()).toBe(false);
    tap();
    expect(shown()).toBe(true);
    tap();
    expect(shown()).toBe(false);
    expect(dismissed()).toBe(true);
    tap();
    wait(3900);
    expect(shown()).toBe(true);
    wait(200);
    expect(shown()).toBe(false);
  });

  it("only change once the tap is over, so it cannot press a button that appears", () => {
    const { send, shown } = setUp();
    wait(8000);
    send("pointerdown", 100);
    send("pointerup", 100);
    expect(shown()).toBe(false);
    send("click", 100);
    expect(shown()).toBe(true);
  });

  it("stay as they are while a finger looks around, or two pinch", () => {
    const { drag, send, tap, shown } = setUp();
    drag();
    expect(shown()).toBe(true);
    send("pointerdown", 100);
    send("pointerdown", 200, { isPrimary: false });
    send("click", 100);
    expect(shown()).toBe(true);
    tap();
    drag();
    expect(shown()).toBe(false);
  });

  it("do not hide when a button is pressed", () => {
    const { button, shown } = setUp();
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    expect(shown()).toBe(true);
  });

  it("can be tapped away while the game is paused, and never leave by themselves then", () => {
    const { tap, shown } = setUp({ held: true });
    wait(60_000);
    expect(shown()).toBe(true);
    tap();
    expect(shown()).toBe(false);
  });

  it("never go while a decision waits or a panel is open, even if they were away", () => {
    const { tap, change, shown } = setUp({ held: true });
    tap();
    change({ held: true, locked: true });
    expect(shown()).toBe(true);
    tap();
    tap();
    expect(shown()).toBe(true);
  });

  it("come back when the game is over", () => {
    const { tap, change, shown } = setUp();
    tap();
    change({ held: true });
    expect(shown()).toBe(true);
  });

  it("stay for the tap that ends an automatic replay", () => {
    const { tap, shown } = setUp({ tapEndsReplay: true });
    tap();
    expect(shown()).toBe(true);
  });

  it.each(["on", "on its way"])(
    "stay for the tap that ends an automatic replay in the real wiring (%s)",
    (when) => {
      const dropped = vi.fn();
      const Broadcast: React.FunctionComponent = () => {
        const stage = React.useRef<HTMLElement>(null);
        const overlay = React.useRef<HTMLDivElement>(null);
        const [replaying, setReplaying] = React.useState(true);
        const [director] = React.useState(() => ({
          dropAutoReplay: () => {
            dropped();
            setReplaying(false);
            return true;
          },
        }));
        const show = {
          clip: replaying && when === "on" ? { kind: "auto" } : null,
          replayComing: replaying && when !== "on",
        } as DirectorSnapshot;
        const { autoReplay } = useAutoReplay({
          director: director as unknown as Director,
          show,
          stage,
          wanted: true,
          onSkip: () => {},
        });
        const { idle } = useIdleControls(overlay, {
          held: false,
          locked: false,
          tapEndsReplay: autoReplay || show.replayComing,
        });
        return (
          <section ref={stage}>
            <canvas data-testid="picture" />
            <div ref={overlay} data-testid="overlay" data-idle={idle} />
          </section>
        );
      };
      const { getByTestId } = render(<Broadcast />);
      const tap = () => {
        const init = { bubbles: true, clientX: 9, clientY: 9 };
        const down = Object.assign(new MouseEvent("pointerdown", init), { isPrimary: true });
        fireEvent(getByTestId("picture"), down);
        fireEvent(getByTestId("picture"), new MouseEvent("click", init));
      };
      tap();
      expect(dropped).toHaveBeenCalledOnce();
      expect(getByTestId("overlay").dataset.idle).toBe("false");
      tap();
      expect(getByTestId("overlay").dataset.idle).toBe("true");
    },
  );

  it("ignore a pen that hovers away after its tap", () => {
    const { tap, send, shown } = setUp();
    tap({ pointerType: "pen" });
    send("pointermove", 160, { pointerType: "pen" });
    expect(shown()).toBe(false);
  });

  it("follow a mouse: a click hides them until it really moves", () => {
    const mouse = { pointerType: "mouse" };
    const { tap, send, shown } = setUp();
    tap(mouse);
    expect(shown()).toBe(false);
    send("pointermove", 103, mouse);
    expect(shown()).toBe(false);
    send("pointermove", 140, mouse);
    expect(shown()).toBe(true);
    // Reaching for the picture and clicking it is one gesture, and asks for the controls.
    tap(mouse);
    expect(shown()).toBe(true);
    wait(1000);
    tap(mouse);
    expect(shown()).toBe(false);
  });

  it("come back for any key", () => {
    const { tap, shown } = setUp();
    tap();
    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(shown()).toBe(true);
  });
});
