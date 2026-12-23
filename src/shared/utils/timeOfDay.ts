import { scheduledTimeOfDay, type TimeOfDay } from "@blipit/league";

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  day: "Day",
  sunset: "Sunset",
  night: "Night",
};

export const TIMES_OF_DAY = Object.keys(TIME_OF_DAY_LABELS) as TimeOfDay[];

export const isTimeOfDay = (value: unknown): value is TimeOfDay =>
  TIMES_OF_DAY.some((time) => time === value);

/** A league game that was begun before the schedule had times is played at its time all the same. */
export const withTimeOfDay = <Game extends { timeOfDay?: TimeOfDay }>(
  game: Game,
  { seed, setup }: { seed: string; setup: { seasonGameId?: string } },
): Game =>
  game.timeOfDay || !setup.seasonGameId ? game : { ...game, timeOfDay: scheduledTimeOfDay(seed) };
