import type { PlayerLook, TeamRecord } from "@blipit/league";
import type { Camera, Object3D, Scene, Texture, WebGLRenderer } from "three";

import type { Vec3 } from "../field/geometry";
import type { Physique } from "../motion/physique";
import type { SolvedPose } from "../motion/types";
import type { Sponsor } from "../timeline/commercials";
import type { CrowdReaction, Pacing } from "../timeline/types";

/** Contracts between the scene runner, the character library and the ballpark. */

export type QualityLevel = "low" | "medium" | "high" | "ultra";
export type TimeOfDay = "day" | "sunset" | "night";

export interface TeamLook {
  /** Merchandise keeps the original colors even if the road uniform changes. */
  fanColors?: { primary: string; secondary: string };
  fanShirts?: readonly { name: string; number: number }[];
  /** Matchup colors for the players. */
  primary: string;
  secondary: string;
  home: boolean;
  /** Short text for the cap and chest. */
  abbreviation: string;
  /** What the logo and the jersey are drawn from. */
  logo?: Pick<TeamRecord, "id" | "name" | "city" | "colors" | "logo" | "jersey">;
}

export interface CharacterSpec {
  /** Stable identity. Without a saved look, everything comes from this and who the teammates are. */
  id: string;
  /** Only here while things are made ready; not worth fetching a face for. */
  passing?: boolean;
  kind: "player" | "umpire" | "coach";
  /** Size and build; an average athlete when left out. */
  physique?: Physique;
  look: TeamLook | null;
  jerseyName: string;
  jerseyNumber: string;
  head: "cap" | "helmet" | "mask";
  /** The ear that a batting helmet covers; the left one if not said. */
  earFlap?: "l" | "r";
  glove: "none" | "field" | "mitt";
  throws: "L" | "R";
  catcherGear: boolean;
}

export type Mood = "calm" | "focused" | "happy" | "annoyed" | "tired" | "shouting" | "hurt";

/** Infield clay on a uniform; each from 0, none, to 1, caked. */
export interface Dirt {
  /** From standing, kneeling and running all day: shoes, hems and knees. */
  worn: number;
  /** From feet-first slides. */
  hip: number;
  /** From head-first slides and dives. */
  chest: number;
}
/** What a mouth is busy with, whatever the mood. */
export interface MouthHabit {
  chewing: "gum" | "seeds" | null;
  act: MouthAct | null;
}
export interface MouthAct {
  kind: "bubble" | "spit" | "shell" | "talk" | "laugh";
  /** Seconds into it. For `spit` and `shell` 0 is when it leaves the lips; before that is negative. */
  at: number;
  /** How long all of it takes; a bubble pops at the end. */
  seconds: number;
}

/** What someone's face should show right now. */
export interface FaceCue {
  mood: Mood;
  /** 0 barely … 1 fully. */
  intensity: number;
  /** World point the eyes follow, or null to look ahead. */
  lookAt: readonly [number, number, number] | null;
  habit?: MouthHabit;
  /** Presentation seconds, so that faces pause with the broadcast. */
  time: number;
}

export interface BatCarry {
  /** Presentation seconds. */
  time: number;
  /** How fast its holder moves over the ground, in metres a second. */
  pace: number;
  /** True in the first picture of a play that follows the last one, whose clock starts again. */
  opens?: boolean;
}

