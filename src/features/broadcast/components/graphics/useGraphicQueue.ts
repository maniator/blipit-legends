import * as React from "react";

import type { Pacing, PregameMoment } from "@blipit/scene3d/timeline/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { usePlayEvents } from "@feat/gameplay/context/index";

import type { AtBatHistory } from "./atBatHistory";
import { EMPTY_HISTORY, extendHistory } from "./atBatHistory";
import type { CareerBook } from "./careerBook";
import type { BroadcastGraphic } from "./graphic";
import { pregameGraphic } from "./openingGraphics";
import type { Program } from "./program";
import { nextProgram, programGraphics } from "./program";

/** Faster pacing shows fewer graphics for less time, so they never pile up. */
const PACE: Record<Pacing, { scale: number; minWeight: number }> = {
  realistic: { scale: 1, minWeight: 0 },
  brisk: { scale: 0.6, minWeight: 0 },
  fast: { scale: 0.35, minWeight: 1 },
  instant: { scale: 0, minWeight: 3 },
};

interface Options {
  /** What the audience may know; the opening comes from it, before there is any play. */
  state: State;
  careers: CareerBook;
  revealed: PlayEvent | null;
  pacing: Pacing;
  /** Freezes the current graphic: user pause or replay. */
  held: boolean;
  /** The revealed play is still going on, so the next hitter is not introduced yet. */
  unfolding: boolean;
  /** The introductions before the first pitch, while they are on. They bring their own graphics. */
  pregame: PregameMoment | null;
  /** A play is on. Before the first one there is nothing to show yet. */
  underway: boolean;
  /** A manager decision is waiting. Boards and career numbers carry on after it. */
  deciding: boolean;
}

/**
 * Shows the graphics for the latest revealed play one after another. A newer play replaces
 * whatever is left, so the queue is bounded by a single play and the last manager's move.
 */
export const useGraphicQueue = ({
  state,
  careers,
  revealed,
  pacing,
  held,
  unfolding,
  pregame,
  underway,
  deciding,
}: Options): BroadcastGraphic | null => {
  const events = usePlayEvents();
  const [history, setHistory] = React.useState<AtBatHistory>(EMPTY_HISTORY);
  const known = extendHistory(history, events);
  if (known !== history) setHistory(known);

  const [program, setProgram] = React.useState<Program>(() =>
    nextProgram({ revealed: null, play: null }, revealed),
  );
  const showing = program.revealed === revealed ? program : nextProgram(program, revealed);
  if (showing !== program) setProgram(showing);

  const { scale, minWeight } = PACE[pacing];
  const queue = React.useMemo(
    () =>
      programGraphics(showing, { state, history: known, careers }).filter(
        (graphic) =>
          graphic.weight >= minWeight &&
          // At a quicker pace the first pitch comes before there is time for the first hitter.
          !(revealed === null && graphic.kind === "career" && pacing !== "realistic"),
      ),
    // Once a play has been shown, later changes of state are none of its business.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showing, known, careers, minWeight, pacing, revealed ? null : state],
  );

  // Kept through a manager's move, so what it interrupted goes on where it was.
  const seq = showing.play?.seq ?? -1;
  const [done, setDone] = React.useState<{ seq: number; ids: string[] }>({ seq: -1, ids: [] });
  const finished = done.seq === seq ? done.ids : [];
  const next = queue.find((graphic) => !finished.includes(graphic.id)) ?? null;
  const introduces = next?.kind === "matchup" || next?.kind === "career";
  const yields = next?.board !== undefined || next?.kind === "career";
  const waits =
    (unfolding && introduces) ||
    (deciding && yields) ||
    (!revealed && !underway) ||
    // During the introductions only a manager's own move is worth a graphic of its own.
    (pregame !== null && next?.kind !== "roster");
  const current = waits ? null : next;
  const currentId = current?.id ?? null;
  const holdMs = (current?.hold ?? 0) * scale * 1000;

  const elapsedRef = React.useRef<{ seq: number; ms: Record<string, number> }>({ seq, ms: {} });
  React.useEffect(() => {
    if (!currentId) return;
    if (elapsedRef.current.seq !== seq) elapsedRef.current = { seq, ms: {} };
    if (held) return;
    const { ms } = elapsedRef.current;
    const before = ms[currentId] ?? 0;
    const startedAt = performance.now();
    const timer = setTimeout(
      () =>
        setDone((previous) => ({
          seq,
          ids: previous.seq === seq ? [...previous.ids, currentId] : [currentId],
        })),
      Math.max(0, holdMs - before),
    );
    return () => {
      clearTimeout(timer);
      ms[currentId] = before + performance.now() - startedAt;
    };
  }, [currentId, held, holdMs, seq]);

  const board = pregame?.board;
  return current ?? (board ? pregameGraphic(state, { board, careers }) : null);
};
