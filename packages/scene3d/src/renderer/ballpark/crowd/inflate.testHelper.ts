import { Blob as NodeBlob } from "node:buffer";
import { DecompressionStream as NodeStream } from "node:stream/web";
import { vi } from "vitest";

/** jsdom leaves out what every browser has for reading gzip, and its blobs cannot stream. */
vi.stubGlobal("DecompressionStream", NodeStream);
vi.stubGlobal("Blob", NodeBlob);
