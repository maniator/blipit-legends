import * as React from "react";

import type { ClassicSound } from "@feat/broadcast/audio/classic/classicSound";
import type { State } from "@feat/gameplay/context/index";
import { usePlayEvents } from "@feat/gameplay/context/index";
import { isSpeechPending } from "@feat/gameplay/utils/announce";
import { appLog } from "@shared/utils/logger";

interface ClassicStadiumSoundOptions {
  /** A game is being shown in the Classic view. */
  active: boolean;
  state: State;
  paused: boolean;
  speed: number;
  managedTeam: 0 | 1 | null;
  /** 0–1 each. With both at 0 nothing is loaded. */
  crowdVolume: number;
  organVolume: number;
  /** The manager is being asked something. */
  deciding: boolean;
}

/** How often to look whether the browser's voice is talking; it doesn't always say when it stops. */
const LISTEN_MS = 200;
/** The stands empty this long after the last out. */
const EMPTIES_MS = 25_000;

/**
 * Organ and crowd for the Classic view, following what the page shows. Returns whether the organ
 * is there, in which case nobody else needs to play the stretch or the fanfare.
 */
export const useClassicStadiumSound = (options: ClassicStadiumSoundOptions): boolean => {
  const { active, state, paused, speed, managedTeam, crowdVolume, organVolume, deciding } = options;
  const { teams, gameInstanceId, gameOver } = state;
  const events = usePlayEvents();
  const [sound, setSound] = React.useState<ClassicSound | null>(null);
  const [empty, setEmpty] = React.useState(false);
  const identity = teams[1];
  const game = `${teams[0]}|${gameInstanceId ?? ""}`;
  const wanted = active && !empty && (crowdVolume > 0 || organVolume > 0);

  React.useEffect(() => {
    if (!gameOver) return setEmpty(false);
    const timer = setTimeout(() => setEmpty(true), EMPTIES_MS);
    return () => clearTimeout(timer);
  }, [gameOver, gameInstanceId]);

  React.useEffect(() => {
    if (!wanted) return;
    let made: ClassicSound | null = null;
    let left = false;
    const unlock = () => made?.unlock();
    import("@feat/broadcast/audio/classic/classicSound")
      .then(({ createClassicSound }) => {
        if (left) return;
        made = createClassicSound({ identity, game });
        window.addEventListener("pointerdown", unlock);
        window.addEventListener("keydown", unlock);
        setSound(made);
      })
      .catch((error) => appLog.warn("Stadium sound could not be loaded:", error));
    return () => {
      left = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      made?.dispose();
      setSound(null);
    };
  }, [wanted, identity, game]);

  // Before anything is played, so that the first sound has the right volume.
  React.useEffect(() => {
    sound?.setVolumes({ crowd: crowdVolume, music: organVolume });
  }, [sound, crowdVolume, organVolume]);
  React.useEffect(() => sound?.setPaused(paused), [sound, paused]);
  React.useEffect(() => sound?.unlock(), [sound]);
  React.useEffect(() => sound?.setScene(state), [sound, state]);

  React.useEffect(() => {
    if (!sound) return;
    const timer = setInterval(() => sound.setTalking(isSpeechPending()), LISTEN_MS);
    return () => clearInterval(timer);
  }, [sound]);

  const heard = React.useRef(0);
  const pace = React.useRef({ speed, managedTeam });
  pace.current = { speed, managedTeam };
  React.useEffect(() => {
    const fresh = events.filter(({ seq }) => seq > heard.current);
    if (!fresh.length) return;
    const first = heard.current === 0;
    heard.current = fresh[fresh.length - 1].seq;
    // Whatever happened before anybody listened is history.
    if (!first || fresh.length === 1) sound?.play(fresh[fresh.length - 1], pace.current);
  }, [events, sound]);

  React.useEffect(() => {
    if (deciding) sound?.hush();
  }, [sound, deciding]);

  return sound !== null && speed > 0;
};
