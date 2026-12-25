import type { Plugin } from "vite";

export const publicFile: (...parts: string[]) => string;

/** Serves the package's models and pictures at `/broadcast/`, and copies them into a build. */
export const publicFiles: (folder?: string) => Plugin;
