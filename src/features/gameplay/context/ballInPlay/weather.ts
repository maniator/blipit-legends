import type { TimeOfDay } from "@blipit/league";
import { TIME_OF_DAY_LABELS } from "@shared/utils/timeOfDay";

import { fieldDirection } from "./field";
import { clamp } from "./playMath";
import { createPlayRng, rollBell } from "./playRng";

/** Conditions for one game, fixed from the first pitch to the last. */
export interface Weather {
  temperatureF: number;
  windMph: number;
  /** Where the wind blows toward: 0 center field, 90 the first-base side, 180 home plate. */
  windTowardDeg: number;
}

/** Used when a save has no weather. Must not change how the ball flies. */
export const NEUTRAL_WEATHER: Weather = { temperatureF: 72, windMph: 0, windTowardDeg: 0 };

/** Works out a game's weather from its seed, without touching the game's random sequence. */
export const weatherForSeed = (seed: number | null): Weather => {
  if (seed === null) return NEUTRAL_WEATHER;
  const roll = createPlayRng(seed)("weather");
  return {
    temperatureF: Math.round(clamp(72 + rollBell(roll) * 11, 45, 98)),
    windMph: Math.round(clamp(6 + rollBell(roll) * 4, 0, 20)),
    windTowardDeg: Math.round(roll() * 359),
  };
};

const temperatureWord = (temperatureF: number): string => {
  if (temperatureF < 55) return "Cold";
  if (temperatureF < 66) return "Cool";
  if (temperatureF < 78) return "Mild";
  if (temperatureF < 88) return "Warm";
  return "Hot";
};

const windPhrase = ({ windMph, windTowardDeg }: Weather): string => {
  if (windMph < 4) return "no wind to speak of";
  const angle = windTowardDeg > 180 ? windTowardDeg - 360 : windTowardDeg;
  const strength = windMph >= 13 ? "strong wind" : "wind";
  if (Math.abs(angle) <= 50) return `${strength} blowing out to ${fieldDirection(angle)}`;
  if (Math.abs(angle) >= 130) return `${strength} blowing in`;
  return `${strength} blowing across to ${angle > 0 ? "right" : "left"}`;
};

/** For example "Warm, 82 degrees, wind blowing out to left." */
export const describeWeather = (weather: Weather): string =>
  `${temperatureWord(weather.temperatureF)}, ${weather.temperatureF} degrees, ${windPhrase(weather)}.`;

/** For example "Night game. Warm, 82 degrees, wind blowing out to left." */
export const describeConditions = (weather: Weather, timeOfDay?: TimeOfDay): string => {
  const time = timeOfDay ? `${TIME_OF_DAY_LABELS[timeOfDay]} game. ` : "";
  return time + describeWeather(weather);
};
