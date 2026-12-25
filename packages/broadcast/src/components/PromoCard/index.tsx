import * as React from "react";

import type { BoothLine } from "../../booth/types";
import type { TvShow } from "../../booth/writer/phrases/promos";
import { showPromotedBy } from "../../booth/writer/promos";
import { estimateSeconds } from "../../booth/writer/words";
import { DRAWING, DRAWINGS } from "./drawings";
import { Airs, Card, Picture, Title, Words } from "./styles";

type Props = {
  /** What the announcers are saying. The card comes with a promo, and goes when it is over. */
  caption: BoothLine | null;
  paused: boolean;
  reducedMotion: boolean;
};

/** Seconds until Walt has said when it is on and gets to its name. */
const untilNamed = ({ title, lines: [read] }: TvShow): number =>
  estimateSeconds(read.slice(0, read.indexOf(title)));

/** The show that the announcers talk about, in the corner of the picture as on real television. */
const PromoCard: React.FunctionComponent<Props> = ({ caption, paused, reducedMotion }) => {
  const promoted = caption && showPromotedBy(caption.text);
  const [shown, setShown] = React.useState<{ show: TvShow; hasArrived: boolean } | null>(null);
  if (promoted && promoted !== shown?.show) setShown({ show: promoted, hasArrived: false });
  // Cut off before the name, there is nothing to take away.
  else if (!promoted && shown && !shown.hasArrived) setShown(null);
  if (!shown) return null;

  const { show } = shown;
  const Drawing = DRAWINGS[show.id];
  const isNamed = caption?.text !== show.lines[0];
  return (
    <Card
      $after={reducedMotion ? null : isNamed ? 0 : untilNamed(show)}
      $leaving={!promoted}
      $paused={paused}
      onAnimationStart={() => setShown({ show, hasArrived: true })}
      onAnimationEnd={() => !promoted && setShown(null)}
      data-testid="promo-card"
    >
      <Picture viewBox={`0 0 ${DRAWING.width} ${DRAWING.height}`} aria-hidden="true">
        <Drawing />
      </Picture>
      <Words>
        <Title>{show.title}</Title>
        <Airs>{show.airs}</Airs>
      </Words>
    </Card>
  );
};

export default PromoCard;
