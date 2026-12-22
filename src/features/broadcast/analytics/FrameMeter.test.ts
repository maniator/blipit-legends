import { expect, it } from "vitest";

import { FrameMeter } from "./FrameMeter";

const filmed = (gaps: number[]): FrameMeter => {
  const meter = new FrameMeter();
  let now = 1000;
  meter.frame(now);
  for (const gap of gaps) meter.frame((now += gap));
  return meter;
};
const smooth = (seconds: number): number[] => Array<number>(seconds * 50).fill(20);

it("measures the frame rate, then starts again", () => {
  const meter = filmed(smooth(10));
  expect(meter.take()).toEqual({ watch_seconds: 10, fps: 50, slow_percent: 0, freezes: 0 });
  expect(meter.take()).toEqual({ watch_seconds: 0, fps: 0, slow_percent: 0, freezes: 0 });
});

it("counts slow frames and freezes", () => {
  const { slow_percent, freezes } = filmed([...Array<number>(98).fill(20), 50, 300]).take();
  expect(slow_percent).toBe(2);
  expect(freezes).toBe(1);
});

it("counts one long standstill between smooth frames as a freeze", () => {
  expect(filmed([...smooth(1), 5000, ...smooth(1)]).take()).toMatchObject({
    freezes: 1,
    watch_seconds: 7,
  });
});

it("ignores a covered window, a sleeping device and an interruption", () => {
  const covered = [...smooth(1), 1013, 1013, 1013, ...smooth(1)];
  expect(filmed(covered).take()).toMatchObject({ freezes: 0, watch_seconds: 2, fps: 50 });
  expect(filmed([...smooth(1), 60_000, ...smooth(1)]).take()).toMatchObject({ freezes: 0 });
  const meter = filmed(smooth(1));
  meter.interrupt();
  meter.frame(2500);
  meter.frame(2520);
  expect(meter.take()).toMatchObject({ freezes: 0, watch_seconds: 1 });
});
