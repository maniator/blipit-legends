import * as React from "react";

import type { DirectorSnapshot } from "@feat/broadcast/director/Director";

import { Band, Curtain, Logo } from "./styles";

const LOGO = "/images/logo-mark.svg";

type Props = {
  show: Pick<DirectorSnapshot, "replayComing" | "clip">;
};

/** The picture is about to change to or from a replay, or to another highlight, or just has. */
const coversCut = ({ replayComing, clip }: Props["show"]): boolean =>
  replayComing ||
  (clip?.kind === "highlights" && clip.cover !== "open") ||
  (clip?.kind === "auto" &&
    ((clip.index === 0 && clip.cover === "closed") ||
      (clip.index === clip.count - 1 && clip.cover === "closing")));

/** The channel's logo on a band that sweeps across the picture around a replay or highlight. */
const ReplayWipe: React.FunctionComponent<Props> = ({ show }) => {
  const covering = coversCut(show);
  const [leaving, setLeaving] = React.useState(false);
  const covered = React.useRef(false);
  React.useEffect(() => {
    if (covered.current && !covering) setLeaving(true);
    if (covering) setLeaving(false);
    covered.current = covering;
  }, [covering]);

  // The band is on the picture for half a second, so its logo has to be here before it is.
  React.useEffect(() => {
    new Image().src = LOGO;
  }, []);

  if (!covering && !leaving && !covered.current) return null;
  return (
    <Curtain aria-hidden="true" data-testid="replay-wipe">
      <Band
        $leaving={!covering}
        // The picture has changed already, so the band must be there, not on its way.
        $there={show.clip?.cover === "closed"}
        onAnimationEnd={() => {
          if (covering) return;
          setLeaving(false);
        }}
      >
        <Logo src={LOGO} alt="" />
      </Band>
    </Curtain>
  );
};

export default ReplayWipe;
