import { sampleActor } from "@blipit/scene3d/timeline/sampling";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Quaternion, Texture, TextureLoader, Vector3 } from "three";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "../../timeline/buildScript";
import type { Stage } from "../../timeline/stage";
import { stageAfter } from "../../timeline/stage";
it("x", () => expect(1).toBe(1));
