import { getMotionInfo } from "@feat/broadcast/motion";
import type { MotionName } from "@feat/broadcast/motion/types";
import type { MouthAct } from "@feat/broadcast/renderer/types";
import { heightScaleOf } from "@feat/broadcast/timeline/cosmetic";
import { deliveryOf } from "@feat/broadcast/timeline/delivery";
import { faceFor, fortune } from "@feat/broadcast/timeline/moods";
import { chewOf, mouthFor } from "@feat/broadcast/timeline/mouths";
import { sampleActor, sampleBall, sampleRoot } from "@feat/broadcast/timeline/sampling";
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

/** People playing the same recording from the same moment look like copies of each other. */
it("never has two people move in step", () => {
  const twins = game.flatMap((script) =>
    script.actors.flatMap((a, i) =>
      script.actors.slice(i + 1).flatMap((b) =>
        a.segments
          .filter((s) => /^(stand|sit_|rail_|habit_|idle_)/.test(s.motion) && isShown(a, s.t0))
          .filter((s) =>
            b.segments.some(
              (o) =>
                o.motion === s.motion &&
                o.params?.style === s.params?.style &&
                isShown(b, o.t0) &&
                Math.abs(o.t0 - o.offset - (s.t0 - s.offset)) < 0.1 &&
                Math.min(o.t1, s.t1) - Math.max(o.t0, s.t0) > 2,
            ),
          )
          .map((s) => label(script, `${a.role} and ${b.role} ${s.motion}`, s.t0)),
      ),
    ),
  );
  expect(twins).toEqual([]);
});

/** Three of the eight still coincide by chance about once a game. */
it("never has the whole bench start over at once", () => {
  const together = game.flatMap((script) =>
    [0, 1].flatMap((team) => {
      const changes = script.actors
        .filter((track) => track.role.startsWith("bench_") && track.team === team)
        .flatMap(({ role, visible, segments }) =>
          segments
            .filter(({ motion }) => motion !== "celebrate")
            .map(({ t0 }) => ({ t: t0, role }))
            .filter(({ t }) => t > visible[0] && t < Math.min(visible[1], script.duration - 0.05)),
        );
      return changes
        .filter(({ t }) => {
          const now = changes.filter((other) => Math.abs(other.t - t) < 0.02);
          return new Set(now.map(({ role }) => role)).size >= 4;
        })
        .map(({ t }) => label(script, "bench", t));
    }),
  );
  expect(together).toEqual([]);
});

