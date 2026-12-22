import { getMotionInfo } from "@feat/broadcast/motion";
import type { MotionName } from "@feat/broadcast/motion/types";
import type { MouthAct } from "@feat/broadcast/renderer/types";
import { chewOf, mouthFor } from "@feat/broadcast/timeline/mouths";
import { sampleActor, sampleRoot } from "@feat/broadcast/timeline/sampling";
import type { ActorTrack, PlayScript } from "@feat/broadcast/timeline/types";
import { weariness } from "@feat/broadcast/timeline/weariness";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { distance, filmGame, isShown, jointsOf, label, segmentAt } from "./games.testHelper";

/** Asked for: chewing gum, spitting, talking, and whatever else ballplayers do between pitches. */

let game: PlayScript[] = [];
beforeAll(() => {
  game = filmGame(7);
}, 60_000);

const starts = (motion: RegExp) =>
  game.flatMap((script) =>
    script.actors.flatMap((track) =>
      track.segments.filter((s) => motion.test(s.motion)).map((s) => ({ script, track, s })),
    ),
  );

const flying = ({ ball }: PlayScript, t: number): boolean =>
  ball.some((b) => (b.kind === "flight" || b.kind === "roll") && t > b.t0 && t < b.t1);

it("shows every habit during a game, and no player does only one thing", () => {
  const done = new Map<string, Set<MotionName>>();
  for (const { track, s } of starts(/^(habit|idle|field|pitch)_/)) {
    const id = track.playerId ?? track.role;
    done.set(id, (done.get(id) ?? new Set()).add(s.motion));
  }
  const all = new Set([...done.values()].flatMap((names) => [...names]));
  for (const name of ["habit_spit", "habit_face", "habit_cap", "habit_think"] as const)
    expect(all).toContain(name);
  const variety = [...done.values()].map((names) => names.size).sort((a, b) => a - b);
  expect(variety[variety.length >> 1]).toBeGreaterThanOrEqual(5);
});

it("never has two people start the same habit together", () => {
  const together = game.flatMap((script) => {
    const begun = script.actors.flatMap((track) =>
      track.segments
        .filter(({ motion, t0 }) => /^(habit|sit_habit)/.test(motion) && isShown(track, t0))
        .map(({ motion, t0, params }) => ({ motion, t0, style: params?.style, role: track.role })),
    );
    return begun.filter((a, i) =>
      begun.some(
        (b, j) =>
          j > i && a.motion === b.motion && a.style === b.style && Math.abs(a.t0 - b.t0) < 0.1,
      ),
    );
  });
  expect(together).toEqual([]);
});

interface Seen {
  script: PlayScript;
  track: ActorTrack;
  t: number;
  act: MouthAct;
}
const mouths = async (): Promise<Seen[]> => {
  const seen: Seen[] = [];
  for (const [i, script] of game.entries()) {
    if (i % 3) continue;
    await takeTurn();
    for (const track of script.actors)
      for (let t = 0; t < script.duration; t += 0.5) {
        const { act } = mouthFor(script, track, t);
        if (act && isShown(track, t)) seen.push({ script, track, t, act });
      }
  }
  return seen;
};

it("blows bubbles, spits shells and talks, but never with the ball on its way", async () => {
  const seen = await mouths();
  const kinds = new Set(seen.map(({ act }) => act.kind));
  expect([...kinds].sort()).toEqual(["bubble", "laugh", "shell", "spit", "talk"]);
  const wrong = seen
    .filter(({ act }) => act.kind === "bubble" || act.kind === "shell")
    .filter(
      ({ script, track, t }) =>
        flying(script, t) ||
        track.equipment.head === "mask" ||
        sampleRoot(track, t).speed > 2.5 ||
        track.team === null,
    )
    .map(({ script, track, t }) => label(script, track.role, t));
  expect(wrong).toEqual([]);
}, 60_000);

it("lets everyone keep to gum, seeds or nothing", () => {
  const ids = new Set(game.flatMap(({ actors }) => actors.flatMap((a) => a.playerId ?? [])));
  const chews = [...ids].map(chewOf);
  for (const kind of ["gum", "seeds", null] as const)
    expect(chews.filter((c) => c === kind).length).toBeGreaterThan(ids.size * 0.1);
  expect([...ids].map(chewOf)).toEqual(chews);
});

it("has dugout neighbours turn to each other to talk", () => {
  const talks = starts(/^(sit|rail)_talk_/);
  expect(talks.length).toBeGreaterThan(10);
  const wrong = talks.flatMap(({ script, track, s }) => {
    const t = (s.t0 + s.t1) / 2;
    const partner = script.actors.find(
      (other) =>
        other !== track &&
        /_listen_/.test(segmentAt(other, t).motion) &&
        distance(sampleRoot(other, t).at, sampleRoot(track, t).at) < 1.2,
    );
    if (!partner) return [];
    // The head leans or turns toward the listener on average over what is said.
    const mine = sampleRoot(track, t);
    const other = sampleRoot(partner, t).at;
    const onLeft =
      (other[0] - mine.at[0]) * Math.cos(mine.yaw) - (other[1] - mine.at[1]) * Math.sin(mine.yaw) >
      0;
    let turned = 0;
    for (let at = s.t0 + 1; at < s.t1 - 1; at += 0.5) {
      const { headRot } = sampleActor(track, at).pose;
      turned += headRot[0];
    }
    return turned > 0 === onLeft ? [] : [label(script, `${track.role} ${s.motion}`, s.t0)];
  });
  expect(wrong).toEqual([]);
});

it("keeps the hands of whoever leans there on the rail", () => {
  const leaning = starts(/^rail_/)
    .filter(({ s }) => s.t1 - s.t0 > 2)
    .filter((_, i) => i % 7 === 0);
  expect(leaning.length).toBeGreaterThan(5);
  for (const { track, s } of leaning) {
    const t = (s.t0 + Math.min(s.t1, s.t0 + 8)) / 2;
    const { hand_l, hand_r } = jointsOf(sampleActor(track, t).pose);
    for (const hand of [hand_l, hand_r]) {
      const height = hand[1] * track.physique.height;
      expect(height).toBeGreaterThan(1.08);
      expect(height).toBeLessThan(1.26);
    }
  }
});

it("shows a tired pitcher only when the game says he is tired", () => {
  const spent = starts(/^pitch_spent$/);
  for (const { script, track } of spent) {
    expect(track.role).toBe("P");
    expect(weariness(script.event.before)).toBeGreaterThan(0);
  }
  const tired = game.filter(({ event }) => weariness(event.before) > 0.3);
  const caught = tired.filter((script) => spent.some((one) => one.script === script));
  expect(caught.length).toBeGreaterThan(tired.length * 0.1);
  expect(getMotionInfo("pitch_spent").duration).toBeLessThan(6);
});
