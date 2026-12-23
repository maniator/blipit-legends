import type { Announcer, CommentaryStyle } from "@feat/broadcast/booth/types";

import { savedClips } from "./saved";

/**
 * Lines performed ahead of time. A line on air is one or more recorded sentences, so the writer
 * is only offered words that somebody has really said. Files are fetched one by one, when a line
 * that needs them is on its way.
 */
export interface RecordedManifest {
  /** The broadcasts these announcers work on. */
  styles: CommentaryStyle[];
  /** Speaker to the words, as `keyOf` writes them, to the file's name without its extension. */
  clips: Record<Announcer, Record<string, string>>;
  /**
   * Files of which a game needs only a few: the names of players, teams and cities, the scores,
   * where a ball went, great catches, commercials, and the talk while a close pitch is shown again.
   */
  names?: string[];
}

export interface ClipLibrary {
  /** True while this broadcast style, or any if none is named, is spoken from recordings. */
  covers(style?: CommentaryStyle): boolean;
  /** Addresses of the files that make up the line, or null if any of it was never recorded. */
  find(speaker: Announcer, text: string): string[] | null;
  /** Every file there is, and the list of them. */
  all(): string[];
  /** Whether this file is one of those a game needs only a few of, like the players' names. */
  isName(url: string): boolean;
  readonly list: string;
  /** Fetches the list the first time. Resolves once known whether there are recordings. */
  ready(): Promise<void>;
  /**
   * A file could not be had. If the site `answered` that it is not there, its line is not offered
   * again. Offline, only what is on the device is offered until the network is back.
   */
  lost(url: string, answered: boolean): Promise<void>;
}

/** With fewer files than this on the device, another voice had better begin the game. */
const ENOUGH_SAVED = 120;
/** A list that takes longer than this is no use to a game already under way. */
const LIST_MS = 6000;

export const keyOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9']+/g, " ")
    .trim();

export const sentencesOf = (text: string): string[] =>
  // "St. Louis" is one word to the ear.
  (text.replace(/\bSt\. /g, "St ").match(/[^.!?…]+[.!?…]*["”]?/g) ?? [text])
    .map((s) => s.trim())
    .filter(Boolean);

const isManifest = (value: unknown): value is RecordedManifest => {
  const m = value as RecordedManifest | null;
  return Array.isArray(m?.styles) && !!m.clips?.play_by_play && !!m.clips.color;
};

export const createClipLibrary = (baseUrl: string): ClipLibrary => {
  let manifest: RecordedManifest | null = null;
  let loading: Promise<void> | null = null;
  /** Null while the network answers. */
  let saved: ReadonlySet<string> | null = null;
  const missing = new Set<string>();
  let names: ReadonlySet<string> = new Set();
  const address = (name: string) => `${baseUrl}${name}.mp3`;

  const list = `${baseUrl}manifest.json`;

  const offerSavedOnly = async () => {
    if (saved) return;
    const found = await savedClips(library.all());
    // The network may have come back while the device was looking.
    if (navigator.onLine) return;
    saved = found;
    addEventListener("online", () => (saved = null), { once: true });
  };

  const load = async () => {
    const value: unknown = await fetch(list, { signal: AbortSignal.timeout(LIST_MS) })
      .then((response) => response.json())
      // Not part of this build, or offline before it was ever fetched.
      .catch(() => null);
    if (isManifest(value)) {
      manifest = value;
      names = new Set(value.names?.map(address));
    }
    // Ask again next time, in case it was only the network.
    else loading = null;
    if (manifest && !navigator.onLine) await offerSavedOnly();
  };

  const find = (speaker: Announcer, text: string): string[] | null => {
    const known = manifest?.clips[speaker];
    if (!known) return null;
    const clip = (words: string): string | null => {
      const name = known[keyOf(words)];
      if (!name) return null;
      const url = address(name);
      return missing.has(url) || (saved && !saved.has(url)) ? null : url;
    };
    // A line performed whole sounds better than the same words put together.
    const whole = clip(text);
    const clips = whole ? [whole] : sentencesOf(text).map(clip);
    return clips.length && clips.every((c) => c !== null) ? clips : null;
  };

  const library: ClipLibrary = {
    covers: (style) =>
      (!saved || saved.size >= ENOUGH_SAVED) &&
      !!manifest &&
      (style ? manifest.styles.includes(style) : manifest.styles.length > 0),
    find,
    all: () => [
      ...new Set(
        Object.values(manifest?.clips ?? {}).flatMap((c) => Object.values(c).map(address)),
      ),
    ],
    isName: (url) => names.has(url),
    list,
    ready: () => (loading ??= load()),
    async lost(url, answered) {
      if (answered) missing.add(url);
      else if (!navigator.onLine) await offerSavedOnly();
    },
  };
  return library;
};
