import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { outfieldArc, outsideNormal, point } from "./geometry";
import { createStadium } from "./index";
import { visualNoise } from "./materials";
import { outline, stadiumBowl } from "./stands";

describe("Legends Ballpark", () => {
  beforeEach(() => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(async () => {
      const scene = new THREE.Group();
      for (const name of ["Skin", "Uniform", "Hair", "Eyes", "Footwear"]) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1, 1, 1),
          new THREE.MeshStandardMaterial(),
        );
        mesh.name = "Spectator" + name;
        scene.add(mesh);
      }
      return { scene } as unknown as GLTF;
    });
    vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockImplementation(
      async () => new THREE.Texture(document.createElement("img")),
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => vi.restoreAllMocks());

  it("has regulation-scale fair territory and finite bowl geometry", () => {
    const arc = outfieldArc();
    expect(Math.hypot(arc[0].x, arc[0].z)).toBeCloseTo(96.01, 2);
    expect(arc[18]).toEqual(point(0, 121.92));
    expect(arc[0].x).toBeCloseTo(-arc[arc.length - 1].x);
    const bowl = stadiumBowl();
    expect(outline(bowl, 0)).toEqual(bowl);
    expect(outline(bowl, 30).every((p) => Number.isFinite(p.x) && Number.isFinite(p.z))).toBe(true);
    expect(outsideNormal(point(0, 0), point(0, 1))).toEqual(point(1, -0));
    expect(visualNoise(12, 9)).toBe(visualNoise(12, 9));
  });

  it("loads photographic surfaces, scales crowd and shadow detail, and releases GPU objects on disposal", async () => {
    const scene = new THREE.Scene();
    const originalFog = new THREE.Fog(0xffffff, 50, 100);
    scene.fog = originalFog;
    const stadium = await createStadium(scene, "low");
    expect(THREE.TextureLoader.prototype.loadAsync).toHaveBeenCalledTimes(6);
    expect(scene.children).toContain(stadium.group);
    expect(scene.fog).not.toBe(originalFog);
    const instanceCounts = () => {
      let count = 0;
      stadium.group.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) count += obj.count;
      });
      return count;
    };
    const lowCount = instanceCounts();
    const fixtures = stadium.group.children.length;
    const dayFog = (scene.fog as THREE.Fog).color.clone();
    const key = stadium.group.children.find((child) => child instanceof THREE.DirectionalLight)!;
    const daylight = key.position.clone();
    stadium.setTimeOfDay("sunset");
    expect(key.position.y).toBeLessThan(daylight.y);
    stadium.setTimeOfDay("night");
    expect((scene.fog as THREE.Fog).color.r).toBeLessThan(dayFog.r);
    stadium.setTimeOfDay("day");
    expect(stadium.group.children).toHaveLength(fixtures);
    expect(key.position).toEqual(daylight);
    expect((scene.fog as THREE.Fog).color).toEqual(dayFog);
    stadium.setQuality("ultra");
    expect(instanceCounts()).toBeGreaterThan(lowCount);
    stadium.setQuality("medium");
    stadium.setQuality("high");
    const camera = new THREE.PerspectiveCamera(55, 1.2, 0.1, 900);
    camera.position.set(0, 300, 300);
    const lowGeometry = () => {
      const meshes: THREE.BufferGeometry[] = [];
      stadium.group.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) meshes.push(obj.geometry);
      });
      return meshes;
    };
    stadium.setView(camera);
    const distant = lowGeometry();
    camera.position.set(0, 4, 62);
    camera.fov = 7;
    stadium.setView(camera);
    expect(lowGeometry().some((geometry, i) => geometry !== distant[i])).toBe(true);
    const mesh = stadium.group.children.find((child) => child instanceof THREE.Mesh) as THREE.Mesh;
    const disposeGeometry = vi.spyOn(mesh.geometry, "dispose");
    stadium.setScoreboard({
      away: "Away",
      home: "Home",
      awayScore: 1,
      homeScore: 2,
      inning: "BOT 4",
    });
    stadium.setScoreboard({
      away: "Away",
      home: "Home",
      awayScore: 1,
      homeScore: 2,
      inning: "BOT 4",
    });
    stadium.dispose();
    stadium.dispose();
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
    expect(scene.children).toHaveLength(0);
    expect(scene.fog).toBe(originalFog);
  });

  it("stops at canceled field surfaces before requesting any spectators", async () => {
    const controller = new AbortController();
    const request = vi.fn(async () => new Response("texture"));
    vi.stubGlobal("fetch", request);
    const scene = new THREE.Scene();
    try {
      const pending = createStadium(scene, "low", controller.signal).then((handle) =>
        handle.dispose(),
      );
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      expect(request).toHaveBeenCalledTimes(6);
      expect(request).toHaveBeenCalledWith(expect.stringContaining("grass-color.webp"), {
        signal: controller.signal,
      });
      expect(THREE.TextureLoader.prototype.loadAsync).not.toHaveBeenCalled();
      expect(GLTFLoader.prototype.loadAsync).not.toHaveBeenCalled();
      expect(scene.children).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("disposes late spectator meshes and loaded surfaces without building any stands", async () => {
    const controller = new AbortController();
    const request = vi.fn(async () => new Response("local asset"));
    vi.stubGlobal("fetch", request);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const textureDisposals = vi.spyOn(THREE.Texture.prototype, "dispose");
    const late = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const clone = vi.spyOn(late.geometry, "clone");
    const disposed = vi.spyOn(late.geometry, "dispose");
    const parse = vi.spyOn(GLTFLoader.prototype, "parseAsync").mockImplementation(async () => {
      controller.abort();
      return { scene: new THREE.Group().add(late) } as GLTF;
    });
    const scene = new THREE.Scene();
    try {
      const pending = createStadium(scene, "low", controller.signal);
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      expect(request).toHaveBeenCalledTimes(8);
      expect(request).toHaveBeenCalledWith(expect.stringContaining("spectator-low.glb"), {
        signal: controller.signal,
      });
      expect(parse).toHaveBeenCalled();
      expect(disposed).toHaveBeenCalled();
      expect(clone).not.toHaveBeenCalled();
      expect(textureDisposals.mock.calls.length).toBeGreaterThanOrEqual(6);
      expect(scene.children).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects damaged spectator assets without attaching an incomplete stadium", async () => {
    vi.mocked(GLTFLoader.prototype.loadAsync).mockRejectedValueOnce(new Error("damaged GLB"));
    const scene = new THREE.Scene();
    await expect(createStadium(scene, "low")).rejects.toThrow("spectator LOD");
    expect(scene.children).toHaveLength(0);
  });

  it("rejects missing/corrupt surfaces and disposes every successfully downloaded texture", async () => {
    const textures: THREE.Texture[] = [];
    vi.mocked(THREE.TextureLoader.prototype.loadAsync).mockImplementation(async (url) => {
      if (url.endsWith("grass-normal.webp")) throw new Error("corrupt");
      const tex = new THREE.Texture(document.createElement("img"));
      vi.spyOn(tex, "dispose");
      textures.push(tex);
      return tex;
    });
    const scene = new THREE.Scene();
    await expect(createStadium(scene)).rejects.toThrow("photographic stadium surfaces");
    expect(textures).toHaveLength(5);
    textures.forEach((tex) => expect(tex.dispose).toHaveBeenCalledTimes(1));
    expect(scene.children).toHaveLength(0);
  });
});
