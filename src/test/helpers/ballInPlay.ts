/** Helpers for tests about balls in play: hand-made plays, and seeds that give a wanted play. */
import type { PlayResult } from "@feat/gameplay/context/ballInPlay";
import { buildPlayInput, resolveBallInPlay } from "@feat/gameplay/context/ballInPlay";
import type { Fielder } from "@feat/gameplay/context/ballInPlay/defense";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import type { BattedBallType } from "@feat/gameplay/context/pitchSimulation";
import type { Strategy } from "@feat/gameplay/context/playerTypes";
import * as rngModule from "@shared/utils/rng";
import { vi } from "vitest";

export const makeFielder = (overrides: Partial<Fielder> = {}): Fielder => ({
  position: "SS",
  playerId: "shortstop",
  spot: { x: -34, y: 136 },
  sprint: 27,
  glove: 0,
  arm: 116,
  ...overrides,
});

/** A routine grounder to short, out at first, with any part of it replaced. */
export const makePlay = (overrides: Partial<PlayResult> = {}): PlayResult => ({
  outcome: "ground_out",
  hit: null,
  moves: [{ id: null, from: 0, to: "out" }],
  outsRecorded: (overrides.moves ?? [{ to: "out" }]).filter((m) => m.to === "out").length,
  rbi: 0,
  isSacFly: false,
  infieldFly: false,
  groundRule: false,
  error: null,
  unearnedFrom: [],
  outsLost: 0,
  playSeed: 0,
  launch: { exitVelocityMph: 80, launchAngle: -5, angle: -15 },
  flight: {
    path: [
      { t: 0, x: 0, y: 0, z: 3 },
      { t: 0.3, x: -8, y: 30, z: 0 },
    ],
    landingIndex: 1,
    hangTime: 0.3,
    distance: 31,
    clearsWall: false,
    hitsWall: false,
  },
  fielded: {
    fielder: makeFielder(),
    time: 1.5,
    spot: { x: -33, y: 134 },
    caught: false,
    effort: "routine",
    missedDive: null,
  },
  plays: [],
  ...overrides,
});

export interface FindPlayOptions {
  contact: BattedBallType;
  strategy?: Strategy;
  /** Says whether this is the play the test wants. */
  matches: (play: PlayResult) => boolean;
}

const MAX_TRIES = 20_000;

/** The random number that makes the ball-in-play model produce the wanted play from `state`. */
export const findRollFor = (
  state: State,
  { contact, strategy = "balanced", matches }: FindPlayOptions,
): number => {
  for (let i = 0; i < MAX_TRIES; i++) {
    const roll = (i + 0.5) / MAX_TRIES;
    const playSeed = Math.floor(roll * 4294967296);
    if (matches(resolveBallInPlay(buildPlayInput(state, { contact, strategy, playSeed })))) {
      return roll;
    }
  }
  throw new Error(`No ${contact} gave the wanted play in ${MAX_TRIES} tries`);
};

/** Makes the next ball in play from `state` turn out as the test wants. */
export const mockPlay = (state: State, options: FindPlayOptions): void => {
  vi.spyOn(rngModule, "random").mockReturnValue(findRollFor(state, options));
};
