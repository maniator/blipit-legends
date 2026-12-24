import type { Body } from "./bodies";
import type { FaceLook } from "./faces";

/** The color of something that some match to their club, whichever that is. */
export type KitShade = "club" | "black" | "light";

/** What a player chooses to wear and carry. Colors are "#rrggbb". */
export interface PlayerKit {
  highSocks: boolean;
  longSleeves: boolean;
  battingGloves: boolean;
  battingGloveShade: KitShade;
  shoeShade: KitShade;
  gloveColor: string;
  batColor: string;
}

/**
 * Everything about how a player looks. It is drawn once, saved with the player, and stays the same
 * whatever team they are on and however their ratings change.
 */
export interface PlayerLook extends FaceLook, Body, PlayerKit {
  /** Height was explicitly chosen for gameplay rather than generated for appearance. */
  heightForGame?: boolean;
  /** Measured weight in kilograms, absent for players without a chosen weight. */
  weightKg?: number;
}

/** Batting statistics for a custom team player. */
export interface TeamPlayerBatting {
  contact: number;
  power: number;
  speed: number;
  /** Stamina (0–100). Drives per-game batter fatigue: higher values reduce contact/power penalties as plate appearances accumulate. */
  stamina: number;
  /** Fielding (0–100): range, catching, dives and errors. Absent until someone sets it. */
  fielding?: number;
}

/** Pitching statistics for a custom team pitcher. */
export interface TeamPlayerPitching {
  velocity: number;
  control: number;
  movement: number;
  /** Stamina (0–100). Higher values keep pitchers effective for longer before fatigue sets in. */
  stamina: number;
  /** Fielding (0–100): range, catching, dives and errors. Absent until someone sets it. */
  fielding?: number;
}

/** A single player on a custom team roster. */
interface TeamPlayerBase {
  /** Stable ID within the team. */
  id: string;
  name: string;
  position: string;
  handedness: "R" | "L" | "S";
  isBenchEligible?: boolean;
  isPitcherEligible?: boolean;
  jerseyNumber?: number | null;
  /** Face, body and kit. Saving gives one to whoever has none, and never changes it. */
  look?: PlayerLook;
  /**
   * Pitcher role eligibility: SP = starter only, RP = reliever only, SP/RP = both (swingman).
   * Only meaningful for pitchers (role === "pitcher").
   * Absent on older saves — backfill as "SP" for index 0, "RP" for others when needed.
   */
  pitchingRole?: "SP" | "RP" | "SP/RP";
  /**
   * Persistent FNV-1a content fingerprint stored in the DB.
   * Covers the player's identity fields: `name`, `role`, and the full
   * `batting`/`pitching` blocks. Note: stamina lives inside batting/pitching
   * and so is included in the fingerprint, even though stamina is mutable
   * after player creation — editing stamina therefore re-keys the fingerprint.
   * Used for global duplicate detection across all teams in the local install.
   * Computed by `buildPlayerSig` in `fingerprints.ts` and stored by
   * `sanitizePlayer` in `checkRoster.ts`. Absent on documents created
   * before schema v2 — backfilled by the v1→v2 migration strategy in `db.ts`.
   */
  fingerprint?: string;
  /**
   * FNV-1a integrity signature covering the player's identity fields:
   * `name`, `role`, and the full `batting`/`pitching` blocks (stamina
   * included). Editable fields outside those blocks (`position`,
   * `handedness`, `jerseyNumber`, `look`, `pitchingRole`) and local IDs are
   * intentionally excluded so the sig remains valid after position edits,
   * team moves, or ID remapping. Present only in export bundles; stripped
   * before DB storage.
   */
  sig?: string;
}

export interface TeamBatterPlayer extends TeamPlayerBase {
  role: "batter";
  /** Throwing hand, independent of batting handedness. Absent means automatic. */
  throwingHand?: "L" | "R";
  batting: TeamPlayerBatting;
  pitching?: never;
  pitchingRole?: never;
}

export interface TeamPitcherPlayer extends TeamPlayerBase {
  role: "pitcher";
  batting?: never;
  pitching: TeamPlayerPitching;
  pitchingRole?: "SP" | "RP" | "SP/RP";
}

export type TeamPlayer = TeamBatterPlayer | TeamPitcherPlayer;

/** Roster embedded in a custom team document. */
export interface TeamRoster {
  schemaVersion: number;
  lineup: TeamPlayer[];
  bench?: TeamPlayer[];
  pitchers: TeamPlayer[];
}

/** The two colors a team wears, as lowercase "#rrggbb". */
export interface TeamColors {
  /** Cap and road jersey. */
  primary: string;
  /** Lettering and trim. */
  secondary: string;
}

/** What a player picked for the team's logo. The rest comes from the team's name, id and colors. */
export interface TeamLogoChoice {
  /** Id of the picked mascot, such as "fox". Absent while the team's name decides. */
  mascot?: string;
  /** Set when the players wear plain caps and sleeves in 3D. */
  hiddenOnUniforms?: true;
}

/** The hat logo is the decorated letter on the team's caps; the short name, its abbreviation. */
export type JerseyFront = "hatLogo" | "shortName" | "smallMascot" | "bigMascot";
/** Where the club's color runs along the seams; "front" is down both sides of the buttons. */
export type JerseyStripes = "front" | "sleeves" | "frontAndSleeves" | "pinstripes" | "none";
/** What a player picked for the team's jerseys. Anything missing is automatic. */
export interface TeamJersey {
  front?: JerseyFront;
  stripes?: JerseyStripes;
}

