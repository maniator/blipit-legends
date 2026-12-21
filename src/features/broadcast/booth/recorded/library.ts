import type { Announcer, CommentaryStyle } from "@feat/broadcast/booth/types";

import { savedClips } from "./saved";

/**
 * Lines performed ahead of time. A line on air is one or more recorded sentences, so the writer
 * is only offered words that somebody has really said. Files are fetched one by one, when a line
 * that needs them is on its way.
 */
export interface RecordedManifest {
  style: CommentaryStyle;
  /** Speaker to the words, as `keyOf` writes them, to the file's name without its extension. */
  clips: Record<Announcer, Record<string, string>>;
}

export interface ClipLibrary {
  /** True while this broadcast style is spoken from recordings. */
  covers(style: CommentaryStyle): boolean;
  /** Could either announcer say this from recordings? */
  has(text: string): boolean;
  /** Addresses of the files that make up the line, or null if any of it was never recorded. */
  find(speaker: Announcer, text: string): string[] | null;
  /** Every file there is. */
  all(): string[];
  /** Fetches the list the first time. Resolves once known whether there are recordings. */
  ready(): Promise<void>;
  /** A file could not be had: until the network is back, offer only what is on the device. */
  useSavedOnly(): Promise<void>;
}

/** With fewer files than this on the device, another voice tells the game better. */
const ENOUGH_SAVED = 120;

export const keyOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9']+/g, " ")
    .trim();

export const sentencesOf = (text: string): string[] =>
  (text.match(/[^.!?…]+[.!?…]*["”]?/g) ?? [text]).map((s) => s.trim()).filter(Boolean);

const isManifest = (value: unknown): value is RecordedManifest => {
  const m = value as RecordedManifest | null;
  return typeof m?.style === "string" && !!m.clips?.play_by_play && !!m.clips.color;
};

export const createClipLibrary = (baseUrl: string): ClipLibrary => {
  let manifest: RecordedManifest | null = null;
  let loading: Promise<void> | null = null;
  /** Null while the network answers. */
  let saved: ReadonlySet<string> | null = null;
  const address = (name: string) => `${baseUrl}${name}.mp3`;
  const usable = () => (saved && saved.size < ENOUGH_SAVED ? null : manifest);

  const load = async () => {
    const value: unknown = await fetch(`${baseUrl}manifest.json`)
      .then((response) => response.json())
      // Not part of this build, or offline before it was ever fetched.
      .catch(() => null);
    if (isManifest(value)) manifest = value;
    // Ask again next time, in case it was only the network.
    else loading = null;
    if (manifest && !navigator.onLine) await library.useSavedOnly();
  };

  const find = (speaker: Announcer, text: string): string[] | null => {
    const known = usable()?.clips[speaker];
    if (!known) return null;
    const clip = (words: string): string | null => {
      const name = known[keyOf(words)];
      return name && (!saved || saved.has(address(name))) ? address(name) : null;
    };
    // A line performed whole sounds better than the same words put together.
    const whole = clip(text);
    const clips = whole ? [whole] : sentencesOf(text).map(clip);
    return clips.length && clips.every((c) => c !== null) ? clips : null;
  };

  const library: ClipLibrary = {
    covers: (style) => usable()?.style === style,
    has: (text) => find("play_by_play", text) !== null || find("color", text) !== null,
    find,
    all: () => [
      ...new Set(
        Object.values(manifest?.clips ?? {}).flatMap((c) => Object.values(c).map(address)),
      ),
    ],
    ready: () => (loading ??= load()),
    async useSavedOnly() {
      if (saved) return;
      saved = new Set();
      addEventListener("online", () => (saved = null), { once: true });
      const found = await savedClips(library.all());
      if (saved) saved = found;
    },
  };
  return library;
};
