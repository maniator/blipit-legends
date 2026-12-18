import * as React from "react";

import type { Replay } from "@feat/gameplay/broadcast/renderer/replay";
import { Button } from "@feat/gameplay/components/GameControls/styles";

import { ReplayBar, ReplayMarker, Scrubber } from "./ReplayControls.styles";

interface Props {
  replay: Replay;
  reducedMotion: boolean;
}

export default function ReplayControls({ replay, reducedMotion }: Props) {
  const { clip, last, highlight, playing, rate, fraction } = React.useSyncExternalStore(
    replay.subscribe,
    replay.getState,
  );
  if (!last) return null;

  return (
    <ReplayBar role="group" aria-label="Instant replay">
      {clip ? (
        <>
          <ReplayMarker>Replay</ReplayMarker>
          <Button
            type="button"
            onClick={() => replay.toggle()}
            aria-label={
              playing ? "Pause replay" : fraction === 1 ? "Restart replay" : "Play replay"
            }
          >
            {playing ? "Pause" : fraction === 1 ? "Restart" : "Play"}
          </Button>
          <Scrubber
            type="range"
            aria-label="Replay position"
            min={0}
            max={1000}
            value={Math.round(fraction * 1000)}
            aria-valuetext={`${Math.round(fraction * 100)}%`}
            onChange={(event) => replay.seek(event.currentTarget.valueAsNumber / 1000)}
          />
          <Button
            type="button"
            aria-label="Half-speed replay"
            aria-pressed={rate === 0.5}
            onClick={() => replay.setRate(rate === 1 ? 0.5 : 1)}
          >
            ½×
          </Button>
          <Button type="button" onClick={() => replay.stop()}>
            Exit replay
          </Button>
        </>
      ) : (
        <>
          <Button type="button" onClick={() => replay.start(last, reducedMotion)}>
            Replay last play
          </Button>
          {highlight && highlight !== last && (
            <Button type="button" onClick={() => replay.start(highlight, reducedMotion)}>
              Replay highlight
            </Button>
          )}
        </>
      )}
    </ReplayBar>
  );
}
