/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** Both from scripts/buildStamp.ts. */
  readonly VITE_APP_VERSION: string;
  readonly VITE_APP_SHA: string;
}
