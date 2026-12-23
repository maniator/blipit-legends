import { groundHeight } from "@blipit/scene3d/field/ground";
import { distanceToWall } from "@blipit/scene3d/renderer/ballpark/layout";
import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { contactOf } from "@blipit/scene3d/timeline/contact";
import { sampleActor, toWorld } from "@blipit/scene3d/timeline/sampling";
import { isSlide } from "@feat/broadcast/timeline/baserunning";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/index";
import type { Quaternion } from "three";
import { PerspectiveCamera, Vector3 } from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playUntil } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { ending, filmGame } from "./games.testHelper";

/**
 * Whether the picture is put together like a baseball telecast. The numbers come from
 * docs/broadcast/directing.md.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const SCREENS = [
  ["upright", 0.46],
  ["wide", 1.78],
] as const;

/** Metres from the stands to the cameras in the wells and behind the backstop. */
const AT_THE_WALL = 2;

const lengths = ({ shots, duration }: PlayScript): number[] =>
  shots.map(({ t }, i) => Math.min(shots[i + 1]?.t ?? duration, duration) - t);
const median = (values: number[]): number => values.sort((a, b) => a - b)[values.length >> 1];

describe.each([11, 42])("the telecast of game %s", (seed) => {
  let game: PlayScript[];
  let pitches: PlayScript[];
  beforeAll(() => {
    game = filmGame(seed);
    pitches = game.filter(({ event }) => event.kind === "pitch");
  });

  it("holds its pictures: about half a dozen seconds, not a cut every three", () => {
    const all = game.flatMap(lengths);
    expect(median(all)).toBeGreaterThan(4.5);
    expect(all.length / game.length).toBeLessThan(4.3);
    expect(all.filter((seconds) => seconds < 1).length / all.length).toBeLessThan(0.02);
  });

  it("shows every pitch from center field, whatever comes next", () => {
    const elsewhere = pitches.filter((script) => {
      const release = script.cues.find((cue) => cue.kind === "booth" && cue.beat === "windup")?.t;
      if (release === undefined) return false;
      const onAir = script.shots.filter(({ t }) => t <= release).pop();
      return onAir?.kind !== "center_field";
    });
    expect(elsewhere.map(({ event }) => event.seq)).toEqual([]);
  });

  it("follows balls that stay up alike, whether they are caught, drop in or leave the park", () => {
    const seen = new Map<string, Set<string>>();
    const looks = new Set<string>();
    for (const script of pitches) {
      const { event, shots, ball, hit, revealAt } = script;
      if (event.kind !== "pitch" || !event.result || !hit?.fielder?.endsWith("F")) continue;
      const contact = contactOf(script);
      const flight = ball.find(({ kind, t0 }) => kind === "flight" && t0 >= contact - 0.01)!;
      const down = Math.min(flight.t1, revealAt) - contact;
      if (down < 3.75) continue;
      const cut = shots
        .filter(({ t }) => t > contact && t < contact + down - 0.05)
        .map(({ t, kind, subject }) => {
          const who = subject === hit.fielder ? "fielder" : subject;
          return `${(t - contact).toFixed(1)} ${kind} ${who}`;
        });
      const key = cut.join(", ");
      // On the way there, a look at a runner who waits on the bag. Only bases and outs decide that.
      if (cut.some((shot) => shot.includes(" runner "))) {
        const [, second, third] = event.before.baseLayout;
        expect(event.before.outs < 2 && Boolean(second || third), `#${event.seq}`).toBe(true);
        looks.add(key.replace(/runner_\d/, "runner"));
        continue;
      }
      seen.set(key, (seen.get(key) ?? new Set()).add(event.result));
    }
    expect([...seen.keys()]).toHaveLength(1);
    expect([...seen.values()][0].size).toBeGreaterThan(1);
    expect(looks.size).toBeLessThan(2);
  });

  it.each(SCREENS)("has bag and umpire in a base seen from across the field (%s)", (_, aspect) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const outside: string[] = [];
    for (const script of pitches) {
      script.shots.forEach(({ t, kind, size, subject }, i) => {
        if (kind !== "infield_high" || size !== "full") return;
        const until = script.shots[i + 1]?.t ?? script.duration;
        const call = script.cues.findLast((c) => c.kind === "umpire" && c.t >= t && c.t < until);
        if (!call) return;
        const rig = new CameraRig(camera);
        for (let time = t; time < call.t + 0.3; time += 1 / 30)
          rig.update({ script, time, replaying: false }, "auto", 1 / 30);
        camera.updateMatrixWorld();
        const across = script.actors
          .filter(({ role }) => role === subject || role.startsWith("ump_"))
          .map((actor) => {
            const { root, scale } = sampleActor(actor, call.t + 0.3);
            const chest = new Vector3(...toWorld(root, scale, [0, 1.3, 0])).project(camera);
            return { who: actor.role, x: Math.abs(chest.x) };
          });
        const cover = across.find(({ who }) => who === subject)!.x;
        const umpire = Math.min(
          ...across.flatMap(({ who, x }) => (who.startsWith("ump_") ? [x] : [])),
        );
        if (Math.max(cover, umpire) > 0.85)
          outside.push(`#${script.event.seq}: ${cover} ${umpire}`);
      });
    }
    expect(outside).toEqual([]);
  });

  it("does not know that a ball will be hit before it is", () => {
    const camera = new PerspectiveCamera(30, 1.78, 0.3, 900);
    const early: string[] = [];
    let fouls = 0;
    for (const script of pitches) {
      const contact = contactOf(script);
      if (contact === Infinity) continue;
      fouls++;
      const rig = new CameraRig(camera);
      rig.steady = true;
      const lens = [0.6, 0].map((before) => {
        rig.update({ script, time: contact - before, replaying: false }, "center_field", 0.3);
        return camera.fov;
      });
      if (Math.abs(lens[1] / lens[0] - 1) > 0.002) early.push(`${script.event.seq}: ${lens}`);
      const auto = new CameraRig(camera);
      auto.steady = true;
      const turns = [0.6, 0].map((before) => {
        auto.update({ script, time: contact - before, replaying: false }, "auto", 0.3);
        return camera.quaternion.clone();
      });
      if (turns[0].angleTo(turns[1]) > 0.0005) early.push(`${script.event.seq} turned`);
    }
    expect(fouls).toBeGreaterThan(20);
    expect(early).toEqual([]);
  });

  it("holds a camera the viewer picked through the pitch and from play to play", () => {
    const camera = new PerspectiveCamera(30, 1.78, 0.3, 900);
    const restless: string[] = [];
    for (const mode of ["center_field", "wide"] as const) {
      const rig = new CameraRig(camera);
      let last: { fov: number; turn: Quaternion } | null = null;
      for (const script of game.slice(0, 60)) {
        for (let time = 0; time < 2; time += 1 / 30) {
          rig.update({ script, time, replaying: false }, mode, 1 / 30);
          const now = { fov: camera.fov, turn: camera.quaternion.clone() };
          const moved = last && now.turn.angleTo(last.turn) / ((now.fov * Math.PI) / 180);
          // After the last play the lens may still be on its way back from a ball.
          if (time > 0 || mode === "wide")
            if (moved && moved > 0.004) restless.push(`${mode} ${script.event.seq} ${moved}`);
          last = now;
        }
      }
    }
    expect(restless.slice(0, 5)).toEqual([]);
  });

  it("never shows the crowd twice in a row", () => {
    const twice = game.filter(({ shots }) =>
      shots.some(({ kind }, i) => kind === "crowd" && shots[i + 1]?.kind === "crowd"),
    );
    expect(twice.map(({ event }) => event.seq)).toEqual([]);
  });

  it.each(SCREENS)("films from outside the field, by hand (%s)", async (_, aspect) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const onTheGrass: string[] = [];
    const frozen: string[] = [];
    for (const script of game.slice(0, 120)) {
      await takeTurn();
      const seconds = lengths(script);
      script.shots.forEach((shot, i) => {
        if (seconds[i] < 1.5 || ["scoreboard", "skyline"].includes(shot.kind)) return;
        const rig = new CameraRig(camera);
        const views = [0.3, 0.6, 0.9, 1.2].map((after) => {
          rig.update({ script, time: shot.t + after, replaying: false }, "auto", 0.3);
          return [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z].join();
        });
        const { x, y, z } = camera.position;
        const name = `${shot.kind} ${script.event.seq}`;
        // In the air above the seats counts too: that is a deck, or a crane.
        if (distanceToWall(x, z) > AT_THE_WALL && y < 7) onTheGrass.push(name);
        if (new Set(views).size < views.length) frozen.push(name);
      });
    }
    expect(onTheGrass).toEqual([]);
    expect(frozen).toEqual([]);
  });

  it.each(SCREENS)("cuts nobody's head off in a close-up (%s)", async (_, aspect) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const cut: string[] = [];
    let looks = 0;
    for (const script of game.slice(0, 120)) {
      await takeTurn();
      const seconds = lengths(script);
      script.shots.forEach((shot, i) => {
        const subject = script.actors.find(({ role }) => role === shot.subject);
        if (!subject || !shot.kind.match(/_close|profile/) || seconds[i] < 2) return;
        const rig = new CameraRig(camera);
        for (const after of [0.5, seconds[i] - 0.3]) {
          const time = shot.t + after;
          rig.update({ script, time, replaying: false }, "auto", 0.3);
          camera.updateMatrixWorld();
          const { root, scale, pose } = sampleActor(subject, time);
          const [x, y, z] = toWorld(root, scale, pose.pelvis);
          // Bent over, the head is lower than this.
          if (y - groundHeight(x, z) < 0.88) continue;
          looks++;
          if (new Vector3(x, y + 0.86 * scale, z).project(camera).y > 1)
            cut.push(`${shot.kind} ${shot.subject} ${script.event.seq} at ${time.toFixed(1)}`);
        }
      });
    }
    expect(looks).toBeGreaterThan(80);
    expect(cut).toEqual([]);
  });
});

