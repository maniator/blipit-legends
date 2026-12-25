import type { DefensivePosition } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, FIELDER_SPOTS } from "@blipit/scene3d/field/geometry";
import { flightPosition } from "@blipit/scene3d/timeline/ballistics";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { BattedPlan } from "./battedBall";
import { planBattedBall } from "./battedBall";

type RecordedBall = NonNullable<PitchEvent["after"]["lastBattedBall"]>;

const origin: Parameters<typeof planBattedBall>[1] = {
  t: 0,
  at: [0, 1, 0],
  spots: FIELDER_SPOTS,
  throws: Object.fromEntries(DEFENSIVE_POSITIONS.map((p) => [p, "R"])) as Record<
    DefensivePosition,
    "L" | "R"
  >,
  pull: -1,
};

let template: PitchEvent;

beforeAll(() => {
  template = playGame(11).events.find(
    (e): e is PitchEvent => e.kind === "pitch" && e.after.lastBattedBall !== null && !!e.contact,
  )!;
});

/** The same play drawn several ways, since distance and pace vary. */
const draw = (
  { result, contact }: Pick<PitchEvent, "result" | "contact">,
  { position, ...ball }: Partial<RecordedBall> & { position: DefensivePosition },
): BattedPlan[] => {
  const lastBattedBall = {
    ...template.after.lastBattedBall!,
    ...ball,
    fielder: { position, playerId: "f1" },
  };
  const event = { ...template, result, contact, after: { ...template.after, lastBattedBall } };
  return Array.from({ length: 20 }, (_, i) =>
    planBattedBall(event, origin, cosmeticFor(`play-${i}`)),
  );
};

const peak = ({ segments }: BattedPlan): number =>
  Math.max(
    ...segments.flatMap((seg) =>
      seg.kind === "flight"
        ? [0.25, 0.5, 0.75].map((k) => flightPosition(seg, seg.t0 + (seg.t1 - seg.t0) * k)[1])
        : [],
    ),
  );

describe("planBattedBall", () => {
  it("keeps a fair ball fielded by the catcher in front of the plate", () => {
    for (const result of ["single", "ground_out", "reached_on_error"] as const) {
      for (const plan of draw(
        { result, contact: "weak_grounder" },
        { position: "C", angle: -40 },
      )) {
        expect(plan.fielder).toBe("C");
        expect(plan.fielded!.at[2]).toBeLessThan(-2);
        expect(plan.angle).toBeCloseTo((-40 * Math.PI) / 180);
      }
    }
  });

  it("shows a pop-up that an infielder drops as a pop-up", () => {
    const plans = draw(
      { result: "reached_on_error", contact: "pop_up" },
      { position: "2B", angle: 12, hangTime: 4.4 },
    );
    for (const plan of plans) {
      expect(plan.fielder).toBe("2B");
      expect(peak(plan)).toBeGreaterThan(10);
      expect(plan.beaten?.by).not.toBe("2B");
    }
  });

  it("sends the outfielder the simulator chose, even when another stands nearer", () => {
    for (const result of ["single", "double", "triple", "reached_on_error"] as const) {
      for (const plan of draw({ result, contact: "line_drive" }, { position: "LF", angle: -8 })) {
        expect(plan.fielder).toBe("LF");
      }
    }
  });
});
