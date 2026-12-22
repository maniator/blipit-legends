import { capsActs } from "./acts";
import { confetti, sunburst, wipe } from "./backdrop";
import { brightness, mix } from "./colors";
import { clamp, pop, ramp, smooth } from "./ease";
import { bend, blob, fill, INK, ink, lettering, oval, stroke, within } from "./paint";
import { CAPS, capsAt, finalSlot, planShuffle } from "./shuffle";
import type { Stage } from "./types";

const TABLE = 0.62;

const drawBall = (g: CanvasRenderingContext2D, x: number, y: number, size: number): void => {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  ink(g, [{ trace: oval(0, -36, 36), color: "#ffffff" }]);
  within(g, oval(0, -36, 36), () => {
    fill(g, "#d5dcec", oval(8, -4, 40, 14));
    stroke(g, "#e11d2e", 6, bend([-26, -70], [-2, -36], [-26, -2]));
    stroke(g, "#e11d2e", 6, bend([26, -70], [2, -36], [26, -2]));
  });
  g.restore();
};

/** A ball cap sitting on the table with its bill toward the crowd. */
const drawCap = (
  { g, frame }: Stage,
  { x, y, size, tilt = 0 }: { x: number; y: number; size: number; tilt?: number },
): void => {
  const [primary, secondary] = frame.colors;
  const crown = blob(
    [-92, -20],
    [-98, -112],
    [-50, -158],
    [50, -158],
    [98, -112],
    [92, -20],
    [0, -8],
  );
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(size, size);
  ink(g, [{ trace: crown, color: primary }], 6);
  within(g, crown, () => {
    fill(g, mix(primary, "#000000", 0.28), oval(74, -50, 34, 110, 0.12));
    fill(g, mix(primary, "#ffffff", 0.35), oval(-52, -112, 13, 28, 0.6));
    for (const side of [-1, 1])
      stroke(
        g,
        mix(primary, "#000000", 0.45),
        4,
        bend([0, -150], [side * 50, -120], [side * 56, -20]),
      );
  });
  ink(g, [{ trace: oval(0, -147, 13, 8), color: secondary }], 5);
  lettering(g, ([...frame.home.trim()][0] ?? "B").toUpperCase(), [0, -84], {
    size: 74,
    room: 90,
    color: brightness(secondary) > 0.45 ? secondary : "#ffffff",
  });
  ink(
    g,
    [
      {
        trace: blob([-112, -34], [-60, -52], [60, -52], [112, -34], [84, 8], [-84, 8]),
        color: secondary,
      },
    ],
    6,
  );
  stroke(g, mix(secondary, "#000000", 0.35), 4, bend([-70, -14], [0, -2], [70, -14]));
  g.restore();
};

const drawTable = (stage: Stage, time: number): void => {
  const { g, wide, high, frame } = stage;
  // Caps wear the primary color, so the room goes light behind dark caps and dark behind light.
  const light = brightness(frame.colors[0]) < 0.5;
  sunburst(stage, time, light ? ["#4cc3f7", "#8bdcff"] : ["#2a1c5a", "#3b2a7a"]);
  fill(g, INK, oval(wide / 2, high * 1.02, wide * 0.72, high * (1.02 - TABLE) + 7));
  fill(g, "#1f9d55", oval(wide / 2, high * 1.02, wide * 0.72, high * (1.02 - TABLE)));
  fill(g, "#2fbf6c", oval(wide / 2, high * 0.94, wide * 0.56, high * 0.22));
};

const drawTitle = (stage: Stage, time: number): void => {
  const { g, wide, high, frame } = stage;
  drawTable(stage, time);
  drawCap(stage, { x: wide * 0.2, y: high * 0.93, size: 1.05, tilt: -0.12 });
  drawCap(stage, { x: wide * 0.8, y: high * 0.93, size: 1.05, tilt: 0.12 });
  drawBall(g, wide / 2, high * 0.93 - Math.abs(Math.sin(time * 4.5)) * 40, 1.45);
  lettering(g, frame.park.toUpperCase(), [wide / 2, high * 0.09], {
    size: 38,
    room: wide * 0.9,
    color: "#ffe066",
  });
  lettering(g, "FIND THE BALL", [wide / 2, high * 0.3], {
    size: 136,
    room: wide * 0.94,
    scale: pop(clamp(0.35 + time * 2.5)),
  });
};

export const drawCaps = (stage: Stage, time: number, duration: number): void => {
  const { g, wide, high } = stage;
  const acts = capsActs(duration);
  const wipeHalf = Math.min(0.42, duration * 0.035);
  if (time < acts.show) {
    drawTitle(stage, time);
    wipe(stage, (time - acts.show) / wipeHalf);
    return;
  }
  drawTable(stage, time);
  const revealed = time - acts.reveal;
  if (revealed >= 0) confetti(stage, revealed + 0.6);

  const plan = planShuffle(stage.frame.seed, acts.guess - acts.shuffle);
  const spots = capsAt(plan, ramp(time, acts.shuffle, acts.guess));
  const showing = acts.shuffle - acts.show;
  const peek = 1 - smooth(ramp(time, acts.show + showing * 0.55, acts.shuffle - showing * 0.1));
  const opened = smooth(ramp(revealed, 0, Math.min(0.5, duration * 0.06)));
  const lift = time < acts.shuffle ? peek : opened;
  const slotX = (slot: number): number => wide * (0.5 + (slot - 1) * 0.29);
  const floor = high * 0.83;

  spots
    .map((spot, cap) => ({ ...spot, cap }))
    .sort((a, b) => a.near - b.near)
    .forEach(({ slot, near, cap }) => {
      const x = slotX(slot);
      const y = floor + near * high * 0.085;
      const size = 1.02 + near * 0.15;
      const up = cap === plan.ball ? lift : 0;
      fill(g, "rgba(10, 50, 30, 0.45)", oval(x, y + 2, 122 * size * (1 - up * 0.3), 17 * size));
      if (up > 0) drawBall(g, x, y + 4, 1.08);
      drawCap(stage, { x: x + up * 34, y: y - up * high * 0.2, size, tilt: up * 0.28 });
    });

  if (time >= acts.guess)
    for (let slot = 0; slot < CAPS; slot++)
      lettering(g, `${slot + 1}`, [slotX(slot), high * 0.93], {
        size: 62,
        room: 90,
        color: "#ffe066",
      });
  const caption =
    opened > 0.5
      ? `IT WAS NUMBER ${finalSlot(plan) + 1}!`
      : time >= acts.guess
        ? "WHERE IS IT?"
        : time < acts.shuffle
          ? "WATCH THE BALL..."
          : "KEEP YOUR EYE ON IT!";
  lettering(g, caption, [wide / 2, high * 0.12], { size: 84, room: wide * 0.9 });
  if (acts.show > 0) wipe(stage, (time - acts.show) / wipeHalf);
};
