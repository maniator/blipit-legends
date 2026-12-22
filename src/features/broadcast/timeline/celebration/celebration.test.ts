import { distance, dugoutSpot, FIRST } from "@feat/broadcast/field/geometry";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "../buildScript";
import { handPoint, sampleRoot } from "../sampling";
import type { Stage } from "../stage";
import { stageAfter } from "../stage";
import type { ActorTrack, Pacing, PlayScript } from "../types";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

type Shown = Exclude<Pacing, "instant">;
type Wanted = (event: PlayEvent) => boolean;

const homer: Wanted = (e) => e.kind === "pitch" && e.result === "homerun" && !e.endsGame;
const over: Wanted = (e) => (e.kind === "pitch" || e.kind === "steal") && e.endsGame;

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
    for (const seed of [3, 26, 35]) all.push(...(await film(seed, over, { late: true })));
    homers = only(all, homer);
    slams = homers.filter(({ event }) => event.kind === "pitch" && event.runs === 4);
    const ends = only(all, over);
    const walked = ({ event }: PlayScript) =>
      event.kind !== "session" &&
      "battingTeam" in event &&
      event.after.score[event.battingTeam] > event.after.score[1 - event.battingTeam];
    walkOffs = ends.filter(walked);
    wins = ends.filter((script) => !walked(script));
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

  it("brings the team out: seven for a home run, everyone for a walk-off", () => {
    for (const script of homers) expect(mates(script).length, label(script)).toBeGreaterThan(5);
    for (const script of walkOffs) expect(mates(script).length, label(script)).toBeGreaterThan(8);
    for (const script of wins) expect(mates(script).length, label(script)).toBeGreaterThan(4);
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
        const palm = handPoint(track, reach.t, reach.hand);
        const gap = Math.hypot(...palm.map((v, i) => v - reach.target[i]));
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

  it("sends the losers to their own dugout", () => {
    for (const script of [...wins, ...walkOffs]) {
      const { event } = script;
      const winner = event.after.score[0] > event.after.score[1] ? 0 : 1;
      const losing = team(script, (1 - winner) as 0 | 1).filter((a) => a.role !== "on_deck");
      expect(losing.some((a) => a.segments.some((s) => s.motion === "dejected"))).toBe(true);
      expect(
        losing
          .flatMap((a) => a.segments)
          .some((s) => CELEBRATING.has(s.motion) && s.t0 > script.revealAt),
      ).toBe(false);
      for (const track of losing) {
        const end = Math.min(track.visible[1], 200) - 0.01;
        expect(distance(at(track, end), dugoutSpot(track.team!)), label(script)).toBeLessThan(2);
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
    for (const script of all) expect(script.actors.length, label(script)).toBeLessThanOrEqual(44);
  });
});
