import * as React from "react";

import type { PlayEvent } from "@feat/gameplay/context/index";
import {
  GameProviderWrapper,
  useAuthoritativeGameContext,
  useGameContext,
  usePlayEvents,
} from "@feat/gameplay/context/index";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { PresentationSource } from "./presentation";
import { PresentationProvider, usePresentationGate } from "./presentation";

const makeSource = () => {
  let shown: ReturnType<PresentationSource["snapshot"]> = { revealedSeq: 0, settled: true };
  const listeners = new Set<() => void>();
  const source: PresentationSource = {
    subscribe: (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    snapshot: () => shown,
  };
  const show = (next: typeof shown) => {
    shown = next;
    listeners.forEach((notify) => notify());
  };
  return { source, show };
};

const setup = (active: boolean) =>
  renderHook(
    () => ({
      shown: useGameContext(),
      live: useAuthoritativeGameContext(),
      events: usePlayEvents() as readonly PlayEvent[],
      gate: usePresentationGate(),
    }),
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameProviderWrapper>
          <PresentationProvider active={active} instant={false}>
            {children}
          </PresentationProvider>
        </GameProviderWrapper>
      ),
    },
  );

describe("PresentationProvider", () => {
  it("shows results at once in Classic", () => {
    const { result } = setup(false);
    expect(result.current.gate).toBeNull();
    act(() => result.current.live.dispatch({ type: "strike", payload: { swung: true } }));
    expect(result.current.live.strikes).toBe(1);
    expect(result.current.shown.strikes).toBe(1);
  });

  it("is not ready for a pitch until something can show it", () => {
    const { result } = setup(true);
    expect(result.current.gate?.ready).toBe(false);
    act(() => result.current.gate!.attach(makeSource().source));
    expect(result.current.gate?.ready).toBe(true);
    act(() => result.current.gate!.attach(null));
    expect(result.current.gate?.ready).toBe(false);
  });

  it("holds back the count, the log and the next pitch until the play is revealed", () => {
    const { result } = setup(true);
    const { source, show } = makeSource();
    act(() => result.current.gate!.attach(source));
    act(() => result.current.live.dispatch({ type: "strike", payload: { swung: true } }));

    const [event] = result.current.events;
    expect(event).toBeDefined();
    expect(result.current.live.strikes).toBe(1);
    expect(result.current.shown.strikes).toBe(0);
    expect(result.current.shown.log).not.toBe(result.current.live.log);
    expect(result.current.gate?.ready).toBe(false);

    act(() => show({ revealedSeq: event.seq, settled: false }));
    expect(result.current.shown.strikes).toBe(1);
    expect(result.current.shown.log).toBe(result.current.live.log);
    expect(result.current.gate?.ready).toBe(false);

    act(() => show({ revealedSeq: event.seq, settled: true }));
    expect(result.current.gate?.ready).toBe(true);
  });

  it("does not wait between pitches while plays are passed over", () => {
    const { result } = setup(true);
    const { source, show } = makeSource();
    act(() => result.current.gate!.attach(source));
    expect(result.current.gate?.instant).toBe(false);
    act(() => show({ revealedSeq: 0, settled: true, skipping: true }));
    expect(result.current.gate?.instant).toBe(true);
    act(() => show({ revealedSeq: 0, settled: true }));
    expect(result.current.gate?.instant).toBe(false);
  });

  it("offers a manager decision only once the field is settled", () => {
    const { result } = setup(true);
    const { source, show } = makeSource();
    act(() => result.current.gate!.attach(source));
    act(() => show({ revealedSeq: 0, settled: false }));
    act(() =>
      result.current.live.dispatch({
        type: "set_pending_decision",
        payload: { kind: "defensive_shift" },
      }),
    );
    expect(result.current.live.pendingDecision).not.toBeNull();
    expect(result.current.shown.pendingDecision).toBeNull();
    act(() => show({ revealedSeq: 0, settled: true }));
    expect(result.current.shown.pendingDecision).toEqual({ kind: "defensive_shift" });
  });
});
