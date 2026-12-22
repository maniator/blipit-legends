import type { ScorebugView } from "@feat/broadcast/components/scorebugView";

const TYPE = "image/jpeg";
const JPEG_QUALITY = 0.93;

const slug = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** "harbor-kites-at-mesa-foxes-top-9-142530.jpg": the game, the inning and the time of day. */
export const photoName = (
  teams: readonly [string, string],
  view: Pick<ScorebugView, "half" | "inning" | "final">,
  now: Date,
): string => {
  const when = view.final ? "final" : `${view.half === 0 ? "top" : "bottom"}-${view.inning}`;
  const clock = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join("");
  // Names written in other alphabets may leave nothing behind.
  const game = teams.map(slug).filter(Boolean).join("-at-") || "ballgame";
  return `${game}-${when}-${clock}.jpg`;
};

export const toPhotoFile = (picture: HTMLCanvasElement, name: string): Promise<File> =>
  new Promise((resolve, reject) =>
    picture.toBlob(
      (blob) =>
        blob ? resolve(new File([blob], name, { type: TYPE })) : reject(new Error("no picture")),
      TYPE,
      JPEG_QUALITY,
    ),
  );

/** Whether this device can hand a picture to another app. */
export const canShare = (file: File): boolean =>
  typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true;

/** False when the viewer closed the sheet without choosing anything. */
export const sharePhoto = async (file: File): Promise<boolean> => {
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return false;
    throw error;
  }
};
