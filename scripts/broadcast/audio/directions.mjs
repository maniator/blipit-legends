/**
 * How the voices people hear up close perform their lines. cast.mjs invents each person; here the
 * same person is directed one line at a time, because a person reading a list sounds like a
 * machine. Stretched words are spelled stretched,
 * where the model can still say them, and dots are silences.
 *
 * `take` is the reading that was chosen; perform.py makes several.
 */
import { PA_SESSION, UMPIRE_SESSIONS, VENDORS } from "./cast.mjs";

const perform = (like, style, text, take = 0) => ({ like, style, text, take });

/** The clip in which each person is heard for the first time. */
const pa = { ...PA_SESSION, pick: "pregame" };
const plate = { ...UMPIRE_SESSIONS[0], pick: "strike_2" };
const bases = { ...UMPIRE_SESSIONS[2], pick: "out_1" };
const seller = (i) => ({ clips: ["cry"], line: VENDORS[i], pick: "cry" });

const STATELY =
  "slow, theatrical ballpark public address announcer, stretching the important words, long dramatic pauses, voice rising then falling";
const FOND =
  "warm, fond and unhurried old ballpark announcer, smiling, long pauses, voice settling low at the end";
const BELLOW =
  "baseball umpire bellowing the call, one long stretched word that punches hard at the end";
const HOLLER =
  "ballpark vendor hollering up the aisle, sing-song, long drawn-out vowels, sliding pitch";

/** Clip name → performance. */
export const PERFORMANCES = {
  pa_pregame: perform(
    pa,
    STATELY,
    "Good evening, everybody... ... and welcome... to the baaallpark! ... ... It's time... for baseball!",
    1,
  ),
  pa_stretch: perform(
    pa,
    STATELY,
    "Laaadies and gentlemen... ... please... riiise... ... for the seventh inning... ... streeetch!",
  ),
  pa_pitching_change: perform(
    pa,
    STATELY,
    "Your attention, please. ... ... There is... a pitching change.",
  ),
  pa_postgame: perform(
    pa,
    FOND,
    "Thank you... for joining us today. ... ... Please, drive home safely... ... and come back soon.",
    1,
  ),
  ump_strikeout_1: perform(plate, BELLOW, "Steeerike... threeeee!"),
  ump_strikeout_2: perform(
    plate,
    "baseball umpire, a long growling wind-up, a beat of silence, then an explosive shout",
    "Steeerike three! ... You're out!",
  ),
  ump_strike_1: perform(plate, BELLOW, "Steeeerike!"),
  ump_strike_2: perform(plate, BELLOW, "That's a steeerike!"),
  ump_strike_3: perform(plate, "baseball umpire, quick, sharp and loud", "Strike!", 1),
  ump_ball_1: perform(
    plate,
    "baseball umpire, quiet, bored, low and short, voice dropping",
    "Ball.",
  ),
  ump_ball_2: perform(
    plate,
    "baseball umpire, casual, muttering, voice dropping at the end",
    "Nope... that's a ball.",
    1,
  ),
  ump_ball_3: perform(plate, "baseball umpire, calm and drawn out, voice dropping", "Baaall."),
  ump_foul_1: perform(plate, "baseball umpire, loud, stretched shout", "Foul!"),
  ump_foul_2: perform(plate, "baseball umpire, loud, quick then stretched", "Foul baaall!"),
  ump_play_ball_1: perform(
    plate,
    "baseball umpire, proud, stretched out shout to the whole park",
    "Plaaay... baaall!",
  ),
  ump_out_1: perform(bases, "baseball umpire, sudden explosive shout", "He's out!"),
  ump_out_2: perform(bases, "baseball umpire, long growling shout", "Out! He's out!"),
  ump_out_3: perform(bases, "baseball umpire, quick, emphatic shout", "You're out!"),
  ump_safe_1: perform(bases, "baseball umpire, long loud shout", "Safe!"),
  ump_safe_2: perform(bases, "baseball umpire, urgent shout, last word stretched", "He's safe!", 1),
  ump_safe_3: perform(
    bases,
    "baseball umpire, urgent, speeding up, then stretched",
    "Safe! Safe! He's safe!",
  ),
  vendor_1: perform(seller(0), HOLLER, "Peeeeanuts! ... ... Heeey, get your peeeanuts here!", 1),
  vendor_2: perform(seller(1), HOLLER, "Hot dooogs! ... ... Hot dogs heeere!"),
  vendor_3: perform(seller(2), HOLLER, "Lemonaaade! ... ... Ice cold lemonade, right heeere!"),
  vendor_4: perform(seller(3), HOLLER, "Popcorn! ... ... Hey, fresh popcorn, get it hot!"),
};
