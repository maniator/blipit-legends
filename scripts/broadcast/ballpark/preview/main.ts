/**
 * Renders the ballpark by itself, one requested frame at a time. Driven by `shoot.mjs`.
 */
import { createBallpark } from "@feat/broadcast/renderer/ballpark";
import { handsNear } from "@feat/broadcast/renderer/ballpark/stands";
import type {
  Ballpark,
  QualityLevel,
  ScoreboardFeed,
  TimeOfDay,
} from "@feat/broadcast/renderer/types";
import type { CrowdReaction } from "@feat/broadcast/timeline/types";
import {
  ACESFilmicToneMapping,
  type BufferGeometry,
  CapsuleGeometry,
  type InstancedMesh,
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
  body.visible = !query.has("empty");
  scene.add(body);
}

let park: Ballpark | undefined;
let clock = 0;
let feed: ScoreboardFeed = { away: "Harborview Herons", home: "Oakmont Badgers", score: [3, 4], inning: 7, half: 1, balls: 2, strikes: 1, outs: 1, stats: { runs: [[0, 2, 0, 0, 1, 0, 0], [1, 0, 0, 3, 0, 0, 0]], hits: [7, 9], homers: [0, 1], strikeouts: [6, 8], batter: { id: "a", name: "Marcus Delgado", today: "2-for-3, HR, 2 RBI" }, pitcher: { name: "Theo Vance", pitches: 84, strikeouts: 6 }, scoringPosition: false, final: false } }; // prettier-ignore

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
    park.setScoreboard(feed);
    return performance.now() - start;
  },
  /** Drops a ball into the seats nearest to a spot, so many seconds from now. */
  drop(x: number, z: number, seconds: number): readonly [number, number, number] | null {
    const at = handsNear(x, z, 6);
    if (at) park?.watchBall(at, { at, seconds });
    return at;
  },
  /** Changes the score or count, as `ScoreboardFeed` or part of it. */
  score(change: Partial<ScoreboardFeed>): void {
    feed = { ...feed, ...change, stats: { ...feed.stats!, ...change.stats } };
    park?.setScoreboard(feed);
  },
  frame(f: Frame): { calls: number; triangles: number; programs: number; ms: number } {
    const start = performance.now();
    const camera = new PerspectiveCamera(f.fov, width / height, 0.1, 3000);
    camera.position.set(...f.from);
    camera.lookAt(...f.to);
    camera.updateMatrixWorld();
    const end = f.time ?? 10;
    const pending = (f.reactions ?? []).filter((r) => r.at > clock);
    // Step the crowd the way a real playback would, but draw only the last moment.
    while (clock < end) {
      const next = Math.min(end, clock + 0.1, pending[0]?.at ?? end);
      park?.update(next, next - clock, camera);
      clock = next;
      while (pending[0] && pending[0].at <= clock) {
        const r = pending.shift()!;
        park?.react(r.kind, r.intensity, r.favors);
      }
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
  /** The heaviest visible meshes, in triangles. */
  heaviest(): string[] {
    const found: [number, string][] = [];
    scene.traverseVisible((o) => {
      if (!(o instanceof Mesh)) return;
      const g = o.geometry as BufferGeometry & { instanceCount?: number };
      const copies = g.instanceCount ?? (o as unknown as InstancedMesh).count ?? 1;
      const each = (g.index?.count ?? g.getAttribute("position")?.count ?? 0) / 3;
      found.push([each * copies, `${o.parent?.name}/${o.name} ${each} x ${copies}`]);
    });
    return found.sort((a, b) => b[0] - a[0]).slice(0, 14).map(([n, s]) => `${Math.round(n)} ${s}`); // prettier-ignore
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
