import * as React from "react";

import { HeadingRow } from "@feat/gameplay/components/Announcements/styles";
import { useGameContext } from "@feat/gameplay/context/index";
import { PitchNotesContext } from "@feat/gameplay/context/newEngine";
import { isEngineTrial } from "@feat/gameplay/engineAdapter/switch";

import { ACROSS, describePitch, UP } from "./describe";
import { Card, Crossed, Quiet, Seen, Zone } from "./styles";

/** All in inches. The picture reaches this far from the middle; wilder pitches sit at its edge. */
const REACH = { x: 26, y: 32 };
const BALL = 1.5;
const RING = 2.5;

const placed = ({ x, y }: { x: number; y: number }) => {
  const within = (value: number, reach: number) =>
    Math.max(RING - reach, Math.min(reach - RING, value));
  // On a page, down is the positive way.
  return { cx: within(x * ACROSS, REACH.x), cy: -within(y * UP, REACH.y) };
};

/** What the batter saw, how they swung and what came of it. Only while the engine is tried out. */
const PitchNoteCard: React.FunctionComponent = () => {
  const notes = React.useContext(PitchNotesContext);
  const { pitchKey } = useGameContext();
  const [shown] = React.useState(isEngineTrial);
  // The 3D picture is some time behind the game: only what it has shown may be told.
  const note = notes.findLast((one) => one.pitchKey < pitchKey);
  if (!shown || !note) return null;

  const { looked, swung, end } = describePitch(note);
  return (
    <section aria-label="The last pitch" data-testid="pitch-note">
      <HeadingRow>
        <span>Last pitch</span>
      </HeadingRow>
      <Card>
        <Zone
          viewBox={`${-REACH.x} ${-REACH.y} ${2 * REACH.x} ${2 * REACH.y}`}
          role="img"
          aria-label="The strike zone from behind the plate. The dashed ring is where the batter saw the pitch, the dot is where it crossed."
        >
          <rect x={-ACROSS} y={-UP} width={2 * ACROSS} height={2 * UP} />
          <Seen {...placed(note.seen)} r={RING} />
          <Crossed {...placed(note.crossed)} r={BALL} />
        </Zone>
        <div>
          <p>
            <strong>
              {note.batter}: {note.pitch}, {note.milesPerHour} mph
            </strong>
          </p>
          <p>{looked}</p>
          <p>{swung}</p>
          <p>
            <strong>{end}</strong>
          </p>
          <Quiet>Dashed ring: what the batter saw and swung at. Dot: the pitch.</Quiet>
        </div>
      </Card>
    </section>
  );
};

export default PitchNoteCard;
