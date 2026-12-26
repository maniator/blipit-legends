import type { PresentationGate, PresentationSource } from "@feat/gameplay/context/presentation";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useHeldBack } from "./useHeldBack";

const source: PresentationSource = {
  subscribe: () => () => {},
  snapshot: () => ({ revealedSeq: 0, settled: true }),
};

const open = async (whenReady = () => Promise.resolve()) => {
  const attach = vi.fn();
  const release = vi.fn();
  let openedFirst = false;
  const hold = vi.fn(() => release);
  const onOpen = vi.fn(() => {
    openedFirst = attach.mock.lastCall?.[0] !== source;
  });
  const gate = { attach, hold } as unknown as PresentationGate;
  const view = renderHook((props) => useHeldBack({ gate, source, whenReady, onOpen, ...props }), {
    initialProps: { ready: false, park: "Oaks" },
  });
  const setReady = (ready: boolean, park = "Oaks") =>
    act(async () => view.rerender({ ready, park }));
  return { attach, hold, release, setReady, unmount: view.unmount, openedFirst: () => openedFirst };
};

describe("holding the page back to what has been shown", () => {
  it("lets the game start only once there is a picture", async () => {
    const { attach, setReady, openedFirst } = await open();
    expect(attach).not.toHaveBeenCalled();
    await setReady(true);
    expect(attach.mock.calls).toEqual([[source]]);
    // Or the first pitch would be thrown before the teams are introduced.
    expect(openedFirst()).toBe(true);
  });

  it("does not let go while the picture is rebuilt for another quality", async () => {
    const { attach, setReady } = await open();
    await setReady(true);
    await setReady(false);
    await setReady(true);
    expect(attach.mock.calls).toEqual([[source]]);
  });

  it("throws no pitch until the rebuilt picture is there", async () => {
    const { hold, release, setReady } = await open();
    await setReady(true);
    expect(hold).not.toHaveBeenCalled();
    await setReady(false);
    expect(hold).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
    await setReady(true);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("starts over, welcome included, for another game in another park", async () => {
    const whenReady = vi.fn(() => Promise.resolve());
    const { attach, setReady } = await open(whenReady);
    await setReady(true);
    // The old park is still on screen for a moment.
    await setReady(true, "Elms");
    expect(attach.mock.calls).toEqual([[source], [null]]);
    await setReady(false, "Elms");
    expect(whenReady).toHaveBeenCalledTimes(1);
    await setReady(true, "Elms");
    expect(whenReady).toHaveBeenCalledTimes(2);
    expect(attach.mock.calls).toEqual([[source], [null], [source]]);
  });

  it("lets go when the 3D view goes away", async () => {
    const { attach, setReady, unmount } = await open();
    await setReady(true);
    unmount();
    expect(attach).toHaveBeenLastCalledWith(null);
  });

  it("never starts the game for a view that left during the welcome", async () => {
    let welcomed = () => {};
    const { attach, setReady, unmount } = await open(
      () => new Promise<void>((resolve) => (welcomed = resolve)),
    );
    await setReady(true);
    unmount();
    await act(async () => welcomed());
    expect(attach).not.toHaveBeenCalled();
  });
});
