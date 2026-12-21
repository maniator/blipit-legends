import type { Announcer, Energy } from "@feat/broadcast/booth/types";

/** What has to be true for an exchange to make sense. Each name promises exactly one fact. */
export const MOMENTS = [
  "any",
  "early",
  "late",
  "extras",
  "close_late",
  "blowout",
  "scoreless",
  "slugfest",
  "runner_first",
  "loaded",
  "full_count",
  "long_at_bat",
  "two_out",
  "tiring",
  "dealing",
  "after_homerun",
  "after_strikeout",
  "after_walk",
  "after_single",
  "after_double",
  "after_triple",
  "after_double_play",
  "after_line_out",
  "after_fly_out",
  "after_ground_out",
  "after_steal",
  "after_caught_stealing",
  "after_pitching_change",
  "after_pinch_hitter",
  "after_shift",
  "while_deciding",
  "break_runs",
  "break_quiet",
  "stretch",
] as const;
export type Moment = (typeof MOMENTS)[number];

/** Said between two pitches, or in the longer wait between half-innings. */
export type Slot = "pitch" | "break";

export interface Exchange {
  id: string;
  /** Two exchanges on one topic are kept apart. */
  topic: string;
  slot: Slot;
  when: Moment;
  /** The exchange this one picks up from. It only airs if that one did. */
  after?: string;
  /** Exchanges that would contradict or echo this one in the same game. */
  not: string[];
  lines: { speaker: Announcer; text: string; energy: Energy }[];
}

const HEAD =
  /^([a-z0-9-]+) \[([\w-]+)\] (pitch|break) (\w+)(?: after:([\w-]+))?(?: not:([\w,-]+))?$/;
const LINE = /^([WJ])(!{0,2}): (.+)$/;
const ENERGY: Record<string, Energy> = { "": "calm", "!": "engaged", "!!": "excited" };

const isMoment = (word: string): word is Moment => (MOMENTS as readonly string[]).includes(word);

/**
 * One exchange per line, written the way a script is read:
 *
 *     id [topic] slot moment after:earlier-id not:clashing-id | W: Line. / J!: Louder. / W!!: Loudest.
 */
export const parseBanter = (script: string): Exchange[] =>
  script
    .trim()
    .split("\n")
    .map((row) => {
      const split = row.indexOf(" | ");
      const head = HEAD.exec(row.slice(0, split));
      if (!head || !isMoment(head[4])) throw new Error(`Unreadable banter: ${row}`);
      const [, id, topic, slot, when, after, not] = head;
      return {
        id,
        topic,
        slot: slot as Slot,
        when,
        after,
        not: not ? not.split(",") : [],
        lines: row
          .slice(split + 3)
          .split(" / ")
          .map((part) => {
            const line = LINE.exec(part);
            if (!line) throw new Error(`Unreadable line in ${id}: ${part}`);
            return {
              speaker: line[1] === "W" ? "play_by_play" : "color",
              text: line[3],
              energy: ENERGY[line[2]],
            } as const;
          }),
      };
    });