export interface Character {
  /** Add to the scene; position and rotation.y are set by the scene runner. */
  object: Object3D;
  /** Uniform scale relative to the 1.83 m reference athlete. */
  scale: number;
  applyPose(pose: SolvedPose): void;
  /**
   * Show or hide the bat, held in the bottom hand along the pose's bat direction. `hand` is the
   * bottom hand; without it, the hand nearer the knob. `carry` says how it is carried, so that it
   * hangs beside the leg of someone at rest; without it, that happens at once.
   */
  setBat(
    direction: readonly [number, number, number] | null,
    hand?: "l" | "r",
    carry?: BatCarry,
  ): void;
  /** Lays the fingers of a hand on a ball, as far as `share` says. Call after `setBat`. */
  setBall?(hand: "l" | "r", share: number): void;
  /** Moves the face. Call after `applyPose`; ignored unless the close-up model is showing. */
  setFace?(cue: FaceCue): void;
  /** How dirty the uniform is. */
  setDirt?(dirt: Dirt): void;
  /** Leaves the head out of the picture, for a camera that looks out of it. Its shadow stays. */
  setHeadless?(headless: boolean): void;
  /** Pick a level of detail for the distance from the camera in metres. */
  setDistance(metres: number): void;
  /** True once someone built with a borrowed face could be built again with their own. */
  outdated?(): boolean;
  dispose(): void;
}

export interface CharacterLibrary {
  create(spec: CharacterSpec): Character;
  /** Gets people ready who weren't in the rosters: their saved looks, if any, and their faces. */
  welcome(people: readonly { id: string; look?: PlayerLook }[]): Promise<void>;
  /** Change caps, gloves and gear without rebuilding the body. */
  dispose(): void;
}

/** People are named by their stable `CharacterSpec` ids. */
export interface TeamRoster {
  everyone: readonly string[];
  /** Of those, the relievers, who are out of sight until they are called. */
  bullpen?: readonly string[];
  /** Needed for the first picture. */
  playing: readonly string[];
  /** Saved with the players. The others get a look that differs from these. */
  looks?: Readonly<Record<string, PlayerLook>>;
}

/** A team's logos as SVG. One that is missing isn't worn. */
export interface TeamDrawings {
  /** Worn on the left sleeve. */
  mascot?: string;
  /** Worn on the front of caps and batting helmets, in place of a plain letter. */
  letter?: string;
  /** Worn on the front of the jersey, in place of the abbreviation. */
  chest?: { picture: string; size: ChestLogoSize };
}
/** A small logo sits over the heart; a big one fills the front. */
export type ChestLogoSize = "small" | "big";

/** Draws a team's logos in the colors it wears on the field. Null for a team that wears none. */
export type DrawLogos = (
  look: Pick<TeamLook, "logo" | "primary" | "secondary" | "home">,
) => Promise<TeamDrawings | null>;

/** Draws the logo that a team paints on its field, as a square SVG. Null for a team without one. */
export type DrawFieldLogo = (
  look: Pick<TeamLook, "logo" | "primary" | "secondary">,
) => Promise<string | null>;

export type LoadCharacterLibrary = (options: {
  /** Lets teammates get different faces, and only the faces of this game be fetched. */
  rosters?: readonly TeamRoster[];
  quality: QualityLevel;
  baseUrl: string;
  /** Fetch only these faces, for a picture of a few known people. */
  faces?: readonly string[];
  onProgress?: (fraction: number) => void;
  /** Without it nobody wears a team's logo, only its letters. */
  drawLogos?: DrawLogos;
  /** Called when a team's logo appears on its uniforms, a moment after the first player. */
  onLogo?: () => void;
  signal?: AbortSignal;
}) => Promise<CharacterLibrary>;

/** What the stands need to clap and sing along. Its clock stops while the broadcast is paused. */
export interface CrowdMusic {
  /** Seconds from now until the music starts, after any announcement. */
  startsIn: number;
  /** When hands come together, in seconds from the start of the music. */
  claps: readonly number[];
  /** How long the music lasts. */
  seconds: number;
  /** The crowd sings this one. */
  sung: boolean;
}

export interface ScoreboardFeed {
  away: string;
  home: string;
  score: readonly [number, number];
  inning: number;
  half: 0 | 1;
  balls: number;
  strikes: number;
  outs: number;
  /** Stable text for this one game, so two games of the same teams get different shows. */
  game?: string;
  /** Set while an old play is shown. Another moment is not what happened next. */
  moment?: number;
  /** How fast the viewer has it played, which decides how long a break lasts. */
  pacing?: Pacing;
  /** Whose joke commercial belongs to the break before this half, if there is one. Set all half long,
   * and at every pacing, so show it only during the break and never in a fast game. */
  commercial?: Sponsor | null;
  /**
   * Which of its three lines is being said, so that picture and words land together: null while the
   * first is still to come. Left out when nobody reads it, and the screen keeps its own time.
   */
  commercialLine?: 0 | 1 | 2 | null;
  /** Missing until a game is on. */
  stats?: BoardStats;
}

