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

const KNOT = /^={2,}\s*(\w+)\s*=*$/;
const LINE = /^(WALT|JOSIE):\s*(.+)$/;
const NAMES = /\{(batter|pitcher)\}/g;
const isMoment = (word: string): word is Moment => (MOMENTS as readonly string[]).includes(word);
const isEnergy = (word: string): word is Energy => word === "engaged" || word === "excited";

const list = (value: string | undefined): string[] =>
  value ? value.split(",").map((id) => id.trim()) : [];

/** Splits "words # tag # tag" the way ink does. */
const untag = (row: string): [text: string, tags: string[]] => {
  const [text, ...tags] = row.split("#").map((part) => part.trim());
  return [text, tags];
};

const readKnot = (id: string, rows: string[]): Exchange => {
  const fail = (why: string): never => {
    throw new Error(`Banter "${id}": ${why}`);
  };
  const facts = new Map<string, string>();
  const lines: Exchange["lines"] = [];
  for (const row of rows) {
    const [text, tags] = untag(row);
    if (!text) {
      for (const tag of tags) {
        const colon = tag.indexOf(":");
        if (colon < 0) fail(`the tag "${tag}" should look like name:value`);
        facts.set(tag.slice(0, colon).trim(), tag.slice(colon + 1).trim());
      }
      continue;
    }
    const spoken = LINE.exec(text);
    if (!spoken) return fail(`"${row}" should start with WALT: or JOSIE:`);
    // Each line gets one recording, so its words may not change apart from a player's name.
    if (/[{}|]|<>/.test(spoken[2].replace(NAMES, "")))
      fail(`"${row}" changes as it plays; write a second exchange instead`);
    const [energy = "calm"] = tags;
    if (energy !== "calm" && !isEnergy(energy)) return fail(`"${energy}" is not a mood`);
    lines.push({
      speaker: spoken[1] === "WALT" ? "play_by_play" : "color",
      text: spoken[2],
      energy,
    });
  }
  const slot = facts.get("slot");
  const when = facts.get("when") ?? "";
  const topic = facts.get("topic");
  if (slot !== "pitch" && slot !== "break") return fail(`slot is "${slot}", not pitch or break`);
  if (!isMoment(when)) return fail(`"${when}" is not a moment the game knows`);
  if (!topic) return fail("it needs a topic");
  if (!lines.length) return fail("nobody says anything");
  return { id, topic, slot, when, after: facts.get("after"), not: list(facts.get("not")), lines };
};

/** Reads the plain part of ink the banter is written in: one knot, its tags, and who says what. */
export const parseBanter = (ink: string): Exchange[] => {
  const knots: { id: string; rows: string[] }[] = [];
  for (const raw of ink.split("\n")) {
    const row = raw.replace(/\/\/.*$/, "").trim();
    const knot = KNOT.exec(row);
    if (knot) knots.push({ id: knot[1], rows: [] });
    else if (row && !/^->\s*(DONE|END)$/.test(row)) {
      const current = knots[knots.length - 1];
      if (!current) throw new Error(`Banter line outside any exchange: "${row}"`);
      current.rows.push(row);
    }
  }
  return knots.map(({ id, rows }) => readKnot(id, rows));
};
