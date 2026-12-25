import { distance, dugoutDoor, dugoutSpot, FIRST } from "@blipit/scene3d/field/geometry";
import { getMotionInfo, REST_SKELETON, solvePose } from "@blipit/scene3d/motion";
import { jointPositions } from "@blipit/scene3d/motion/solver";
import { handPoint, sampleActor, sampleBall, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack, Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { makeMatchupState, playGame, playUntil } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { isSlide } from "../baserunning";
import { buildPlayScript } from "../buildScript";
import { isBelow } from "../dugoutWay";
import type { PlayScript } from "../playScript";
import type { Stage } from "../stage";
import { stageAfter } from "../stage";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 400_000 });

type Shown = Exclude<Pacing, "instant">;
type Wanted = (event: PlayEvent) => boolean;

const homer: Wanted = (e) => e.kind === "pitch" && e.result === "homerun" && !e.endsGame;
const slam: Wanted = (e) => homer(e) && e.kind === "pitch" && e.runs === 4;
const over: Wanted = (e) => (e.kind === "pitch" || e.kind === "steal") && e.endsGame;
/** The team at bat won it. */
const walkOff: Wanted = (e) =>
  over(e) && "battingTeam" in e && e.after.score[e.battingTeam] > e.after.score[1 - e.battingTeam];

/** The scripts of a game that answer to `wanted`, each following on from the play before it. */
const film = async (
  seed: number,
  wanted: Wanted,
  { late = false, pacing = "realistic" as Shown } = {},
): Promise<PlayScript[]> => {
  // A tie in the bottom of the ninth, so somebody walks it off.
  const tie = {
    ...makeMatchupState(),
    inning: 9,
    atBat: 1 as const,
    score: [3, 3] as [number, number],
    inningRuns: [[3], [3]] as [number[], number[]],
  };
  let stage: Stage | null = null;
  const kept: PlayScript[] = [];
  for (const event of playGame(seed, late ? tie : undefined).events) {
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    if (wanted(event)) kept.push(script);
  }
  await takeTurn();
  return kept;
};

const only = (scripts: PlayScript[], wanted: Wanted): PlayScript[] =>
  scripts.filter(({ event }) => wanted(event));
const team = (script: PlayScript, side: 0 | 1): ActorTrack[] =>
  script.actors.filter((track) => track.team === side && !/^(coach|bench)_/.test(track.role));
const mates = (script: PlayScript): ActorTrack[] =>
  script.actors.filter(({ role }) => role.startsWith("mate_"));
const shownAt = ({ visible }: ActorTrack, t: number): boolean => visible[0] <= t && t < visible[1];
const at = (track: ActorTrack, t: number) => sampleRoot(track, t).at;
const CELEBRATING = new Set(["celebrate", "clap", "hop", "handshake", "high_five", "walk_greet"]);
const label = ({ event }: PlayScript): string => `#${event.seq}`;

/** Moments when one person's planned hand touches a teammate's. */
const meetings = (script: PlayScript) =>
  script.actors.flatMap((track) =>
    track.reaches
      .filter(({ t }) => t > script.revealAt && shownAt(track, t))
      .filter(({ t }) =>
        script.actors.some(
          (other) =>
            other !== track &&
            other.segments.some(
              (s) => s.t0 <= t && t < s.t1 && /high_five|handshake|walk_greet/.test(s.motion),
            ),
        ),
      )
      .map((reach) => ({ track, reach })),
  );

