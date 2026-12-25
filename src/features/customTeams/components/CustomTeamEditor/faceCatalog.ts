import { PLAYER_FACES } from "@blipit/league";
import people from "@blipit/scene3d/renderer/characters/people.json";

/** What each face looks like, for people who can't see it. */
const FACE_WORDS: Readonly<Record<string, string>> = {
  "sports-male-01": "Light brown goatee",
  "sports-male-02": "Short brown hair, smooth jaw",
  "sports-male-04": "Dark sideburns, full cheeks",
  "business-male-02": "Short black hair, faint eyebrows",
  "business-male-03": "Close-cut hair, pointed chin",
  "business-male-05": "Small chin beard",
  "business-male-06": "Black hair, broad jaw",
  "construction-male-08": "Jaw stubble, angled eyebrows",
  "male-adult-01": "Wavy hair behind the ears",
  "male-adult-07": "Shaved sides, round chin",
  "male-adult-08": "Buzz cut, arched eyebrows",
  "male-adult-10": "Black hair above the ears",
  "male-adult-11": "Reddish-brown hair",
  "male-adult-12": "Close-cut hair, wide jaw",
  "male-adult-16": "Blond buzz cut",
  "male-adult-20": "Thick raised eyebrows",
  "medical-male-02": "Long hair behind the ears",
  "police-male-07": "Short full beard",
  "police-male-01": "Black mustache and goatee",
  "military-male-06": "Close-cut hair, round face",
  "business-male-01": "Thick hair over the ears",
  "business-male-04": "Shaved head, lined face",
  "male-adult-04": "Full stubble",
  "male-adult-15": "Black chinstrap beard",
  "military-male-04": "Buzz cut, faint mustache",
  "military-male-05": "Low eyebrows, square jaw",
  "pilot-male-02": "Gray goatee",
  "pilot-male-03": "Short brown hair, lined cheeks",
  "police-male-06": "Short sideburns, narrow chin",
  "sports-male-03": "Shoulder-length black hair",
};

/** All faces in one picture, six in a row, in the order of `PLAYER_FACES`. */
export const FACES_PICTURE = `${import.meta.env.BASE_URL}broadcast/characters/faces.webp`;
export const FACE_COLUMNS = 6;
export const FACE_ROWS = 5;

/** Where a face is in that picture, as a CSS background position. */
export const facePosition = (face: string): string => {
  const at = Math.max(
    0,
    PLAYER_FACES.findIndex((one) => one.face === face),
  );
  const column = at % FACE_COLUMNS;
  const row = Math.floor(at / FACE_COLUMNS);
  return `${(column * 100) / (FACE_COLUMNS - 1)}% ${(row * 100) / (FACE_ROWS - 1)}%`;
};

export const faceWords = (face: string): string => FACE_WORDS[face] ?? "Another face";

export const hasOwnBeard = (face: string): boolean =>
  PLAYER_FACES.some((one) => one.face === face && one.bearded);

/** The brightness that a screen shows for an amount of light. */
const onScreen = (light: number): number => {
  const amount = Math.min(1, light);
  return Math.round(
    255 * (amount <= 0.0031 ? 12.92 * amount : 1.055 * amount ** (1 / 2.4) - 0.055),
  );
};

/** The color of a face's skin, darker or lighter by `tint`. */
export const skinColor = (face: string, tint: number): string => {
  const { tone } = people.find((one) => one.face === face) ?? people[0];
  return `rgb(${tone.map((light) => onScreen(light * tint)).join(", ")})`;
};
