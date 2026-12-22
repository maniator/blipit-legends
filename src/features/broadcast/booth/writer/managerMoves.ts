import type { PlayEvent } from "@feat/gameplay/context/index";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

/**
 * A manager's decision and what came after it. The booth says that one followed the other; it
 * never claims the decision caused it, because the simulator does not know that.
 */
export type ManagerStory =
  | "pinch_hitter_came_through"
  | "steal_then_scored"
  | "bunt_then_scored"
  | "walk_then_runs"
  | "walk_then_escaped"
  | "new_pitcher_got_out_of_it"
  | "new_pitcher_was_hit";

export interface ManagerMoves {
  /** Take in a play once its outcome is public. */
  watched(event: PlayEvent): void;
  /** The story the last play completed, until it is told. */
  story(): ManagerStory | null;
  storyTold(): void;
  forget(): void;
}

const HITS = new Set<PitchEvent["result"]>(["single", "double", "triple", "homerun"]);

export const createManagerMoves = (): ManagerMoves => {
  let pinchHitter: string | null = null;
  /** A pitcher brought in with runners on, until the inning or the trouble is over. */
  let reliever: string | null = null;
  let walkedOnPurpose = false;
  const moved = new Map<string, "steal_then_scored" | "bunt_then_scored">();
  let latest: { seq: number; story: ManagerStory | null } | null = null;

  const newHalf = () => {
    reliever = null;
    walkedOnPurpose = false;
    moved.clear();
  };

  const complete = (event: PitchEvent): ManagerStory | null => {
    const home = event.moves.filter((m) => m.to === "home" && m.playerId !== null);
    if (event.batterId === pinchHitter && HITS.has(event.result)) {
      return "pinch_hitter_came_through";
    }
    if (walkedOnPurpose && event.runs > 0) return "walk_then_runs";
    // After a home run "the runner who stole the base" would sound like the hitter.
    for (const { playerId } of event.result === "homerun" ? [] : home) {
      const story = playerId ? moved.get(playerId) : undefined;
      if (story) return story;
    }
    if (reliever !== null && event.pitcherId === reliever && event.runs > 0) {
      return "new_pitcher_was_hit";
    }
    if (!event.endsHalf || event.runs > 0) return null;
    if (walkedOnPurpose) return "walk_then_escaped";
    return reliever !== null && event.pitcherId === reliever ? "new_pitcher_got_out_of_it" : null;
  };

  const pitched = (event: PitchEvent) => {
    if (event.outcome === "intentional_walk") walkedOnPurpose = true;
    else if (event.runs > 0) {
      // Told or not, that chapter is over.
      walkedOnPurpose = false;
      reliever = null;
    }
    if (event.result !== null) pinchHitter = null;
    if (event.result !== "sacrifice_bunt") return;
    for (const { playerId, from, to } of event.moves) {
      const advanced = from !== "batter" && typeof to === "number" && to > from;
      if (playerId && advanced) moved.set(playerId, "bunt_then_scored");
    }
  };

  const forget = () => {
    newHalf();
    pinchHitter = null;
    latest = null;
  };

  return {
    forget,
    watched(event) {
      if (event.kind === "session") return forget();
      if (latest?.seq === event.seq) return;
      const story = event.kind === "pitch" && event.result !== null ? complete(event) : null;
      latest = { seq: event.seq, story };
      if (event.kind === "pitch" || event.kind === "steal") {
        // Home or out, that runner's trip is over. The next one is a new story.
        for (const { playerId, to } of event.moves)
          if (playerId && typeof to !== "number") moved.delete(playerId);
      }
      if (event.kind === "pinch_hitter") pinchHitter = event.inId;
      if (event.kind === "pitching_change") {
        reliever = event.after.baseLayout.some(Boolean) ? event.inId : null;
      }
      if (event.kind === "steal" && event.success) {
        for (const { playerId, from, to } of event.moves) {
          if (playerId && to !== from) moved.set(playerId, "steal_then_scored");
        }
      }
      if (event.kind === "pitch") pitched(event);
      if ((event.kind === "pitch" || event.kind === "steal") && event.endsHalf) newHalf();
    },
    story: () => latest?.story ?? null,
    storyTold() {
      if (latest) latest = { ...latest, story: null };
    },
  };
};
