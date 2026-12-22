import * as React from "react";

import { BASES } from "@feat/broadcast/field/geometry";
import { WALL } from "@feat/broadcast/renderer/ballpark/layout";
import { SECTIONS } from "@feat/broadcast/renderer/ballpark/stands";
import type { SeatChoice } from "@feat/broadcast/renderer/seat/seats";
import {
  DEFAULT_SEAT,
  FAVORITE_SEATS,
  outline,
  rowNumber,
  SCREEN,
  seatFor,
  sectionName,
  seesScreen,
} from "@feat/broadcast/renderer/seat/seats";

import { Field } from "../SettingsPanel/styles";
import { QuietButton, SelectBox } from "../shared.styles";
import { Favorites, Grass, Here, Hint, Infield, Map, SectionShape, Slider, Video } from "./styles";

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
  const pick = (patch: Partial<SeatChoice>) => onChoose({ ...choice, ...patch });
  const [screenX, , screenZ] = SCREEN.centre;
  return (
    <div data-testid="seat-picker">
      <Favorites aria-label="Good seats" role="group">
        {FAVORITE_SEATS.map(({ label, seat: favorite }) => (
          <QuietButton
            key={label}
            type="button"
            aria-pressed={favorite.section === here.section && favorite.row === choice.row}
            onClick={() => onChoose(favorite)}
          >
            {label}
          </QuietButton>
        ))}
      </Favorites>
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
      <Field>
        Section
        <SelectBox value={here.section} onChange={(e) => pick({ section: Number(e.target.value) })}>
          {NAMES.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectBox>
      </Field>
      <Slider>
        <span>Row {rowNumber(choice)}</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={choice.row}
          onChange={(e) => pick({ row: Number(e.target.value) })}
          aria-label="Row, front to back"
          aria-valuetext={`Row ${rowNumber(choice)}`}
        />
      </Slider>
      {!seesScreen(here) && <Hint>The big screen is out of sight from here.</Hint>}
    </div>
  );
};

export default SeatPicker;
