import "./inflate.testHelper";

import { eyeAt, FAVORITE_SEATS, seatFor } from "@feat/broadcast/renderer/seat/seats";
import { type InstancedBufferGeometry, type Mesh, PerspectiveCamera } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TeamLook } from "../../types";
import { createCrowd } from ".";
import type { CrowdLibrary } from "./library";
import { readLibrary } from "./posing.testHelper";

vi.mock("./letters", async () => {
  const three = await import("three");
  return { createLetters: () => new three.Texture() };
});

const teams: readonly [TeamLook, TeamLook] = [
  { primary: "#1f4e8c", secondary: "#f2b632", home: false, abbreviation: "HAR" },
  { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" },
];
const library = await readLibrary("crowd");
const more = await readLibrary("neighbours");
const [home, first] = FAVORITE_SEATS.map((f) => seatFor(f.seat));
const at = ({ x, y, z }: ReturnType<typeof seatFor>) => [x, y, z] as const;

/** One download the test finishes when it likes. */
const download = () => {
  let done!: (library: CrowdLibrary) => void;
  let failed!: (why: Error) => void;
  const promise = new Promise<CrowdLibrary>((resolve, reject) => {
    done = resolve;
    failed = reject;
  });
  return { promise, done, failed };
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

vi.setConfig({ testTimeout: 60_000 });

describe("inviting the people round a viewer", () => {
  let file: ReturnType<typeof download>;
  const fetchThem = vi.fn(() => file.promise);
  const open = () =>
    createCrowd({ library, quality: "medium", teams, identity: "x", neighbours: fetchThem });
  beforeEach(() => {
    file = download();
    fetchThem.mockClear();
    vi.spyOn(more, "dispose").mockReset();
  });
  /** The groups drawn beside the crowd itself. */
  const parties = (crowd: ReturnType<typeof open>) => crowd.group.children.slice(1);
  const drawn = (crowd: ReturnType<typeof open>): number =>
    parties(crowd)
      .flatMap((party) => party.children)
      .reduce((sum, m) => sum + ((m as Mesh).geometry as InstancedBufferGeometry).instanceCount, 0);
  /** A look back over the shoulder, where the stands are fullest. */
  const lookBackFrom = (crowd: ReturnType<typeof open>, seat: ReturnType<typeof seatFor>) => {
    const camera = new PerspectiveCamera(60, 1, 0.1, 3000);
    const [x, y, z] = eyeAt(seat);
    camera.position.set(x, y, z);
    camera.lookAt(2 * x, y, 2 * z);
    camera.updateMatrixWorld();
    crowd.update(5, camera);
  };

  it("fetches nothing until somebody sits down, then only once", async () => {
    const crowd = open();
    expect(fetchThem).not.toHaveBeenCalled();
    crowd.keepClear(at(home!));
    crowd.keepClear(at(first!));
    crowd.keepClear(at(home!));
    file.done(more);
    await settled();
    expect(fetchThem).toHaveBeenCalledTimes(1);
    expect(parties(crowd)).toHaveLength(1);
    lookBackFrom(crowd, home!);
    expect(drawn(crowd)).toBeGreaterThan(5);
    crowd.keepClear(null);
    expect(parties(crowd)).toHaveLength(0);
    crowd.dispose();
  });

  it("invites nobody for a viewer who has left meanwhile", async () => {
    const crowd = open();
    crowd.keepClear(at(home!));
    crowd.keepClear(null);
    file.done(more);
    await settled();
    expect(parties(crowd)).toHaveLength(0);
    crowd.dispose();
  });

  it("keeps the usual crowd when the download fails, and tries again at the next seat", async () => {
    const crowd = open();
    crowd.keepClear(at(home!));
    file.failed(new Error("offline"));
    await settled();
    expect(parties(crowd)).toHaveLength(0);
    file = download();
    crowd.keepClear(at(first!));
    file.done(more);
    await settled();
    expect(fetchThem).toHaveBeenCalledTimes(2);
    expect(parties(crowd)).toHaveLength(1);
    crowd.dispose();
  });

  it("lets go of the file when the park closes before it has arrived", async () => {
    const crowd = open();
    crowd.keepClear(at(home!));
    crowd.dispose();
    file.done(more);
    await settled();
    expect(parties(crowd)).toHaveLength(0);
    expect(more.dispose).toHaveBeenCalledTimes(1);
  });

  it("leaves them out of the big screen's picture", async () => {
    const crowd = open();
    crowd.keepClear(at(home!));
    file.done(more);
    await settled();
    lookBackFrom(crowd, home!);
    const [party] = parties(crowd);
    const camera = new PerspectiveCamera(20, 1.8, 0.1, 3000);
    camera.position.set(6, 9, -125);
    camera.updateMatrixWorld();
    const back = crowd.film(6, camera);
    expect(party!.visible).toBe(false);
    back();
    expect(party!.visible).toBe(true);
    crowd.dispose();
  });
});
