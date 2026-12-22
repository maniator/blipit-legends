import * as React from "react";

import { HeadingRow } from "@feat/gameplay/components/Announcements/styles";
import { useGameContext } from "@feat/gameplay/context/index";
import { PitchNotesContext } from "@feat/gameplay/context/newEngine";
import { isEngineTrial } from "@feat/gameplay/engineAdapter/switch";

import { describePitch } from "./describe";
import { Card, Crossed, Quiet, Seen, Zone } from "./styles";

/** How far from the middle the picture reaches, in strike zones. Wilder pitches sit at its edge. */
const REACH = { x: 2.2, y: 2.5 };
const BALL = 0.17;

const placed = ({ x, y }: { x: number; y: number }) => {
  const within = (value: number, reach: number) =>
    Math.max(-reach + BALL, Math.min(reach - BALL, value));
  // On a page, down is the positive way.
  return { cx: within(x, REACH.x), cy: -within(y, REACH.y) };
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
          <rect x={-1} y={-1} width={2} height={2} />
          <Seen {...placed(note.seen)} r={BALL * 1.5} />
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
