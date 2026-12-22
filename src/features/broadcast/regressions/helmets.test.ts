import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { battingSide, helmetOf } from "@feat/broadcast/timeline/cast";
import type { State } from "@feat/gameplay/context/index";
import { describe, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame } from "./games.testHelper";

/** Naftali, 2026-12-22: "need to fix left helmet, no? The ear guard on the wrong side". */

const SEEN = ["batter", "on_deck", "runner", "exit", "relief"] as const;
type Seen = (typeof SEEN)[number];
const roleOf = ({ role }: ActorTrack) => SEEN.find((name) => role.startsWith(name));
const flapFor = (side: "L" | "R") => (side === "L" ? "r" : "l");

/** The ear that a hitter in the box turns to the pitcher. */
const earToPitcher = (track: ActorTrack): "l" | "r" | null => {
  const stance = track.segments.find(({ motion, t1 }) => motion === "bat_stance" && t1 > 0.5);
  if (!stance) return null;
  const { at, yaw } = sampleRoot(track, (stance.t0 + stance.t1) / 2);
  const left = Math.cos(yaw) * -at[0] - Math.sin(yaw) * (-18.4 - at[1]);
  return left > 0 ? "l" : "r";
};

describe("the ear guard of a batting helmet", () => {
  it("covers the ear toward the pitcher, for everybody who wears one", async () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const seed of [2, 3, 42]) {
      const lastAtBat = new Map<string, "l" | "r">();
      for (const script of filmGame(seed)) {
        await takeTurn();
        const { event } = script;
        for (const track of script.actors) {
          const { equipment, playerId } = track;
          const role = roleOf(track);
          if (equipment.head !== "helmet" || !role) continue;
          const say = (wanted: "l" | "r" | null | undefined) => {
            if (!wanted) return;
            seen.add(`${role} ${wanted}`);
            if (equipment.earFlap !== wanted)
              wrong.push(`${seed} #${event.seq} ${track.role} ${playerId}: ${equipment.earFlap}`);
          };
          if (role === "batter") {
            say(earToPitcher(track));
            if (playerId && equipment.earFlap) lastAtBat.set(playerId, equipment.earFlap);
          } else if (role === "on_deck" && playerId)
            say(flapFor(battingSide(event.before, playerId)));
          else if (role === "relief" && playerId) say(flapFor(battingSide(event.after, playerId)));
          // Runners and those who walk off keep what they batted in.
          else if (playerId) say(lastAtBat.get(playerId));
        }
      }
    }
    expect(wrong).toEqual([]);
    const all = SEEN.flatMap((role) => [`${role} l`, `${role} r`]);
    expect([...seen].sort()).toEqual(all.sort());
  }, 300_000);

  it("changes sides with a switch hitter", () => {
    const against = (arm: "L" | "R"): State =>
      ({
        atBat: 0,
        activePitcherIdx: [0, 0],
        rosterPitchers: [[], ["arm"]],
        handednessByTeam: [{ both: "S", left: "L", right: "R" }, { arm }],
      }) as unknown as State;
    const flap = (id: string, arm: "L" | "R") => helmetOf(against(arm), id).earFlap;
    expect([flap("both", "R"), flap("both", "L")]).toEqual(["r", "l"]);
    expect([flap("left", "R"), flap("left", "L")]).toEqual(["r", "r"]);
    expect([flap("right", "R"), flap("right", "L")]).toEqual(["l", "l"]);
  });
});
