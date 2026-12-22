import type { FieldPosition } from "./field";
import { fieldDirection, isWarningTrack } from "./field";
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

const midSentence = (name: string): string =>
  name.startsWith("The ") ? `the ${name.slice(4)}` : name;

/** What kind of ball it was, for example "Line drive". */
const ballWord = ({ launch, flight, fielded }: PlayResult): string => {
  if (launch.launchAngle < 7 && !fielded?.caught)
    return launch.exitVelocityMph > 90 ? "Hard grounder" : "Grounder";
  if (launch.launchAngle < 24) return "Line drive";
  if (launch.launchAngle >= 50) return "Pop-up";
  return flight.distance > 320 ? "Deep fly ball" : "Fly ball";
};

/**
 * The call for one ball in play: a single short line, plus a second one for an
 * error. It is read aloud and paces the game, so routine plays stay plain.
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
    case "fly_out":
      if (play.infieldFly) return ["Pop-up on the infield. Infield fly rule, the batter is out."];
      if (dive) return [`${ball} to ${to}. ${who} dives... and makes the catch!`];
      if (effort === "leap") return [`${ball} to ${to}. ${who} leaps and grabs it!`];
      if (effort === "running") return [`${ball} to ${to}. ${who} makes the catch on the run.`];
      if (isWarningTrack(launch.angle, flight.distance)) {
        return [`${ball} to ${to}. ${who} hauls it in at the warning track.`];
      }
      return [
        pick([
          `${ball} to ${to}. ${who} has it.`,
          `${ball} to ${to}, caught by ${midSentence(who)}.`,
          `${ball} to ${to}. ${who} puts it away.`,
        ]),
      ];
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
      return [`${ball} to ${to}. ${who} gets the lead runner, fielder's choice.`];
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
    lines.push(`${ball}! ${diver} dives and misses. That's a ${HIT_WORDS[bases]}.`);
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
  } else {
    lines.push(
      play.plays.length > 0 && play.plays[0].margin > -0.5
        ? `${ball} to ${to}. ${who}'s throw is late. Infield single!`
        : `${ball} to ${to}, and there's no play. Infield single!`,
    );
  }
  if (play.error) lines.push(`${who} misplays it! Error, and everyone moves up.`);
  return lines;
};
