import * as React from "react";

import type { DirectorSnapshot } from "@feat/broadcast/director/Director";
import type { TeamLook } from "@feat/broadcast/renderer/types";

import { inkOn } from "../teamInk";
import { Band, Curtain } from "./styles";

type Props = {
  show: Pick<DirectorSnapshot, "replayComing" | "clip">;
  /** Whose ballpark, and so whose colors. */
  home: TeamLook;
};

/** The picture is about to change between live and an automatic replay, or just has. */
const coversCut = ({ replayComing, clip }: Props["show"]): boolean =>
  replayComing ||
  (clip?.kind === "auto" &&
    ((clip.index === 0 && clip.cover === "closed") ||
      (clip.index === clip.count - 1 && clip.cover === "closing")));

/** A band in the home team's colors that sweeps across the picture around a replay. */
const ReplayWipe: React.FunctionComponent<Props> = ({ show, home }) => {
  const covering = coversCut(show);
  const [leaving, setLeaving] = React.useState(false);
  const covered = React.useRef(false);
  React.useEffect(() => {
    if (covered.current && !covering) setLeaving(true);
    if (covering) setLeaving(false);
    covered.current = covering;
  }, [covering]);

  if (!covering && !leaving && !covered.current) return null;
  return (
    <Curtain aria-hidden="true" data-testid="replay-wipe">
      <Band
        $color={home.primary}
        $edge={home.secondary}
        $ink={inkOn(home.primary)}
        $leaving={!covering}
        onAnimationEnd={() => {
          if (covering) return;
          setLeaving(false);
        }}
      >
        {home.abbreviation}
      </Band>
    </Curtain>
  );
};

export default ReplayWipe;
