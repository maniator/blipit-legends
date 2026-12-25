import type { FieldPosition } from "./field";
import { fieldDirection, isOutfielder, isWarningTrack } from "./field";
import type { PlayResult } from "./resolveBallInPlay";

/** Finishes "Grounder to ...". */
const TOWARD: Record<FieldPosition, string> = {
  P: "the mound",
  C: "the catcher",
  "1B": "first",
  "2B": "second",
  "3B": "third",
  SS: "short",
  LF: "left",
  CF: "center",
  RF: "right",
};

const POSITION_NAMES: Record<FieldPosition, string> = {
  P: "The pitcher",
  C: "The catcher",
  "1B": "The first baseman",
  "2B": "The second baseman",
  "3B": "The third baseman",
  SS: "The shortstop",
  LF: "The left fielder",
  CF: "The center fielder",
  RF: "The right fielder",
};

const HIT_WORDS: Record<number, string> = { 1: "single", 2: "double", 3: "triple" };

const BASE_NAMES: Record<number, string> = { 1: "first", 2: "second", 3: "third", 4: "home" };

const midSentence = (name: string): string =>
  name.startsWith("The ") ? `the ${name.slice(4)}` : name;

/** What kind of ball it was, for example "Line drive". */
const ballWord = ({ launch, flight, fielded }: PlayResult): string => {
  // A low liner that an infielder picks up has bounced, so nobody would call it a line drive.
  const bounced = fielded && !fielded.caught && !isOutfielder(fielded.fielder.position);
  if (!fielded?.caught && launch.launchAngle < (bounced ? 24 : 7))
    return launch.exitVelocityMph > 90 ? "Hard grounder" : "Grounder";
  if (launch.launchAngle < 24) return "Line drive";
  if (launch.launchAngle >= 50) return "Pop-up";
  return flight.distance > 320 ? "Deep fly ball" : "Fly ball";
};

/** Tag-ups on a fly out. A run is announced on its own line. */
const tagUpLines = ({ moves, isSacFly }: PlayResult): string[] => {
  const takesThird = moves.some((m) => m.from === 2 && m.to === 3);
  if (isSacFly) return [`Sacrifice fly.${takesThird ? " The other runner takes third." : ""}`];
  return takesThird ? ["The runner tags and takes third."] : [];
};

/** A runner who took two bases on a single. A run is announced on its own line. */
const extraBaseLines = ({ moves }: PlayResult, batterBases: number): string[] =>
  batterBases === 1 && moves.some((m) => m.from === 1 && m.to === 3)
    ? ["The runner goes first to third."]
    : [];

/**
 * The call for one ball in play: a single short line, plus a second one for an
 * error or a runner's extra base. It is read aloud and paces the game, so routine plays stay plain.
 *
 * @param nameOf Display name of a fielder, or undefined to use the position.
 */