describe("celebrations", () => {
  const all: PlayScript[] = [];
  let homers: PlayScript[] = [];
  let slams: PlayScript[] = [];
  let wins: PlayScript[] = [];
  let walkOffs: PlayScript[] = [];

  beforeAll(async () => {
    const wanted: Wanted = (e) => homer(e) || over(e);
    for (const seed of [9, 10, 11, 5, 777]) all.push(...(await film(seed, wanted)));
    // Grand slams are rare: as many more games as it takes to see one.
    if (!all.some(({ event }) => slam(event))) {
      const more = playUntil(300, { wanted: slam, count: 1 }).length - 1;
      all.push(...(await film(300 + more, slam)));
    }
    for (let seed = 3; seed < 40 && only(all, walkOff).length < 4; seed++)
      all.push(...(await film(seed, over, { late: true })));
    homers = only(all, homer);
    slams = only(all, slam);
    const ends = only(all, over);
    walkOffs = only(ends, walkOff);
    wins = ends.filter(({ event }) => !walkOff(event));
  });

  it("covers every kind of big moment", () => {
    expect(homers.length).toBeGreaterThan(4);
    expect(slams.length).toBeGreaterThan(0);
    expect(wins.length).toBeGreaterThan(2);
    expect(walkOffs.length).toBeGreaterThan(3);
  });

  it("gives nothing away before the outcome is public", () => {
    const early = all.flatMap((script) =>
      script.actors.flatMap((track) =>
        track.segments
          .filter((s) => CELEBRATING.has(s.motion) && s.t0 < script.revealAt)
          .map((s) => `${label(script)} ${track.role} ${s.motion}`),
      ),
    );
    expect(early).toEqual([]);
    for (const script of all)
      for (const mate of mates(script)) {
        // Still in the dugout when the news comes, and never on the grass before it.
        const { at: seat } = sampleRoot(mate, script.revealAt);
        // Or in the clubhouse, where nobody sees them.
        if (isBelow(seat, mate.team!)) continue;
        expect(distance(seat, dugoutSpot(mate.team!)), label(script)).toBeLessThan(7);
      }
    const dropped = all.flatMap(({ actors, revealAt }) =>
      actors.filter((a) => a.role === "on_deck" && a.equipment.batUntil! < revealAt),
    );
    expect(dropped).toEqual([]);
    const gathered = all.flatMap(({ shots, revealAt }) =>
      shots.filter(({ kind, t }) => /gathering|greeting/.test(kind) && t < revealAt),
    );
    expect(gathered).toEqual([]);
  });

  it("brings the team out: a few for a home run, everyone for a walk-off", () => {
    for (const script of homers) expect(mates(script).length, label(script)).toBeGreaterThan(3);
    for (const script of walkOffs) expect(mates(script).length, label(script)).toBeGreaterThan(8);
    // Those on the bench: the relievers are in the bullpen.
    for (const script of wins) expect(mates(script).length, label(script)).toBeGreaterThan(3);
  });

  it("jumps for a slam, and not for a solo home run", () => {
    const hops = (script: PlayScript) =>
      script.actors.filter((a) => a.segments.some((s) => s.motion === "hop")).length;
    for (const script of slams) expect(hops(script)).toBeGreaterThan(3);
    for (const script of homers.filter((s) => !slams.includes(s))) expect(hops(script)).toBe(0);
  });

  it("really touches hands", () => {
    let slaps = 0;
    const misses: string[] = [];
    for (const script of [...homers, ...wins])
      for (const { track, reach } of meetings(script)) {
        slaps += 1;
        if (!reach.target) continue;
        const palm = handPoint(track, reach.t, reach.hand);
        const gap = Math.hypot(...palm.map((v, i) => v - reach.target![i]));
        if (gap > 0.12) misses.push(`${label(script)} ${track.role} ${gap.toFixed(2)} m`);
      }
    expect(slaps).toBeGreaterThan(150);
    expect(misses.slice(0, 10)).toEqual([]);
  });

  it("piles everyone round the hero", () => {
    for (const script of walkOffs) {
      const { event } = script;
      const side = (event as { battingTeam: 0 | 1 }).battingTeam;
      const t = script.duration - 4;
      const jumping = team(script, side).filter((track) =>
        track.segments.some((s) => s.motion === "hop" && s.t0 <= t && t < s.t1),
      );
      expect(jumping.length, label(script)).toBeGreaterThan(9);
      const spots = jumping.map((track) => at(track, t));
      const centre = [0, 1].map((k) => spots.reduce((sum, p) => sum + p[k], 0) / spots.length);
      for (const spot of spots)
        expect(distance(spot, centre as [number, number]), label(script)).toBeLessThan(3.2);
    }
  });

  it("treads on the plate in stride: no dead stop, no turning on the spot", () => {
    for (const script of all) {
      const { event, actors, duration } = script;
      if (event.kind !== "pitch" || event.result !== "homerun") continue;
      for (const { from } of event.moves) {
        const role = from === "batter" ? "batter" : `runner_${from + 1}`;
        const track = actors.find((a) => a.role === role)!;
        let t = script.revealAt;
        while (t < duration && distance(at(track, t), [0, 0]) > 0.5) t += 0.02;
        const name = `${label(script)} ${role}`;
        expect(t, name).toBeLessThan(duration);
        for (let near = t - 1; near < t + 0.25; near += 0.05)
          expect(sampleRoot(track, near).speed, `${name} ${(near - t).toFixed(2)}`).toBeGreaterThan(
            1,
          );
      }
    }
  });

  it("keeps the high fives after a home run in the dugout: nobody comes out on the field", () => {
    // The owner: "why did the player go back on the field after grandslam?"
    for (const script of homers) {
      // Behind the rail, which runs at 45 degrees to both axes.
      const inside = (track: ActorTrack, t: number) =>
        Math.abs(at(track, t)[0]) + at(track, t)[1] > 23.4;
      for (const mate of mates(script))
        for (let t = mate.visible[0]; t < script.duration; t += 0.25)
          expect(inside(mate, t), `${label(script)} ${mate.role} ${t.toFixed(1)}`).toBe(true);
      const hitter = script.actors.find(({ role }) => role === "batter")!;
      let t = script.revealAt;
      while (t < script.duration && !inside(hitter, t)) t += 0.1;
      expect(t, label(script)).toBeLessThan(script.duration);
      for (; t < Math.min(script.duration, hitter.visible[1]); t += 0.1)
        expect(inside(hitter, t), `${label(script)} ${t.toFixed(1)}`).toBe(true);
    }
  });

  it("lets nobody turn round at home on a grand slam: the others wait where he is going", () => {
    // The owner: "The weird turn around at the grand slam is still awkward".
    for (const script of slams) {
      const hitter = script.actors.find(({ role }) => role === "batter")!;
      let t = script.revealAt;
      while (t < script.duration && distance(at(hitter, t), [0, 0]) > 0.5) t += 0.02;
      const comes = sampleRoot(hitter, t - 1).yaw;
      for (let after = t - 1; after < t + 1.6; after += 0.05) {
        const { yaw } = sampleRoot(hitter, after);
        const turned = Math.abs(Math.atan2(Math.sin(yaw - comes), Math.cos(yaw - comes)));
        expect(turned, `${label(script)} ${(after - t).toFixed(2)}`).toBeLessThan(0.7);
      }
    }
  });

  it("raises an arm the way people do, with the hand in line with it", () => {
    const bent: string[] = [];
    for (const script of all)
      for (const track of script.actors)
        for (const { t, hand, ease } of track.reaches.filter((r) => r.like))
          for (let s = t - ease; s <= t + ease; s += ease / 3) {
            const side = (hand === "glove") === (track.throws === "R") ? "l" : "r";
            const { pose } = sampleActor(track, s);
            const joints = jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
            const [elbow, wrist] = [joints[`lowerarm_${side}`], joints[`hand_${side}`]];
            const fore = wrist.map((v, i) => v - elbow[i]);
            const out = side === "l" ? pose.handDirL : pose.handDirR;
            const cos = fore.reduce((sum, v, i) => sum + v * out[i], 0) / Math.hypot(...fore);
            const degrees = (Math.acos(Math.min(1, cos / Math.hypot(...out))) * 180) / Math.PI;
            if (degrees > 80)
              bent.push(`${label(script)} ${track.role} ${s.toFixed(1)} ${degrees.toFixed(0)}`);
          }
    expect(bent).toEqual([]);
  });

  it("starts the party the moment the winning run scores", () => {
    let walked = 0;
    for (const { event, actors, revealAt } of walkOffs) {
      if (event.kind !== "pitch" || event.outs || !/^(single|double|triple)$/.test(event.result!))
        continue;
      const homeAt = event.moves
        .filter(({ from, to }) => to === "home" && from !== "batter")
        .map(({ from }) => {
          const track = actors.find((a) => a.role === `runner_${(from as number) + 1}`)!;
          // Whoever slides in touches the plate long before the hips are near it.
          const slide = track.segments.find(({ motion, t0 }) => isSlide(motion) && t0 < revealAt);
          if (slide) return slide.t0 - slide.offset + getMotionInfo(slide.motion).markers.touch!;
          let t = 0;
          while (t < 60 && distance(at(track, t), [0, 0]) > 0.6) t += 0.02;
          return t;
        });
      walked += 1;
      expect(Math.min(...homeAt.map((t) => Math.abs(t - revealAt)))).toBeLessThan(0.4);
    }
    expect(walked).toBeGreaterThan(0);
  });

  it("never leaves the ball hanging in the sky", () => {
    for (const script of homers) {
      const height = sampleBall(script, script.revealAt + 3)![1];
      expect(height, label(script)).toBeLessThan(0.1);
    }
  });

  it("keeps the camera on the jumping after a slam", () => {
    for (const { shots, actors, revealAt } of slams) {
      const hops = actors
        .find((a) => a.role === "batter")!
        .segments.filter((s) => s.motion === "hop" && s.t0 > revealAt);
      const seen = hops.reduce((sum, hop) => {
        const shot = shots.filter(({ t }) => t <= hop.t0).pop()!;
        const until = shots.find(({ t }) => t > hop.t0)?.t ?? Infinity;
        return shot.kind === "gathering" ? sum + Math.min(until, hop.t1) - hop.t0 : sum;
      }, 0);
      // How long he jumps varies a little with his height, which sets his stride on the way in.
      expect(seen).toBeGreaterThan(2.2);
    }
  });

  it("keeps the losers out of the picture when the hero comes home", () => {
    for (const script of walkOffs) {
      const { event, actors } = script;
      if (event.kind !== "pitch" || event.result !== "homerun") continue;
      const hero = actors.find((a) => a.role === "batter")!;
      let home = script.revealAt;
      while (distance(at(hero, home), [0, 0]) > 0.6) home += 0.05;
      const side = event.battingTeam === 1 ? 1 : -1;
      for (let t = home - 2.4; t < home + 3.4; t += 0.2)
        for (const track of team(script, (1 - event.battingTeam) as 0 | 1)) {
          if (!shownAt(track, t)) continue;
          const [x, z] = at(track, t);
          // Between the plate and the camera on the grass, which looks past the hero.
          const along = z / -9;
          const off = Math.abs(x + side * 11 * along);
          const blocks = along > 0.15 && along < 1 && off < 1 + along;
          expect(blocks, `${label(script)} ${track.role} ${(t - home).toFixed(1)}`).toBe(false);
        }
    }
  });

  it("gives everyone on a home run trot room to pass the infielders", () => {
    const close: string[] = [];
    for (const script of only(all, homer)) {
      if (script.event.kind !== "pitch") continue;
      const infield = script.actors.filter(({ role }) => /^(1B|2B|SS|3B)$/.test(role));
      const trotting = script.actors.filter(({ role }) => /^(batter|runner_)/.test(role));
      for (const runner of trotting)
        for (let t = script.revealAt - 4; t < script.duration; t += 0.1) {
          // Past the last bag they are home, among the others.
          if (!shownAt(runner, t) || distance(at(runner, t), [0, 0]) < 6) continue;
          for (const fielder of infield) {
            const metres = distance(at(runner, t), at(fielder, t));
            if (metres < 1)
              close.push(
                `${label(script)} ${runner.role} ${fielder.role} ${t.toFixed(1)} ${metres.toFixed(2)}`,
              );
          }
        }
    }
    expect(close).toEqual([]);
  });

  it("leaves nobody standing inside anybody else", () => {
    const inside: string[] = [];
    for (const script of all)
      for (let t = script.revealAt + 1; t < script.duration; t += 0.25) {
        const here = script.actors.filter((a) => a.team !== null && shownAt(a, t));
        const spots = here.map((track) => ({ track, at: at(track, t) }));
        spots.forEach((a, i) =>
          spots.slice(i + 1).forEach((b) => {
            // The dugout is crowded and mostly out of sight.
            if (distance(a.at, dugoutSpot(a.track.team!)) < 7.5) return;
            const metres = distance(a.at, b.at);
            if (metres < 0.28)
              inside.push(`${label(script)} ${a.track.role} ${b.track.role} ${t.toFixed(1)}`);
          }),
        );
      }
    // People bump into each other as a pile forms, but only for a moment.
    const bumps = inside.filter((s) =>
      walkOffs.some((script) => s.startsWith(`${label(script)} `)),
    );
    expect(inside.filter((s) => !bumps.includes(s))).toEqual([]);
    const pairs = bumps.map((s) => s.replace(/ [\d.]+$/, ""));
    expect(pairs.filter((pair, i) => pairs.indexOf(pair) !== i)).toEqual([]);
  });

  it("keeps those who walk in after a home run out of each other", () => {
    const inside: string[] = [];
    for (const script of homers) {
      const scorers = script.actors.filter((a) => /^(batter|runner_\d)$/.test(a.role));
      for (let t = script.revealAt + 1; t < script.duration; t += 0.1)
        scorers.forEach((a, i) =>
          scorers.slice(i + 1).forEach((b) => {
            if (!shownAt(a, t) || !shownAt(b, t)) return;
            if (distance(at(a, t), at(b, t)) < 0.28)
              inside.push(`${label(script)} ${a.role} ${b.role} ${t.toFixed(1)}`);
          }),
        );
    }
    expect(inside).toEqual([]);
  });

  it("sends the losers to their own dugout", () => {
    for (const script of [...wins, ...walkOffs]) {
      const { event } = script;
      const winner = event.after.score[0] > event.after.score[1] ? 0 : 1;
      // The bullpen stays where it is.
      const losing = team(script, (1 - winner) as 0 | 1).filter(
        ({ role }) => role !== "on_deck" && !role.startsWith("pen_"),
      );
      expect(losing.some((a) => a.segments.some((s) => s.motion === "dejected"))).toBe(true);
      expect(
        losing
          .flatMap((a) => a.segments)
          .some((s) => CELEBRATING.has(s.motion) && s.t0 > script.revealAt),
      ).toBe(false);
      for (const track of losing) {
        const end = Math.min(track.visible[1], 200) - 0.01;
        // Or already on the way to the clubhouse.
        if (isBelow(at(track, end), track.team!)) continue;
        // To their seats, or just inside either opening when somebody was out before the last one.
        const [spot, his] = [at(track, end), track.team!];
        const metres = Math.min(
          distance(spot, dugoutSpot(his)),
          distance(spot, dugoutDoor(his, "plate").inside),
          distance(spot, dugoutDoor(his, "outfield").inside),
        );
        expect(metres, `${label(script)} ${track.role}`).toBeLessThan(2);
      }
    }
  });

  it("holds no picture so long that it drags, and keeps short broadcasts short", async () => {
    for (const script of all) {
      const shots = script.shots.filter(({ t }) => t >= script.revealAt);
      shots.forEach(({ t, kind }, i) => {
        const until = shots[i + 1]?.t ?? script.duration;
        expect(until - t, `${label(script)} ${kind}`).toBeLessThan(8.5);
      });
    }
    const fast = await film(9, (e) => homer(e) || over(e), { pacing: "fast" });
    for (const script of fast.filter(({ event }) => over(event)))
      expect(script.duration - script.revealAt).toBeLessThan(13);
    expect(fast.flatMap((s) => (homer(s.event) ? mates(s) : []))).toEqual([]);
  });

  it("lets everyone touch the base he has to before the party starts", () => {
    let scored = 0;
    for (const { event, actors, duration, ...script } of walkOffs) {
      if (event.kind !== "pitch") continue;
      const reaches = (role: string, base: readonly [number, number]) => {
        const track = actors.find((a) => a.role === role)!;
        for (let t = 0; t < duration; t += 0.05)
          if (distance(at(track, t), [base[0], base[1]]) < 1.2) return true;
        return false;
      };
      for (const { from, to } of event.moves) {
        if (to !== "home") continue;
        scored += 1;
        const role = from === "batter" ? "batter" : `runner_${from + 1}`;
        expect(reaches(role, [0, 0]), `#${event.seq} ${role} ${script.revealAt}`).toBe(true);
      }
      if (event.result === "walk" || event.result === "single")
        expect(reaches("batter", FIRST), `#${event.seq} batter`).toBe(true);
    }
    expect(scored).toBeGreaterThan(3);
  });

  it.each(["brisk", "fast"] as const)("shows how a game is won at %s pace", async (pacing) => {
    const ends = (
      await Promise.all([
        ...[9, 10, 5].map((seed) => film(seed, over, { pacing })),
        ...[3, 5, 26, 35].map((seed) => film(seed, over, { pacing, late: true })),
      ])
    ).flat();
    expect(ends.length).toBe(7);
    for (const script of ends) {
      const { event, revealAt, shots, cues, duration } = script;
      const name = `${pacing} ${label(script)}`;
      const own = shots.filter(({ kind }) => /gathering|greeting/.test(kind));
      expect(own.length, name).toBeGreaterThan(0);
      for (const { t } of own) expect(t, name).toBeGreaterThan(revealAt);
      // Nothing is planned for after the end, and no picture flashes by.
      const times = [...shots.map(({ t }) => t), duration];
      times.slice(1).forEach((t, i) => {
        if (times[i] > revealAt + 1) expect(t - times[i], name).toBeGreaterThan(0.95);
      });
      expect(cues.some((c) => c.kind === "booth" && c.beat === "final" && c.t < duration)).toBe(
        true,
      );
      const { score } = event.after;
      const winner = score[0] > score[1] ? 0 : 1;
      const walkOff = "battingTeam" in event && event.battingTeam === winner;
      const joy = script.actors.filter((track) =>
        track.segments.some((s) => CELEBRATING.has(s.motion) && s.t0 < duration - 1),
      );
      expect(joy.length, name).toBeGreaterThan(walkOff ? 4 : 1);
      expect(joy.every((track) => track.team === winner)).toBe(true);
    }
  });

  it("fits in the pool of drawn people", () => {
    // The pool makes room for the people in the bullpens on top of these.
    const inPlay = ({ actors }: PlayScript) =>
      actors.filter(({ role }) => !role.startsWith("pen_"));
    for (const script of all) expect(inPlay(script).length, label(script)).toBeLessThanOrEqual(44);
  });
});