/** What the stadium screen says beyond the score. Pairs are [away, home]. */
export interface BoardStats {
  /** Runs by inning, from the first. */
  runs: readonly [readonly number[], readonly number[]];
  hits: readonly [number, number];
  homers: readonly [number, number];
  /** Strikeouts by each side's pitchers. */
  strikeouts: readonly [number, number];
  /** `today` reads "2-for-3, HR, 2 RBI", or null before a first completed turn at bat. */
  batter: { id: string; name: string; today: string | null };
  /** Strikeouts are null when a save does not know them. */
  pitcher: { name: string; pitches: number; strikeouts: number | null };
  /** A runner on second or third. */
  scoringPosition: boolean;
  final: boolean;
}

export interface Ballpark {
  /** Per frame. `time` is presentation seconds, so pausing the broadcast pauses the crowd. */
  update(time: number, dt: number, camera: Camera): void;
  /** Crowd response; `favors` decides which supporters celebrate and which deflate. */
  react(reaction: CrowdReaction, intensity: number, favors: 0 | 1 | null): void;
  /**
   * Music the crowd can hear, or null when it stops. Comes before a `stretch` reaction, so that
   * they sing with the organ and not with the announcement. Without it they keep their own time.
   */
  keepTime(music: CrowdMusic | null): void;
  /** Swings the gate of a team's bullpen: 0 is shut, 1 is wide open. */
  openGate(team: 0 | 1, share: number): void;
  /**
   * Turns the board behind the plate to its sign for a half inning, counted from 0. Give it the
   * half of the play on screen, so that a replay has the sign the play had.
   */
  turnSign(half: number): void;
  /** Returns true when the big screen has just asked the home crowd for noise. */
  setScoreboard(feed: ScoreboardFeed): boolean;
  /**
   * Where the ball is, for fans to watch, and where it comes down if that is `soon`, in seconds of
   * the viewer's own clock. Null once nothing is coming, so that nobody goes for a skipped ball.
   */
  watchBall(at: Vec3 | null, soon: { at: Vec3; seconds: number } | null): void;
  /** A picture for a batter's card on the big screen. It is shown only while they are up. */
  setPortrait(playerId: string, picture: CanvasImageSource): void;
  /**
   * Shows this on the big screen while a batter is up, once their card has been seen. Everything
   * else the screen has to say comes first. Null gives the screen back.
   */
  setLivePicture(picture: Texture | null): void;
  /** Whether the big screen has time for a live picture now. Filming at other times is wasted. */
  wantsLivePicture(): boolean;
  /**
   * Swaps in lighter stands for a second camera, whose picture is small. Call what it returns once
   * that picture is drawn, and the viewer's own stands are back as they were.
   */
  film(time: number, camera: Camera): () => void;
  /** Leaves out the fan at this spot and those just in front of it, for someone watching there. */
  keepClear(seat: readonly [number, number, number] | null): void;
  setReducedMotion(reduced: boolean): void;
  dispose(): void;
}

export type CreateBallpark = (options: {
  scene: Scene;
  renderer: WebGLRenderer;
  quality: QualityLevel;
  timeOfDay: TimeOfDay;
  /** [away, home] */
  teams: readonly [TeamLook, TeamLook];
  /** Stable text; seeds signage and crowd variety without the game PRNG. */
  identity: string;
  baseUrl: string;
  /** Without it the home team's letters are painted on the grass in place of its logo. */
  drawFieldLogo?: DrawFieldLogo;
}) => Promise<Ballpark>;
