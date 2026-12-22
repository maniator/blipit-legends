import * as React from "react";

import type { Pacing } from "@feat/broadcast/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { usePlayEvents } from "@feat/gameplay/context/index";

import type { AtBatHistory } from "./atBatHistory";
import { EMPTY_HISTORY, extendHistory } from "./atBatHistory";
import { buildGraphics } from "./buildGraphics";
import type { BroadcastGraphic } from "./graphic";
import { momentGraphic } from "./momentGraphic";

/** Faster pacing shows fewer graphics for less time, so they never pile up. */
const PACE: Record<Pacing, { scale: number; minWeight: number }> = {
  realistic: { scale: 1, minWeight: 0 },
  brisk: { scale: 0.6, minWeight: 0 },
  fast: { scale: 0.35, minWeight: 1 },
  instant: { scale: 0, minWeight: 3 },
};

interface Options {
  revealed: PlayEvent | null;
  pacing: Pacing;
  /** Freezes the current graphic: user pause or replay. */
  held: boolean;
  /** The revealed play is still going on, so the next hitter is not introduced yet. */
  unfolding: boolean;
  /** Plays are being passed over, too fast for any graphic. */
  skipping: boolean;
  /** The play after which skipping ahead stopped for a big moment. */
  momentSeq: number | null;
}

/**
 * Shows the graphics for the latest revealed play one after another. A newer play replaces
 * whatever is left, so the queue is bounded by a single event.
 */
export const useGraphicQueue = ({
  revealed,
  pacing,
  held,
  unfolding,
  skipping,
  momentSeq,
}: Options): BroadcastGraphic | null => {
  const events = usePlayEvents();
  const [history, setHistory] = React.useState<AtBatHistory>(EMPTY_HISTORY);
  const known = extendHistory(history, events);
  if (known !== history) setHistory(known);

  const { scale, minWeight } = PACE[pacing];
  const queue = React.useMemo(() => {
    if (!revealed || skipping) return [];
    const graphics = buildGraphics(revealed, known);
    // Say why the skipping stopped, not how a play ended that nobody saw.
    const shown =
      revealed.seq === momentSeq
        ? [momentGraphic(revealed), ...graphics.filter(({ kind }) => kind === "matchup")]
        : graphics;
    return shown.filter((graphic) => graphic.weight >= minWeight);
  }, [revealed, known, minWeight, skipping, momentSeq]);

  const [done, setDone] = React.useState<{ seq: number; ids: string[] }>({ seq: -1, ids: [] });
  const seq = revealed?.seq ?? -1;
  const finished = done.seq === seq ? done.ids : [];
  const next = queue.find((graphic) => !finished.includes(graphic.id)) ?? null;
  const current = unfolding && next?.kind === "matchup" ? null : next;
  const currentId = current?.id ?? null;
  const holdMs = (current?.hold ?? 0) * scale * 1000;

  const elapsedRef = React.useRef<{ id: string | null; ms: number }>({ id: null, ms: 0 });
  React.useEffect(() => {
    if (!currentId) return;
    if (elapsedRef.current.id !== currentId) elapsedRef.current = { id: currentId, ms: 0 };
    if (held) return;
    const startedAt = performance.now();
    const timer = setTimeout(
      () =>
        setDone((previous) => ({
          seq,
          ids: previous.seq === seq ? [...previous.ids, currentId] : [currentId],
        })),
      Math.max(0, holdMs - elapsedRef.current.ms),
    );
    return () => {
      clearTimeout(timer);
      elapsedRef.current = {
        id: currentId,
        ms: elapsedRef.current.ms + performance.now() - startedAt,
      };
    };
  }, [currentId, held, holdMs, seq]);

  return current;
};
