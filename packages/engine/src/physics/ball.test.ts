import { describe, expect, it } from "vitest";

import type { Launch } from "../contract";
import { hypot } from "../math";
import { ballAt, battedPath, landingOf, loosePath, restTick, roomAt, thrownPath } from "./index";

const fly: Launch = { speed: 44, angle: 32, spray: 0 };
const far = (launch: Launch, weather?: Parameters<typeof battedPath>[2]) =>
  hypot(...(landingOf(battedPath(launch, 0, weather)) as [number, number]));

describe("a batted ball", () => {
  it("goes as far as in the majors: about 122 metres at 103 mph and 28 degrees", () => {
    const deep = far({ speed: 46, angle: 28, spray: 0 });
    expect(deep).toBeGreaterThan(117);
    expect(deep).toBeLessThan(131);
  });

  it("carries with the wind behind it, and hangs up against it", () => {
    const calm = far(fly);
    expect(far(fly, { wind: [0, -5], celsius: 22 })).toBeGreaterThan(calm + 6);
    expect(far(fly, { wind: [0, 5], celsius: 22 })).toBeLessThan(calm - 6);
    const [x] = landingOf(battedPath(fly, 0, { wind: [5, 0], celsius: 22 }));
    expect(x).toBeGreaterThan(5);
  });

  it("goes farther on a warm day", () => {
    const gained = far(fly, { wind: [0, 0], celsius: 35 }) - far(fly, { wind: [0, 0], celsius: 5 });
    expect(gained).toBeGreaterThan(3);
    expect(gained).toBeLessThan(15);
  });

  it("comes back off the wall when it isn't high enough to leave", () => {
    const path = battedPath({ speed: 48, angle: 20, spray: 20 }, 0);
    expect(path.leaves).toBeNull();
    const room = path.points.map(([, x, , z]) => roomAt([x, z]));
    expect(Math.min(...room)).toBeLessThan(0.2);
    const { x, z } = ballAt(path, restTick(path));
    expect(roomAt([x, z])).toBeGreaterThan(1.5);
  });

  it("never lies still outside the park, however it is hit", () => {
    for (let angle = -30; angle <= 80; angle += 5)
      for (let speed = 15; speed <= 52; speed += 4)
        for (let spray = -85; spray <= 85; spray += 10) {
          const path = battedPath({ speed, angle, spray }, 0);
          if (path.leaves) continue;
          const { x, z, height } = ballAt(path, restTick(path));
          expect(height).toBe(0);
          expect(roomAt([x, z])).toBeGreaterThanOrEqual(0);
        }
  });
});

describe("a ball that got loose", () => {
  it("stops at the wall, where someone can pick it up", () => {
    const spots = [
      loosePath(0, 11, 0, [0, 14]),
      loosePath(1.5, 11, 0, [26, -28]),
      thrownPath([-60, -60], [19.4, -19.4], 34, 8, 0),
    ].map((path) => ballAt(path, restTick(path)));
    for (const { x, z } of spots) expect(roomAt([x, z])).toBeGreaterThan(0.2);
  });
});
