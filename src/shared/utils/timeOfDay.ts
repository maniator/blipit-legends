import { scheduledTimeOfDay, type TimeOfDay } from "@blipit/league";

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  day: "Day",
  sunset: "Sunset",
  night: "Night",
};

export const TIMES_OF_DAY = Object.keys(TIME_OF_DAY_LABELS) as TimeOfDay[];

export const isTimeOfDay = (value: unknown): value is TimeOfDay =>
  TIMES_OF_DAY.some((time) => time === value);

/**
 * A league game is played at the time on its schedule, whatever its save says: the save may be from
 * before games had a time, or have been changed.
 */
export const withTimeOfDay = <Game extends { timeOfDay?: TimeOfDay }>(
  game: Game,
  { seed, setup }: { seed: string; setup: { seasonGameId?: string } },
): Game => (setup.seasonGameId ? { ...game, timeOfDay: scheduledTimeOfDay(seed) } : game);
