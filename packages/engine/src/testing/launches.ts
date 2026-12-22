import type { Game, Hand, Launch, Setup } from "../contract";
import { clamp } from "../math";
import { batSide } from "../people";
import { draw, drawNormal } from "../random";
import type { Running } from "../save";
import { keepUp, startRunning } from "../save";
import { advance, createGame } from "../steps";
import { startPlay } from "../steps/play";
import { batterNow, dice, pitcherNow } from "../steps/work";

interface Shape {
  /** Share of balls in play. */
  share: number;
  /** Metres a second: average and spread. */
  speed: readonly [number, number];
  /** Degrees above the ground: average, spread, lowest and highest. */
  angle: readonly [number, number, number, number];
  /** Degrees toward the batter's pull side, and the spread. */
  pull: readonly [number, number];
}

/** Balls in play shaped like the majors': 43% grounders, 24% liners, 26% flies and 7% pop-ups. */
const MIX: readonly Shape[] = [
  { share: 0.26, speed: [32, 6], angle: [-15, 11, -55, 5], pull: [12, 24] },
  { share: 0.18, speed: [43.4, 2.7], angle: [-3, 5, -18, 7], pull: [12, 22] },
  { share: 0.24, speed: [42, 4.5], angle: [16, 5, 7, 27], pull: [5, 22] },
  { share: 0.19, speed: [37.6, 4], angle: [36, 7, 24, 52], pull: [-4, 22] },
  { share: 0.06, speed: [46, 2], angle: [29, 4.5, 20, 42], pull: [4, 22] },
  { share: 0.07, speed: [33, 4], angle: [63, 9, 46, 84], pull: [-3, 24] },
];

/** A fair ball like those of the majors, whatever swing the engine worked out. */
export const typicalLaunch = (seed: number, pitchNo: number, bats: Hand): Launch => {
  let roll = draw(seed, [pitchNo, "shape"]);
  const shape = MIX.find(({ share }) => (roll -= share) < 0) ?? MIX[0]!;
  const bell = (name: string) => clamp(drawNormal(seed, [pitchNo, name]), -3.4, 3.4);
  const [mean, spread, low, high] = shape.angle;
  const spray = (bats === "R" ? -1 : 1) * shape.pull[0] + bell("typicalSpray") * shape.pull[1];
  return {
    speed: clamp(shape.speed[0] + bell("typicalSpeed") * shape.speed[1], 20, 52.3),
    angle: clamp(mean + bell("typicalAngle") * spread, low, high),
    // Past a foul line it folds back, because this ball is in play.
    spray: Math.abs(spray) > 44 ? Math.sign(spray) * Math.max(0, 88 - Math.abs(spray)) : spray,
  };
};

/** Puts another ball in play than the one the swing made, right after contact. */
export const swapLaunch = (game: Game): Game => {
  const { phase, setup, now } = game;
  if (phase.at !== "live" || phase.play.tick > 0 || phase.play.start !== "contact") return game;
  if (phase.play.foul || phase.play.bunt) return game;
  const bats = batSide(batterNow(game), pitcherNow(game));
  const play = startPlay(game, dice(game), {
    ...{ start: "contact", away: null, outs: [], batterRuns: true, bunt: false },
    launch: typicalLaunch(setup.seed, now.pitchNo, bats),
    flight: phase.pitch.flight.arrives,
    going: now.going,
  });
  return play.foul ? game : { ...game, phase: { ...phase, play } };
};

/** A whole game in which every ball in play is hit like one in the majors. */
export const playTypical = (setup: Setup): Running => {
  let running = startRunning(createGame(setup));
  const closed: Running["closed"] = [];
  while (running.game.phase.at !== "final") {
    const next = advance(running.game, { until: "phase" });
    running = keepUp(running, { ...next, game: swapLaunch(next.game) });
    closed.push(...running.closed);
  }
  return { ...running, closed };
};
