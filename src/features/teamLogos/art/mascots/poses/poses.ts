import { catcher, pitcher, slugger } from "./ballplayers";
import { bouncer, hopper, launcher } from "./jumps";
import { scooter, zoomer } from "./races";
import { juggler, twirler, whistler, wiggler } from "./shows";
import { nibbler, paddler, stomper } from "./snackAndStomp";
import type { Pose } from "./types";

interface PoseEntry {
  /** Name words that call for this pose, singular and in lower case. */
  words: readonly string[];
  pose: Pose;
}

export const POSES: Readonly<Record<string, PoseEntry>> = {
  bouncer: { words: ["bouncer", "dribbler"], pose: bouncer },
  catcher: { words: ["catcher", "grabber"], pose: catcher },
  hopper: { words: ["hopper", "jumper", "leaper", "hopscotch"], pose: hopper },
  juggler: { words: ["juggler", "tosser", "flipper", "thrower", "clown"], pose: juggler },
  launcher: { words: ["launcher", "flyer", "lifter"], pose: launcher },
  nibbler: {
    words: ["nibbler", "muncher", "chomper", "biter", "eater", "cruncher", "gobbler"],
    pose: nibbler,
  },
  paddler: { words: ["paddler", "rower", "rafter", "canoer"], pose: paddler },
  pitcher: { words: ["hurler", "pitcher"], pose: pitcher },
  scooter: { words: ["scooter", "skater", "biker", "rider", "roller", "cruiser"], pose: scooter },
  slugger: { words: ["slugger", "hitter", "batter", "swinger"], pose: slugger },
  stomper: {
    words: ["stomper", "kicker", "masher", "smasher", "stamper", "basher"],
    pose: stomper,
  },
  twirler: { words: ["twirller", "twirler", "spinner", "dancer", "whirler"], pose: twirler },
  whistler: { words: ["whistler", "singer", "crooner", "hummer", "yodeler"], pose: whistler },
  wiggler: {
    words: ["wiggler", "jiggler", "shaker", "wobbler", "squirmer", "waddler"],
    pose: wiggler,
  },
  zoomer: {
    words: ["zoomer", "racer", "runner", "dasher", "sprinter", "speeder", "roadrunner", "chaser"],
    pose: zoomer,
  },
};
