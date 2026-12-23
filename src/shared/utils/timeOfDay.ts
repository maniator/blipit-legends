import type { TimeOfDay } from "@blipit/league";

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  day: "Day",
  sunset: "Sunset",
  night: "Night",
};

export const TIMES_OF_DAY = Object.keys(TIME_OF_DAY_LABELS) as TimeOfDay[];

export const isTimeOfDay = (value: unknown): value is TimeOfDay =>
  TIMES_OF_DAY.some((time) => time === value);