/** Freeform metadata on a custom team document. */
export interface CustomTeamMetadata {
  notes?: string;
  tags?: string[];
  archived?: boolean;
}

/**
 * v1 persisted team record — metadata/identity only.
 * Does NOT store an authoritative embedded roster.
 * Players belong to teams via PlayerRecord.teamId.
 */
export interface TeamRecord {
  id: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  name: string;
  /** Lowercase version of name — stored for O(1) indexed dedup lookup. */
  nameLowercase: string;
  /** 2–3 char compact label for line score / scoreboard contexts. */
  abbreviation?: string;
  nickname?: string;
  city?: string;
  slug?: string;
  /** Absent on teams that never got any saved: read them through `teamColorsOf`. */
  colors?: TeamColors;
  /** Absent while nothing about the logo was changed. */
  logo?: TeamLogoChoice;
  /** Absent while nothing about the jersey was picked. */
  jersey?: TeamJersey;
  metadata: CustomTeamMetadata;
  /** Optional future hint for stat generation (e.g. "balanced", "power"). */
  statsProfile?: string;
  /** FNV-1a fingerprint of name+abbreviation+id — used for duplicate detection on import. */
  fingerprint?: string;
  /** Active season IDs this team is currently participating in. */
  activeLeagueIds?: string[];
  /**
   * Present on autogenerated teams; null on manually-created teams.
   * Records the generation parameters so the team can be regenerated or identified as autogen.
   */
  autogen?: { version: number; theme: string; parity: string; baseSeed: string } | null;
}

/**
 * v1 persisted player record.
 * `id` is a stable global player ID (e.g. "pl_<fnv1a(id)>") — NOT team-scoped.
 * Moving a player between teams updates `teamId` without changing player identity.
 */
interface PlayerRecordBase {
  /**
   * Stable global player ID — e.g. the player's `globalPlayerId`.
   * Primary key. NOT team-scoped or composite.
   * This IS the globalPlayerId: no separate globalPlayerId field needed.
   */
  id: string;
  /**
   * FK → TeamRecord.id. Use FREE_AGENT_TEAM_ID for players not assigned to any user team.
   */
  teamId: string;
  section: "lineup" | "bench" | "pitchers";
  /** Zero-based position within the section — used for ordering when assembling the roster. */
  orderIndex: number;
  name: string;
  position: string;
  handedness: "R" | "L" | "S";
  isBenchEligible?: boolean;
  isPitcherEligible?: boolean;
  jerseyNumber?: number | null;
  /** Face, body and kit. Saving gives one to whoever has none, and never changes it. */
  look?: PlayerLook;
  /** Persistent FNV-1a content fingerprint covering immutable identity fields. */
  fingerprint?: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: number;
}

export interface BatterPlayerRecord extends PlayerRecordBase {
  role: "batter";
  throwingHand?: "L" | "R";
  batting: TeamPlayerBatting;
  pitching?: never;
  pitchingRole?: never;
}

export interface PitcherPlayerRecord extends PlayerRecordBase {
  role: "pitcher";
  throwingHand?: never;
  batting?: never;
  pitching: TeamPlayerPitching;
  pitchingRole?: "SP" | "RP" | "SP/RP";
}

export type PlayerRecord = BatterPlayerRecord | PitcherPlayerRecord;

/** View type: TeamRecord with an assembled roster attached. Not a stored document.
 *  Returned by `populateRoster` and used throughout the adapter/component layer.
 */
export interface TeamWithRoster extends TeamRecord {
  roster: TeamRoster;
}

/** Input shape for creating a new custom team. */
export interface CreateCustomTeamInput {
  name: string;
  /** 2–3 char compact label for compact UI contexts. */
  abbreviation?: string;
  nickname?: string;
  city?: string;
  slug?: string;
  colors?: TeamColors;
  logo?: TeamLogoChoice;
  jersey?: TeamJersey;
  roster: {
    lineup: TeamPlayer[];
    bench?: TeamPlayer[];
    pitchers?: TeamPlayer[];
  };
  metadata?: {
    notes?: string;
    tags?: string[];
    archived?: boolean;
  };
  statsProfile?: string;
  autogen?: { version: number; theme: string; parity: string; baseSeed: string } | null;
}

/** Input shape for updating an existing custom team (all fields optional). */
export interface UpdateCustomTeamInput {
  name?: string;
  /** 2–3 char compact label for compact UI contexts. */
  abbreviation?: string;
  nickname?: string;
  city?: string;
  slug?: string;
  colors?: TeamColors;
  /** Null goes back to the mascot from the name, worn on uniforms. */
  logo?: TeamLogoChoice | null;
  /** Null goes back to the automatic jersey. */
  jersey?: TeamJersey | null;
  roster?: {
    lineup?: TeamPlayer[];
    bench?: TeamPlayer[];
    pitchers?: TeamPlayer[];
  };
  metadata?: Partial<CustomTeamMetadata>;
  statsProfile?: string;
  autogen?: { version: number; theme: string; parity: string; baseSeed: string } | null;
}
