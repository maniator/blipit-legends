/**
 * Renders the ballpark by itself, one requested frame at a time. Driven by `shoot.mjs`.
 */
import { createBallpark } from "@feat/broadcast/renderer/ballpark";
import type { Ballpark, QualityLevel, TimeOfDay } from "@feat/broadcast/renderer/types";
import type { CrowdReaction } from "@feat/broadcast/timeline/types";
import {
  ACESFilmicToneMapping,
  CapsuleGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";

export interface Frame {
  from: [number, number, number];
  to: [number, number, number];
  fov: number;
  time?: number;
  /** Reactions already under way, with the time they started. */
  reactions?: { at: number; kind: CrowdReaction; intensity: number; favors: 0 | 1 | null }[];
}

const query = new URLSearchParams(location.search);
const width = Number(query.get("w") ?? 1280);
const height = Number(query.get("h") ?? 720);

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(width, height);
renderer.toneMapping = ACESFilmicToneMapping;
document.body.append(renderer.domElement);

const scene = new Scene();
const look = (primary: string, secondary: string, abbreviation: string, home: boolean) => ({
  primary,
  secondary,
  abbreviation,
  home,
});

/** Man-sized stand-ins, for scale and shadows. */
for (const [x, z] of [
  [-0.95, -0.2],
  [0, 1.75],
  [0, -18.4],
  [17.5, -24.5],
  [9.5, -39],
  [-10, -40],
  [-18.5, -24],
]) {
  const body = new Mesh(
    new CapsuleGeometry(0.22, 1.35, 6, 12),
    new MeshStandardMaterial({ color: "#d8d8d8" }),
  );
  body.position.set(x!, 0.9, z!);
  body.castShadow = true;
  scene.add(body);
}

let park: Ballpark | undefined;
let clock = 0;

const api = {
  async open(quality: QualityLevel, timeOfDay: TimeOfDay, identity: string): Promise<number> {
    const start = performance.now();
    park = await createBallpark({
      scene,
      renderer,
      quality,
      timeOfDay,
      identity,
      baseUrl: "/",
      teams: [look("#1f4e8c", "#f2b632", "HAR", false), look("#a3262e", "#f4efe4", "OAK", true)],
    });
    park.setScoreboard({ away: "Harborview Herons", home: "Oakmont Badgers", score: [3, 4], inning: 7, half: 1, balls: 2, strikes: 1, outs: 1 }); // prettier-ignore
    return performance.now() - start;
  },
  frame(f: Frame): { calls: number; triangles: number; programs: number; ms: number } {
    const start = performance.now();
    const camera = new PerspectiveCamera(f.fov, width / height, 0.1, 3000);
    camera.position.set(...f.from);
    camera.lookAt(...f.to);
    camera.updateMatrixWorld();
    const end = f.time ?? 10;
    const pending = [...(f.reactions ?? [])];
    // Step the crowd the way a real playback would, but draw only the last moment.
    while (clock < end) {
      const next = Math.min(end, clock + 0.1);
      while (pending[0] && pending[0].at <= next) {
        const r = pending.shift()!;
        park?.react(r.kind, r.intensity, r.favors);
      }
      park?.update(next, next - clock, camera);
      clock = next;
    }
    park?.update(end, 0, camera);
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.render(scene, camera);
    renderer.getContext().finish();
    const { calls, triangles } = renderer.info.render;
    return {
      calls,
      triangles,
      programs: renderer.info.programs?.length ?? 0,
      ms: performance.now() - start,
    };
  },
  close(): { geometries: number; textures: number } {
    park?.dispose();
    renderer.render(new Scene(), new PerspectiveCamera());
    return { ...renderer.info.memory };
  },
};

declare global {
  interface Window {
    preview: typeof api;
  }
}
window.preview = api;