it("lets the dugout celebrate a run, talkers too, and never laugh at its own bad luck", () => {
  let cheering = 0;
  const wrong = game.flatMap((script) => {
    const { event, revealAt, actors } = script;
    if (event.kind !== "pitch") return [];
    return actors
      .filter(({ role, visible }) => role.startsWith("bench_") && visible[1] > revealAt + 3)
      .flatMap((track) => {
        const mine = track.team === event.battingTeam;
        const later = track.segments.filter((s) => s.t1 > revealAt + 2);
        const cheers = later.some(({ motion }) => motion === "celebrate");
        const visit = script.shots.some(({ t, kind }) => t > revealAt && kind === "dugout");
        if (cheers) cheering += 1;
        if (mine && event.runs > 0 && visit && !cheers)
          return [label(script, track.role, revealAt)];
        const laughs = later.some((s) => s.motion === "sit_laugh" && s.t1 > revealAt + 2);
        const hurt = fortune(event) * (mine ? 1 : -1) < 0;
        return hurt && laughs ? [label(script, `${track.role} laughs`, revealAt)] : [];
      });
  });
  expect(wrong).toEqual([]);
  expect(cheering).toBeGreaterThan(8);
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

it("leaves the bubbles to pitchers with breath to spare", () => {
  const chewer = Array.from({ length: 20 }, (_, i) => `p${i}`).find((id) => chewOf(id) === "gum");
  const blown = { fresh: 0, tired: 0 };
  for (const script of filmGame(3)) {
    const pitcher = script.actors.find(({ role }) => role === "P");
    if (!pitcher || !chewer) continue;
    const track = { ...pitcher, playerId: chewer };
    const how = weariness(script.event.before) > 0.2 ? "tired" : "fresh";
    for (let t = 0; t < script.duration; t += 0.5)
      if (mouthFor(script, track, t).act?.kind === "bubble") blown[how] += 1;
  }
  expect(blown.fresh).toBeGreaterThan(0);
  expect(blown.tired).toBe(0);
}, 60_000);

it("blows bubbles, spits shells and talks, with no bubble or shell while the ball is live", async () => {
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

it("has dugout neighbours turn to each other to talk", async () => {
  await takeTurn();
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
    if (!partner) return [label(script, `${track.role} talks to nobody`, s.t0)];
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
      const height = hand[1] * heightScaleOf(track.playerId);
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

/** How long the news takes depends on the result, so a face timed by it would give it away. */
it("has a tired pitcher look the same as he throws, whatever comes of the pitch", () => {
  const drops = game.flatMap((script) => {
    const worn = weariness(script.event.before);
    const track = script.actors.find(({ role }) => role === "P");
    const throws = track && deliveryOf(track);
    if (worn < 0.3 || !track || !throws) return [];
    const at = (t: number) =>
      faceFor(script, track, t, { ball: sampleBall(script, t), earlier: null });
    const { mood, intensity } = at(throws.release);
    return mood === "tired" ? [intensity / worn] : [0];
  });
  expect(drops.length).toBeGreaterThan(5);
  // Someone who has just run in or covered a base is out of breath as well, so not every time.
  drops.sort((a, b) => a - b);
  expect(drops[drops.length >> 1]).toBeLessThan(0.45);
});

it("shows a manager a tired pitcher when the camera is on him", async () => {
  const seen: boolean[] = [];
  for (const seed of [3, 9, 42]) {
    await takeTurn();
    for (const script of filmGame(seed)) {
      if (weariness(script.event.before) < 0.3) continue;
      const track = script.actors.find(({ role }) => role === "P");
      const shot = script.shots.find(({ subject, t }) => subject === "P" && t < script.revealAt);
      if (!track || !shot) continue;
      const end = script.shots.find(({ t }) => t > shot.t)?.t ?? script.duration;
      seen.push(
        track.segments.some(
          (s) => s.motion === "pitch_spent" && s.t0 < end - 0.7 && s.t1 > shot.t + 0.7,
        ),
      );
    }
  }
  expect(seen.length).toBeGreaterThan(40);
  // Not every time: he also has to read the signs and come set, often in the same picture. It is
  // a quarter of them on average, but between 15 and 26% in any three games.
  expect(seen.filter(Boolean).length).toBeGreaterThan(seen.length / 8);
}, 60_000);

it("keeps everyone in the dugout where they were from one play to the next", () => {
  const seated = (actors: readonly ActorTrack[]) => actors.filter((a) => /^bench_/.test(a.role));
  const moved: string[] = [];
  let kept = 0;
  game.slice(1).forEach((script, i) => {
    const before = seated(game[i].actors).filter((a) => a.visible[1] > game[i].duration);
    const now = seated(script.actors);
    for (const { role, team, playerId } of before) {
      if (!now.some((a) => a.team === team && isShown(a, 0))) continue;
      const elsewhere = script.actors.find((a) => playerId && a.playerId === playerId);
      const same = now.find((a) => a.role === role);
      if (elsewhere && !elsewhere.role.startsWith("bench_")) {
        // On deck, or in the game. Walking off instead is what used to happen.
        if (elsewhere.role.startsWith("exit_")) moved.push(label(script, role, 0));
      } else if (same?.playerId !== playerId) moved.push(label(script, role, 0));
      else kept += 1;
    }
  });
  expect(moved).toEqual([]);
  expect(kept).toBeGreaterThan(20);
});
