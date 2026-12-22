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
  const gate = { attach } as unknown as PresentationGate;
  const view = renderHook(({ ready }) => useHeldBack({ gate, source, ready, whenReady }), {
    initialProps: { ready: false },
  });
  const setReady = (ready: boolean) => act(async () => view.rerender({ ready }));
  return { attach, setReady, unmount: view.unmount };
};

describe("holding the page back to what has been shown", () => {
  it("lets the game start only once there is a picture", async () => {
    const { attach, setReady } = await open();
    expect(attach).not.toHaveBeenCalled();
    await setReady(true);
    expect(attach.mock.calls).toEqual([[source]]);
  });

  it("does not let go while the picture is rebuilt for another quality", async () => {
    const { attach, setReady } = await open();
    await setReady(true);
    await setReady(false);
    await setReady(true);
    expect(attach.mock.calls).toEqual([[source]]);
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