export const describePlay = (
  play: PlayResult,
  nameOf: (playerId: string) => string | undefined,
): string[] => {
  const { outcome, fielded, launch, flight, playSeed } = play;
  const direction = fieldDirection(launch.angle);
  const pick = (options: string[]): string => options[playSeed % options.length];

  if (outcome === "home_run" || !fielded) {
    return [`Deep to ${direction}... that ball is gone! Home run!`];
  }

  const { fielder, effort, missedDive } = fielded;
  const who = nameOf(fielder.playerId) ?? POSITION_NAMES[fielder.position];
  const to = TOWARD[fielder.position];
  const ball = ballWord(play);
  const dive = effort === "dive";

  if (play.error && outcome === "reached_on_error") {
    const mistake = {
      bobble: `${ball} to ${to}. ${who} can't handle it!`,
      throw: `${ball} to ${to}. ${who} throws it away!`,
      drop: `${ball} to ${to}. ${who} drops it!`,
    }[play.error.kind];
    return [mistake, `Error on ${midSentence(who)}. The batter is safe.`];
  }

  switch (outcome) {
    case "fly_out": {
      const tagUp = tagUpLines(play);
      if (play.infieldFly) return ["Pop-up on the infield. Infield fly rule, the batter is out."];
      if (dive) return [`${ball} to ${to}. ${who} dives... and makes the catch!`, ...tagUp];
      if (effort === "leap") return [`${ball} to ${to}. ${who} leaps and grabs it!`, ...tagUp];
      if (effort === "running")
        return [`${ball} to ${to}. ${who} makes the catch on the run.`, ...tagUp];
      if (isWarningTrack(launch.angle, flight.distance)) {
        return [`${ball} to ${to}. ${who} hauls it in at the warning track.`, ...tagUp];
      }
      return [
        pick([
          `${ball} to ${to}. ${who} has it.`,
          `${ball} to ${to}, caught by ${midSentence(who)}.`,
          `${ball} to ${to}. ${who} puts it away.`,
        ]),
        ...tagUp,
      ];
    }
    case "ground_out":
      if (dive) return [`Diving stop by ${midSentence(who)}! The throw... out at first!`];
      if (fielder.position === "1B") {
        return [`${ball} to first. ${who} takes care of it, out at first.`];
      }
      return [
        pick([
          `${ball} to ${to}. ${who} throws, out at first.`,
          `${ball} to ${to}, out at first.`,
          `${ball} to ${to}. ${who} makes the play, out at first.`,
        ]),
      ];
    case "double_play":
      return [
        dive
          ? `Diving stop by ${midSentence(who)}! They turn the double play!`
          : `${ball} to ${to}. ${who} starts it... double play!`,
      ];
    case "fielders_choice":
      return [
        `${ball} to ${to}. ${who} gets the runner at ${BASE_NAMES[play.plays[0]?.base ?? 2]}, fielder's choice.`,
      ];
    default:
      break;
  }

  const batterMove = play.moves[play.moves.length - 1];
  const bases = play.error ? Number(batterMove.to) - 1 : Number(batterMove.to);
  const lines: string[] = [];
  if (bases >= 4) {
    lines.push(`Deep to ${direction}, still rolling... inside-the-park home run!`);
  } else if (play.groundRule) {
    lines.push(`Deep to ${direction}, it hops the wall. Ground-rule double.`);
  } else if (missedDive) {
    const diver = nameOf(missedDive.playerId) ?? POSITION_NAMES[missedDive.position];
    lines.push(`${ball}! ${diver} dives, but it gets past him. That's a ${HIT_WORDS[bases]}.`);
  } else if (fielded.fielder.position.endsWith("F")) {
    if (flight.hitsWall) {
      lines.push(`Deep to ${direction}, off the wall! That's a ${HIT_WORDS[bases]}.`);
    } else if (launch.launchAngle < 7) {
      lines.push(`${ball} gets through to ${to}. Base hit!`);
    } else if (bases === 1) {
      lines.push(
        pick([
          `${ball} drops in ${to} field. Base hit!`,
          `${ball} to ${direction}, that's a single.`,
        ]),
      );
    } else {
      lines.push(`${ball} to ${direction}, and it gets down. That's a ${HIT_WORDS[bases]}!`);
    }
  } else if (dive) {
    lines.push(`Diving stop by ${midSentence(who)}, but the batter beats it out. Infield single!`);
  } else if (launch.launchAngle >= 24) {
    lines.push(`${ball} drops in near ${to}. Base hit!`);
  } else {
    lines.push(
      play.plays.length > 0 && play.plays[0].margin > -0.5
        ? `${ball} to ${to}. ${who}'s throw is late. Infield single!`
        : `${ball} to ${to}, and there's no play. Infield single!`,
    );
  }
  if (!play.error) lines.push(...extraBaseLines(play, bases));
  if (play.error) {
    const whoMoves = play.moves.length > 1 ? "everyone moves up" : "the batter takes another base";
    lines.push(`${who} misplays it! Error, and ${whoMoves}.`);
  }
  return lines;
};
