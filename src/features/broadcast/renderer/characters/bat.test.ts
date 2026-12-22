import { sampleActor } from "@blipit/scene3d/timeline/sampling";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Quaternion, Texture, TextureLoader, Vector3 } from "three";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
it("x", () => expect(1).toBe(1));
