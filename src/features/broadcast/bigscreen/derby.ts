import { between } from "../renderer/ballpark/variety";
import { type DerbyActs, derbyActs } from "./acts";
import { drawRunner, FIELD, type Runner } from "./animals";
import { confetti, sunburst, wipe } from "./backdrop";
import { mix } from "./colors";
import { clamp, fraction, pop, ramp } from "./ease";
import { fill, INK, lettering, oval, polygon, stroke } from "./paint";
import { finishLine, leaderAt, packAt, planRace, positionsAt, type Race } from "./race";
import { drawTrack, laneY } from "./track";
import type { Stage } from "./types";

const runnerOf = (index: number): Runner => FIELD[index] as Runner;

const raceOf = ({ frame }: Stage, acts: DerbyActs): Race =>
  planRace(frame.seed, acts.finish - acts.start);

const drawTitle = (stage: Stage, race: Race, time: number): void => {
  const { g, wide, high, frame } = stage;
  const [primary] = frame.colors;
  sunburst(stage, time, [mix(primary, "#000000", 0.25), mix(primary, "#ffffff", 0.22)]);
  fill(g, "#4cbf3f", oval(wide / 2, high * 1.12, wide * 0.75, high * 0.32));
  // Everyone lines up in lane order, which says nothing about the result.
  race.lanes.forEach((index, i) => {
    const size = Math.min(1.15, wide / 860);
    const bounce = Math.abs(Math.sin(time * 5 + i * 0.9)) * 12;
    const x = wide * (0.125 + i * 0.25) + 84 * size;
    drawRunner(g, runnerOf(index), { x, y: high * 0.95 - bounce, size, phase: i * 0.3, effort: 0 });
  });
  lettering(g, frame.park.toUpperCase(), [wide / 2, high * 0.1], {
    size: 40,
    room: wide * 0.9,
    color: "#ffe066",
  });
  lettering(g, "CRITTER DERBY", [wide / 2, high * 0.31], {
    size: 138,
    room: wide * 0.94,
    scale: pop(clamp(0.35 + time * 2.5)),
  });
};

/** Clods and dust thrown up behind a runner, hanging where they were kicked. */
const drawDust = (
  g: CanvasRenderingContext2D,
  {
    x,
    y,
    size,
    phase,
    stride,
    effort,
  }: Record<"x" | "y" | "size" | "phase" | "stride" | "effort", number>,
): void => {
  for (let puff = 4; puff >= 0; puff--) {
    const age = (fraction(phase * 2) + puff) / 5;
    const radius = (9 + 19 * age) * size * effort;
    g.fillStyle = `rgba(255, 226, 184, ${(0.95 * (1 - age)).toFixed(3)})`;
    const left = x - 128 * size - age * 2.5 * stride * 0.45;
    g.beginPath();
    g.ellipse(left, y - 4 - age * 26 * size, radius, radius * 0.8, 0, 0, Math.PI * 2);
    g.fill();
  }
};

const drawCaption = ({ g, wide, high }: Stage, text: string, color: string): void => {
  const half = Math.min(wide * 0.46, 420);
  const [top, low] = [high * 0.025, high * 0.195];
  const plate = polygon(
    [wide / 2 - half + 22, top],
    [wide / 2 + half, top],
    [wide / 2 + half - 22, low],
    [wide / 2 - half, low],
  );
  stroke(g, "#ffffff", 9, plate);
  fill(g, INK, plate);
  lettering(g, text, [wide / 2, (top + low) / 2 + 1], { size: 68, room: half * 1.8, color });
};

const drawRace = (stage: Stage, race: Race, acts: DerbyActs, clock: number): void => {
  const { g, wide } = stage;
  const time = Math.max(0, clock - acts.start);
  const long = wide * 0.2;
  const home = wide * 0.62;
  // Past the finish the camera falls back a little, so the line stays in the picture.
  const over = Math.max(0, time - race.length);
  const camera = between(packAt(race, Math.min(time, race.length)), packAt(race, time), 0.75);
  const place = (position: number): number => home + (position - camera) * long;
  drawTrack(stage, camera * long, place(finishLine(race)));

  const effort = ramp(time, 0, 0.45);
  const positions = positionsAt(race, time);
  race.lanes.forEach((index, lane) => {
    const runner = runnerOf(index);
    const x = place(positions[index] as number);
    const y = laneY(stage, lane);
    const size = 1.02 + lane * 0.06;
    const phase = (positions[index] as number) / runner.stride + index * 0.27;
    if (effort > 0) drawDust(g, { x, y, size, phase, stride: runner.stride * long, effort });
    drawRunner(g, runner, { x, y, size, phase, effort });
  });

  if (time <= 0) drawCaption(stage, "ON YOUR MARKS...", "#ffe066");
  else if (time < Math.min(1.3, race.length * 0.35))
    drawCaption(stage, "AND THEY'RE OFF!", "#ffe066");
  else {
    const leader = runnerOf(leaderAt(race, Math.min(time, race.length)));
    drawCaption(stage, over > 0 ? `${leader.name}!` : `${leader.name} LEADS`, leader.color);
  }
};

const drawWinner = (stage: Stage, race: Race, time: number): void => {
  const { g, wide, high } = stage;
  const winner = runnerOf(race.winner);
  sunburst(stage, time, winner.rays);
  confetti(stage, time + 1.2);
  // As big as fits under the lettering.
  const size = Math.min(2.1, (high * 0.67 - 26) / winner.tall);
  const leap = Math.abs(Math.sin(time * 4.2));
  drawRunner(g, winner, {
    x: wide / 2 + 84 * size,
    y: high * 0.96 - leap * 24,
    size,
    phase: time * 1.3,
    effort: 0.3 + leap * 0.3,
    happy: true,
  });
  lettering(g, `${winner.name} WINS!`, [wide / 2, high * 0.17], {
    size: 118,
    room: wide * 0.94,
    scale: pop(clamp(0.4 + time * 2.5)),
  });
};

export const drawDerby = (stage: Stage, time: number, duration: number): void => {
  const acts = derbyActs(duration);
  const race = raceOf(stage, acts);
  if (time < acts.line) drawTitle(stage, race, time);
  else if (time < acts.winner) drawRace(stage, race, acts, time);
  else drawWinner(stage, race, time - acts.winner);
  const half = Math.min(0.42, duration * 0.035);
  wipe(stage, (time - acts.line) / half);
  wipe(stage, (time - acts.winner) / half);
};
