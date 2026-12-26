/** Which way a plate umpire's mistakes lean. */
export type UmpireZone = "tight" | "average" | "wide";

/**
 * `missRate` and `zone` are read by umpire challenges. Until those ship, every call is
 * correct and neither field affects a game.
 */
export interface Umpire {
  id: string;
  name: string;
  /** Wrong calls per 1000 called pitches when working the plate. */
  missRate: number;
  /**
   * `wide`: misses are mostly strikes that were really balls.
   * `tight`: misses are mostly balls that were really strikes.
   * This never changes `missRate` itself, nor how often the engine calls a strike.
   */
  zone: UmpireZone;
}

/** The four umpires working one game. The plate umpire calls every ball and strike. */
export interface GameUmpires {
  plate: Umpire;
  first: Umpire;
  second: Umpire;
  third: Umpire;
}
