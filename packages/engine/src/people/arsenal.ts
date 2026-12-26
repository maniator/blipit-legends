import type { PitchKind, Player } from "../contract";
import { draw } from "../random";

export const PITCH_KINDS: readonly PitchKind[] = [
  ...(["fastball", "sinker", "cutter"] as const),
  ...(["slider", "curveball", "changeup", "splitter"] as const),
];

/** A pitch someone throws, and how much he leans on it beside the others of its sort. */
export interface Weapon {
  kind: PitchKind;
  share: number;
}
/** Everything a pitcher throws: his fastballs, and what he mixes in to upset the timing. */
export interface Arsenal {
  hard: readonly Weapon[];
  soft: readonly Weapon[];
}

/** Which fastball comes first, and how many of the others learn each one as well. */
const FIRST = { fastball: 0.65, sinker: 0.96 };
const ALSO = { fastball: 0.75, sinker: 0.4, cutter: 0.35 };
const SLIDER = 0.85;
const CURVEBALL = 0.5;
/** A splitter takes the place of a changeup. */
const [SPLITTER, CHANGEUP] = [0.2, 0.78];

const known = new WeakMap<Player, Arsenal>();

/**
 * Three to six pitches. They follow from the pitcher's name and nothing else, so they are the same in
 * every game and every season, and nobody has to store them. The id won't do: the
 * teams that come with the app get new ids on every device, and so does an imported copy.
 */
export const arsenalOf = (player: Player): Arsenal => {
  const before = known.get(player);
  if (before) return before;
  const roll = (what: string): number => draw(0, ["arsenal", player.name, what]);
  const first = roll("first");
  const main: PitchKind =
    first < FIRST.fastball ? "fastball" : first < FIRST.sinker ? "sinker" : "cutter";
  const hard: Weapon[] = [{ kind: main, share: 1 }];
  for (const kind of ["fastball", "sinker", "cutter"] as const)
    if (kind !== main && roll(kind) < ALSO[kind])
      hard.push({ kind, share: 0.3 + 0.5 * roll(`${kind}s`) });

  const soft: Weapon[] = [];
  const learn = (kind: PitchKind) => soft.push({ kind, share: 0.6 + 0.8 * roll(`${kind}s`) });
  if (roll("slider") < SLIDER) learn("slider");
  if (roll("curveball") < CURVEBALL) learn("curveball");
  const drops = roll("changeup");
  if (drops < SPLITTER) learn("splitter");
  else if (drops < CHANGEUP) learn("changeup");
  // Nobody gets by on fastballs alone.
  if (soft.length === 0) learn("slider");
  if (hard.length + soft.length < 3) learn(soft[0]!.kind === "slider" ? "curveball" : "slider");

  const arsenal = { hard, soft };
  known.set(player, arsenal);
  return arsenal;
};

/** The kinds alone, his first pitch first. */
export const kindsOf = (player: Player): PitchKind[] => {
  const { hard, soft } = arsenalOf(player);
  return [...hard, ...soft].map(({ kind }) => kind);
};
