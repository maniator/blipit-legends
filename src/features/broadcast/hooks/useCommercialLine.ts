import * as React from "react";

import type { ScoreboardFeed } from "@blipit/scene3d/renderer/types";
import type { BoothConductor } from "@feat/broadcast/booth";
import type { BoothLine } from "@feat/broadcast/booth/types";
import { commercialLines, sponsorOf } from "@feat/broadcast/booth/writer/commercials";
import type { BroadcastSettings } from "@feat/broadcast/components/settings";
import { effectiveVolume, isInPark } from "@feat/broadcast/components/settings";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { State } from "@feat/gameplay/context/index";

/** Undefined when nobody reads the commercial. */
type Line = ScoreboardFeed["commercialLine"];

export type CommercialReader = "booth" | "loudspeakers" | null;

/** Who reads the commercials to somebody with these settings. */
export const commercialReader = (settings: BroadcastSettings): CommercialReader => {
  const { pacing, watching } = settings;
  if (pacing !== "realistic" && pacing !== "brisk") return null;
  if (effectiveVolume(settings, "booth") > 0) return "booth";
  return isInPark(watching) && effectiveVolume(settings, "pa") > 0 ? "loudspeakers" : null;
};

const halfOf = ({ inning, atBat }: State): string => `${inning}:${atBat}`;

export interface CommercialLine {
  /** Where the commercial before this half has got to, for the big screen. */
  lineFor(state: State, reader: CommercialReader): Line;
  /** The play with the break in it begins, and `booth` knows what it will say. */
  onBreak(script: PlayScript, reader: CommercialReader, booth: BoothConductor | null): void;
  /** The announcers begin this. */
  onSaid(line: BoothLine | null): void;
  /** The loudspeakers begin the line with this number, or have nothing to say. */
  onNumber(line: number | null): void;
  /** Too late for one that has not begun. */
  onOver(): void;
  /** Everybody was silenced. A joke already told stays on the screen. */
  onCut(): void;
}

interface Reading {
  half: string;
  reader: CommercialReader;
  line: Line;
}

/** The last line holds the joke, so nothing cuts the picture off after it. */
const isTold = ({ line }: Reading): boolean => line === 2;

/** Follows whoever reads a commercial, line by line. */
export const useCommercialLine = (): CommercialLine => {
  const [reading, setReading] = React.useState<Reading | null>(null);
  const texts = React.useRef<string[]>([]);

  const calls = React.useMemo(() => {
    const reach = (line: Line) => setReading((now) => now && { ...now, line });
    return {
      onBreak: (script: PlayScript, reader: CommercialReader, booth: BoothConductor | null) => {
        const { before, seq } = script.event;
        const sponsor = sponsorOf(before);
        const isBreak = script.cues.some(
          (cue) => cue.kind === "booth" && cue.beat === "half_break",
        );
        if (!isBreak || !sponsor) return;
        texts.current = commercialLines(sponsor).map(({ text }) => text);
        const isRead =
          reader === "booth" ? booth?.expects(seq, texts.current[0]) : reader === "loudspeakers";
        setReading({ half: halfOf(before), reader, line: isRead ? null : undefined });
      },
      onSaid: (said: BoothLine | null) => {
        const line = said ? texts.current.indexOf(said.text) : -1;
        if (line >= 0) reach(line as 0 | 1 | 2);
      },
      onNumber: (line: number | null) => reach(line === null ? undefined : (line as 0 | 1 | 2)),
      onOver: () => setReading((now) => (now?.line === null ? { ...now, line: undefined } : now)),
      onCut: () => setReading((now) => (now && !isTold(now) ? { ...now, line: undefined } : now)),
    };
  }, []);

  const lineFor = React.useCallback(
    (state: State, reader: CommercialReader): Line => {
      if (!sponsorOf(state)) return undefined;
      if (reading?.half === halfOf(state)) {
        // Whoever was reading has been turned off, or somebody else has the word.
        const isHeard = reading.reader === reader || isTold(reading);
        return isHeard ? reading.line : undefined;
      }
      // The half has only just turned. The break's own play comes next.
      return reader ? null : undefined;
    },
    [reading],
  );
  return React.useMemo(() => ({ ...calls, lineFor }), [calls, lineFor]);
};
