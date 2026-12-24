import * as React from "react";

import { BASES } from "@blipit/scene3d/field/geometry";
import { WALL } from "@blipit/scene3d/renderer/ballpark/layout";
import { SECTIONS } from "@blipit/scene3d/renderer/ballpark/stands";
import type { SeatChoice } from "@blipit/scene3d/renderer/seat/seats";
import {
  DEFAULT_SEAT,
  FAVORITE_SEATS,
  outline,
  rowNumber,
  SCREEN,
  seatFor,
  sectionName,
  seesScreen,
  stepsFor,
  wallHidesScreen,
} from "@blipit/scene3d/renderer/seat/seats";

import { QuietButton, SelectBox, TextButton } from "../shared.styles";
import {
  Favorites,
  Grass,
  Here,
  Hint,
  Infield,
  Map,
  Sections,
  SectionShape,
  Slider,
  Video,
} from "./styles";

type Props = {
  seat: SeatChoice | null;
  onChoose: (seat: SeatChoice) => void;
};

const trace = (points: readonly (readonly [number, number])[]): string =>
  `M${points.map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join("L")}Z`;

const SHAPES = SECTIONS.map((section) => ({ id: section.id, path: trace(outline(section)) }));
const FIELD = trace(WALL.map(({ x, z }) => [x, z]));
const DIAMOND = trace([[0, 0], BASES[0], BASES[1], BASES[2]]);
const NAMES = SECTIONS.map((section) => ({ id: section.id, name: sectionName(section) }));
/** Every section and the big screen, with a little room round them, in metres. */
const VIEW = (() => {
  const xs = SECTIONS.flatMap((section) => outline(section).map(([x]) => x));
  const zs = SECTIONS.flatMap((section) => outline(section).map(([, z]) => z));
  const left = Math.min(...xs) - 3;
  const top = Math.min(...zs, SCREEN.centre[2] - 4) - 3;
  return [left, top, Math.max(...xs) + 3 - left, Math.max(...zs) + 3 - top].join(" ");
})();

/** A map of the ballpark to choose a seat on. Every section is also in the list below it. */
const SeatPicker: React.FunctionComponent<Props> = ({ seat, onChoose }) => {
  const choice = seat ?? DEFAULT_SEAT;
  const here = seatFor(choice);
  const steps = stepsFor(choice);
  const place = Math.round(choice.place * steps.places);
  const pick = (patch: Partial<SeatChoice>) => onChoose({ ...choice, ...patch });
  const screen = !seesScreen(here)
    ? "The big screen is out of sight from here."
    : wallHidesScreen(here) && "The wall in center field hides part of the big screen from here.";
  const [screenX, , screenZ] = SCREEN.centre;
  return (
    <div data-testid="seat-picker">
      <Favorites aria-label="Good seats" role="group">
        {FAVORITE_SEATS.map(({ label, seat: favorite }) => {
          const chosen = favorite.section === here.section && favorite.row === choice.row;
          const Favorite = chosen ? TextButton : QuietButton;
          return (
            <Favorite
              key={label}
              type="button"
              aria-pressed={chosen}
              onClick={(e) => {
                e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "center" });
                onChoose(favorite);
              }}
            >
              {label}
            </Favorite>
          );
        })}
      </Favorites>
      {screen && <Hint>{screen}</Hint>}
      <Sections>
        <SelectBox
          value={here.section}
          onChange={(e) => pick({ section: Number(e.target.value) })}
          aria-label="Section"
        >
          {NAMES.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectBox>
      </Sections>
      <Slider>
        <span>Row {rowNumber(choice)}</span>
        <input
          type="range"
          min={0}
          max={steps.rows}
          value={Math.round(choice.row * steps.rows)}
          onChange={(e) => pick({ row: Number(e.target.value) / Math.max(1, steps.rows) })}
          aria-label="Row, front to back"
          aria-valuetext={`Row ${rowNumber(choice)}`}
        />
        <span>Seat {place + 1}</span>
        <input
          type="range"
          min={0}
          max={steps.places}
          value={place}
          onChange={(e) => pick({ place: Number(e.target.value) / Math.max(1, steps.places) })}
          aria-label="Seat along the row"
          aria-valuetext={`Seat ${place + 1}`}
        />
      </Slider>
      <Map viewBox={VIEW} aria-hidden="true">
        <Grass d={FIELD} />
        <Infield d={DIAMOND} />
        <Video x={screenX - 13} y={screenZ - 4} width={26} height={8} rx={2} />
        {SHAPES.map(({ id, path }) => (
          <SectionShape
            key={id}
            d={path}
            data-section={id}
            $chosen={id === here.section}
            onClick={() => pick({ section: id })}
          />
        ))}
        <Here cx={here.x} cy={here.z} r={4} />
      </Map>
      <Hint>
        You hear the crowd, the organ and the stadium announcer. Drag the picture to look around.
        Pinch or scroll to lean in, and further to raise your binoculars.
      </Hint>
    </div>
  );
};

export default SeatPicker;
