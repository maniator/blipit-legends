import type { BroadcastFrame } from "@feat/gameplay/broadcast/model";
import { Group, Scene } from "three";
import { describe, expect, it, vi } from "vitest";

import { ActorPool } from "./actorPool";

const player: BroadcastFrame["players"][number] = {
  id: "a",
  name: "Test Player",
  number: 1,
  team: 0,
  color: "#112233",
  role: "batter",
  position: [2, 0, 1],
  heading: 0.2,
  facing: [0, 0, 0],
  handedness: "R",
  motion: "swing",
  motionProgress: 0.3,
};

describe("actor ownership", () => {
  it("retains the plate umpire when the defensive side changes", () => {
    const actor = { group: new Group(), setAnimation: vi.fn(), dispose: vi.fn() };
    const factory = { createCharacter: vi.fn(() => actor), dispose: vi.fn() };
    const pool = new ActorPool(new Scene(), factory);
    for (const team of [1, 0, 1] as const)
      pool.update(
        { phase: "reset", ball: [0, 1, 0], players: [{ ...player, role: "umpire", team }] },
        0,
      );
    expect(factory.createCharacter).toHaveBeenCalledOnce();
    expect(actor.dispose).not.toHaveBeenCalled();
    pool.dispose();
  });
  it("keeps the same equipped character from the on-deck circle into the box", () => {
    const actor = { group: new Group(), setAnimation: vi.fn(), dispose: vi.fn() };
    const factory = { createCharacter: vi.fn(() => actor), dispose: vi.fn() };
    const pool = new ActorPool(new Scene(), factory);
    const frame: BroadcastFrame = { phase: "reset", ball: [0, 1, 0], players: [player] };
    pool.update({ ...frame, players: [{ ...player, role: "on-deck" }] }, 0);
    pool.update(frame, 0);
    expect(factory.createCharacter).toHaveBeenCalledTimes(1);
    expect(factory.createCharacter).toHaveBeenCalledWith(
      expect.objectContaining({ role: "batter" }),
    );
    expect(actor.dispose).not.toHaveBeenCalled();
    pool.dispose();
    expect(actor.dispose).toHaveBeenCalledTimes(1);
  });
  it("retains identity while position and animation change, disposes on exit", () => {
    const actor = { group: new Group(), setAnimation: vi.fn(), dispose: vi.fn() };
    const factory = { createCharacter: vi.fn(() => actor), dispose: vi.fn() };
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    const frame: BroadcastFrame = { phase: "contact", ball: [0, 1, 0], players: [player] };
    pool.update(frame, 0.1);
    expect(factory.createCharacter).toHaveBeenCalledTimes(1);
    expect(scene.children).toEqual([actor.group]);
    expect(actor.group.position.toArray()).toEqual(player.position);
    expect(actor.group.rotation.y).toBe(0.2);
    expect(actor.setAnimation).toHaveBeenCalledWith("swing", 0.3);
    pool.update({ ...frame, players: [{ ...player, motion: "idle", position: [3, 0, 1] }] }, 0.8);
    expect(factory.createCharacter).toHaveBeenCalledTimes(1);
    expect(actor.group.position.x).toBe(3);
    expect(actor.setAnimation).toHaveBeenCalledWith("idle", 0.8);
    pool.update({ ...frame, players: [] }, 0);
    expect(actor.dispose).toHaveBeenCalledTimes(1);
    expect(scene.children).toEqual([]);
    pool.dispose();
    expect(actor.dispose).toHaveBeenCalledTimes(1);
  });

  it("uses anonymous occupancy keys for ownership but a neutral unchanged appearance", () => {
    const factory = {
      createCharacter: vi.fn(() => ({
        group: new Group(),
        setAnimation: vi.fn(),
        dispose: vi.fn(),
      })),
      dispose: vi.fn(),
    };
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    const anonymous = {
      ...player,
      role: "runner" as const,
      anonymousRunner: true as const,
      name: "Unknown runner",
      number: 0,
    };
    const onFirst = { ...anonymous, id: "away:unknown-runner:1", base: 1 };
    const onThird = { ...anonymous, id: "away:unknown-runner:3", base: 3 };
    const frame: BroadcastFrame = { phase: "reset", ball: [0, 1, 0], players: [onFirst] };
    pool.update(frame, 0);
    pool.update({ ...frame, players: [onThird] }, 0);
    expect(factory.createCharacter).toHaveBeenCalledTimes(2);
    expect(factory.createCharacter.mock.calls[0]).toEqual(factory.createCharacter.mock.calls[1]);
    expect(factory.createCharacter).toHaveBeenCalledWith(
      expect.objectContaining({ id: "broadcast:anonymous-runner", anonymous: true }),
    );
    pool.update({ ...frame, players: [onFirst, onThird] }, 0);
    expect(scene.children).toHaveLength(2);
    pool.dispose();
  });

  it("releases actors when appearances change and when disposed", () => {
    const first = { group: new Group(), setAnimation: vi.fn(), dispose: vi.fn() };
    const second = { group: new Group(), setAnimation: vi.fn(), dispose: vi.fn() };
    const factory = {
      createCharacter: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
      dispose: vi.fn(),
    };
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    const frame: BroadcastFrame = { phase: "contact", ball: [0, 1, 0], players: [player] };
    pool.update(frame, 0);
    pool.update({ ...frame, players: [{ ...player, color: "#ffffff" }] }, 0);
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(scene.children).toEqual([second.group]);
    pool.dispose();
    expect(second.dispose).toHaveBeenCalledTimes(1);
    expect(scene.children).toEqual([]);
  });
});
