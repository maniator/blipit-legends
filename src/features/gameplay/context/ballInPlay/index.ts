/**
 * The ball-in-play model: where a batted ball goes, who gets to it, and who is safe.
 *
 * launch → flight → pursuit → groundPlay / runners → resolveBallInPlay
 *
 * Everything here is pure and reads nothing from the game except through
 * `buildPlayInput`. `hitBall.ts` applies the result.
 */
export { describePlay } from "./describePlay";
export type { FieldPosition } from "./field";
export type { HitPitch } from "./launch";
export { buildPlayInput } from "./playInput";
export type { BattedBallRecord } from "./record";
export { toBattedBallRecord } from "./record";
export type { PlayResult } from "./resolveBallInPlay";
export { resolveBallInPlay } from "./resolveBallInPlay";
export type { Weather } from "./weather";
export { describeConditions, describeWeather, NEUTRAL_WEATHER, weatherForSeed } from "./weather";