describe("plays at a base, over several games", () => {
  // Some games have no slide on a batted ball at all.
  let pitches: PlayScript[];
  beforeAll(() => {
    pitches = [3, 11, 42].flatMap((seed) => filmGame(seed));
  });

  it.each(SCREENS)("shows the last slide of a play on a batted ball (%s)", (screen, aspect) => {
    // Upright screens are too narrow for the takeoff as well as the bag.
    const skipped = screen === "upright" ? 0.2 : 0;
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const missed: string[] = [];
    let slides = 0;
    for (const script of pitches) {
      const last = script.actors
        .filter(({ role }) => role === "batter" || role.startsWith("runner_"))
        .flatMap((actor) =>
          actor.segments.filter((s) => isSlide(s.motion)).map(({ t0 }) => ({ actor, t0 })),
        )
        .sort((a, b) => b.t0 - a.t0)[0];
      const { event } = script;
      // On a double play the picture is on the ball, which goes to the same bag.
      if (!last || event.kind !== "pitch" || event.result === "double_play") continue;
      slides++;
      const rig = new CameraRig(camera);
      for (let time = last.t0 - 1; time < last.t0 + 1; time += 1 / 30) {
        rig.update({ script, time, replaying: false }, "auto", 1 / 30);
        if (time < last.t0 + skipped) continue;
        camera.updateMatrixWorld();
        const { root, scale, pose } = sampleActor(last.actor, time);
        const { x, y } = new Vector3(...toWorld(root, scale, pose.pelvis)).project(camera);
        if (Math.max(Math.abs(x), Math.abs(y)) < 0.9) continue;
        missed.push(`#${event.seq} ${last.actor.role} at ${time.toFixed(1)}`);
        break;
      }
    }
    expect(slides).toBeGreaterThan(0);
    expect(missed).toEqual([]);
  });

  it.each(SCREENS)("never turns round to a base in a single frame (%s)", (_, aspect) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const jumps: string[] = [];
    let cuts = 0;
    for (const script of pitches) {
      const contact = contactOf(script);
      for (const { t, kind, size } of script.shots) {
        if (t < contact || size !== "full" || !kind.startsWith("infield_")) continue;
        cuts++;
        const rig = new CameraRig(camera);
        for (let time = t - 1; time < t; time += 1 / 30)
          rig.update({ script, time, replaying: false }, "auto", 1 / 30);
        const [from, was] = [camera.position.clone(), camera.quaternion.clone()];
        rig.update({ script, time: t + 0.001, replaying: false }, "auto", 1 / 30);
        const turned = camera.quaternion.angleTo(was);
        if (camera.position.distanceTo(from) < 5 && turned > 0.1)
          jumps.push(`#${script.event.seq} at ${t.toFixed(1)}: ${turned.toFixed(2)}`);
      }
    }
    expect(cuts).toBeGreaterThan(0);
    expect(jumps).toEqual([]);
  });
});

it("goes to the big screen on some home runs, only the home side's and while it celebrates", () => {
  const ours = (event: PlayEvent) => ending("homerun")(event) && event.battingTeam === 1;
  const homers = playUntil(3, { wanted: ours, count: 12 })
    .flat()
    .filter(ending("homerun"))
    .flatMap((event) =>
      (["realistic", "fast"] as const).map((pacing) =>
        buildPlayScript(event, { stage: null, pacing }),
      ),
    );
  const onScreen = homers.filter(({ shots, revealAt }) =>
    shots.some(({ kind, t }) => kind === "scoreboard" && t > revealAt),
  );
  expect(onScreen.length).toBeGreaterThan(0);
  expect(onScreen.length).toBeLessThan(homers.length);
  for (const { event, shots, revealAt, duration } of onScreen) {
    expect(event.battingTeam).toBe(1);
    const i = shots.findIndex(({ kind, t }) => kind === "scoreboard" && t > revealAt);
    // The message is up for ten seconds, and the hitter is what we come back to.
    expect(shots[i + 1].t - revealAt).toBeLessThan(10);
    expect(shots[i + 1].subject).toBe("batter");
    expect(duration - shots[i + 1].t).toBeGreaterThan(1);
  }
});
