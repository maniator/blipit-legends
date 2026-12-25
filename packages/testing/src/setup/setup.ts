import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";

import { addRxPlugin } from "rxdb";
import { RxDBMigrationSchemaPlugin } from "rxdb/plugins/migration-schema";

// Register the migration-schema plugin in the test environment.
// src/storage/db.ts also registers it at module load, but schema migration
// tests (e.g. schemaV1.test.ts) create databases directly via createRxDatabase
// without going through getDb(), so the plugin must be present here too.
// addRxPlugin is idempotent in RxDB v17 — calling it twice is safe.
addRxPlugin(RxDBMigrationSchemaPlugin);

import { MessageChannel } from "node:worker_threads";

// jsdom has none.
Object.assign(globalThis, { MessageChannel });

// ---------------------------------------------------------------------------
// Mock window.speechSynthesis so announce.ts can be imported without errors.
// announce.ts accesses window.speechSynthesis at module-load time, so this
// mock must be in place before any test file imports the module.
// ---------------------------------------------------------------------------
const mockUtterance = {
  voice: null as SpeechSynthesisVoice | null,
  rate: 1,
  pitch: 1,
  volume: 1,
  text: "",
};

(global as typeof globalThis & { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = vi
  .fn()
  .mockImplementation((text: string) => ({ ...mockUtterance, text }));

const mockSynth = {
  speak: vi.fn(),
  cancel: vi.fn(),
  getVoices: vi.fn().mockReturnValue([]),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  speaking: false,
  pending: false,
};

Object.defineProperty(window, "speechSynthesis", {
  value: mockSynth,
  writable: true,
});

// ---------------------------------------------------------------------------
// Mock AudioContext so playDecisionChime / playVictoryFanfare don't throw.
// ---------------------------------------------------------------------------
const mockOscillator = {
  connect: vi.fn(),
  type: "sine" as OscillatorType,
  frequency: { value: 0 },
  start: vi.fn(),
  stop: vi.fn(),
};

const mockGainNode = {
  connect: vi.fn(),
  gain: {
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelAndHoldAtTime: vi.fn(),
  },
};

const mockAudioCtx = {
  createOscillator: vi.fn().mockReturnValue(mockOscillator),
  createGain: vi.fn().mockReturnValue(mockGainNode),
  destination: {},
  currentTime: 0,
  state: "running" as AudioContextState,
  close: vi.fn().mockResolvedValue(undefined),
  resume: vi.fn().mockResolvedValue(undefined),
};

(global as typeof globalThis & { AudioContext: unknown }).AudioContext = vi
  .fn()
  .mockImplementation(() => mockAudioCtx);

// Mock Notification API
(global as typeof globalThis & { Notification: unknown }).Notification = vi
  .fn()
  .mockImplementation(() => ({
    close: vi.fn(),
  })) as unknown as typeof Notification;
(Notification as unknown as { permission: NotificationPermission }).permission = "granted";

// Test files share this prototype, and some leave a showModal on it that opens nothing. Each file
// starts with the real ones, which the first file of a worker puts aside.
const windows = globalThis.HTMLDialogElement?.prototype as
  | (HTMLDialogElement & { real?: Pick<HTMLDialogElement, "showModal" | "close"> })
  | undefined;
if (windows) {
  windows.real ??= { showModal: windows.showModal, close: windows.close };
  Object.assign(windows, windows.real);
}

// The team editor keeps unsaved work there, which the next test must not find.
afterEach(() => globalThis.sessionStorage?.clear());
