import skeletonRest from "@feat/broadcast/motion/skeletonRest.json";
import type { MouthAct, MouthHabit } from "@feat/broadcast/renderer/types";
import { Bone, Group, type Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import type { PartGeometry } from "../assets";
import { settleHead } from "../head";
import { lipsOf } from "./lips";
import { bubbleSize, mouthAt } from "./mouth";
import { MouthProps } from "./MouthProps";

const joint = new Vector3(...skeletonRest.bones.head.position);
const calm = (time: number) => ({ mood: "calm", intensity: 0, time }) as const;
const jaw = (id: string, habit: MouthHabit, time: number) =>
  mouthAt(id, habit, calm(time)).shapes.open ?? 0;

describe("mouths", () => {
  it("grows a bubble, pops it and pulls it in", () => {
    const sizes = [0, 0.5, 1, 1.9, 2.1].map((at) => bubbleSize({ kind: "bubble", at, seconds: 2 }));
    expect(sizes[0]).toBe(0);
    expect(sizes[1]).toBeGreaterThan(0);
    expect(sizes[2]).toBeGreaterThan(sizes[1]);
    expect(sizes[3]).toBeGreaterThan(0.9);
    expect(sizes[4]).toBe(0);
  });

  it("purses the lips for a spit just before it leaves", () => {
    const at = (moment: number) =>
      mouthAt("ann", { chewing: null, act: { kind: "spit", at: moment, seconds: 1 } }, calm(5));
    expect(at(-0.05).shapes.pucker).toBeGreaterThan(0.8);
    expect(at(0.5).shapes.pucker).toBeLessThan(0.05);
    expect(at(-1).takes).toBe(0);
  });

  it("chews at everyone's own pace, and stops to shout", () => {
    const gum: MouthHabit = { chewing: "gum", act: null };
    const together = Array.from({ length: 40 }, (_, i) => i * 0.1).filter(
      (t) => Math.abs(jaw("ann", gum, t) - jaw("bo", gum, t)) < 0.01,
    );
    expect(together.length).toBeLessThan(10);
    const loud = { mood: "shouting", intensity: 1, time: 3 } as const;
    expect(mouthAt("ann", gum, loud).shapes).toEqual({});
  });
});

describe("what leaves the mouth", () => {
  const setUp = () => {
    const [body, head] = [new Group(), new Bone()];
    head.position.y = 1.6;
    body.add(head);
    const props = new MouthProps("ann", body, head, new Vector3(0, 0, 0.12));
    const show = (act: MouthAct, time: number) =>
      props.update({ ...calm(time), lookAt: null, habit: { chewing: null, act } });
    const visible = () =>
      [...head.children, ...body.children].filter((o) => o !== head && o.visible) as Mesh[];
    return { body, head, props, show, visible };
  };

  it("holds a bubble the size of a real one on the lips until it pops", () => {
    const { show, visible, head } = setUp();
    show({ kind: "bubble", at: 1.95, seconds: 2 }, 10);
    const [ball] = visible();
    expect(ball.parent).toBe(head);
    expect(ball.scale.x).toBeGreaterThan(0.018);
    expect(ball.scale.x).toBeLessThan(0.04);
    show({ kind: "bubble", at: 2.4, seconds: 2 }, 10.45);
    expect(visible()).toEqual([]);
  });

  it("drops what is spat out to the ground, ahead of the player", () => {
    const { show, visible } = setUp();
    show({ kind: "spit", at: 0.05, seconds: 1 }, 10);
    const early = visible()[0].position.clone();
    show({ kind: "spit", at: 0.4, seconds: 1 }, 10.35);
    const late = visible()[0].position.clone();
    expect(late.z).toBeGreaterThan(early.z + 0.5);
    expect(late.y).toBeLessThan(early.y);
    show({ kind: "spit", at: 1, seconds: 1 }, 10.95);
    expect(visible()).toEqual([]);
  });

  it("leaves nothing behind", () => {
    const { show, props, body, head } = setUp();
    show({ kind: "shell", at: 0.1, seconds: 1 }, 4);
    props.dispose();
    expect(head.children).toEqual([]);
    expect(body.children).toEqual([head]);
  });
});

it("finds the lips where the head sits, not where the model files have it", () => {
  const mouth = new Float32Array([0, 1.66, 0.11]);
  const head = {
    position: mouth,
    shapes: new Map([["pucker", new Float32Array([0, 0, 0.01])]]),
  } as unknown as PartGeometry;
  const other = { ...head, position: new Float32Array([0, 1.67, 0.11]) } as PartGeometry;
  const [, low, front] = settleHead(mouth);
  const [, high] = settleHead(other.position);
  const lips = lipsOf(head);
  expect(lipsOf(other).y - lips.y).toBeCloseTo(high - low, 6);
  expect(lips.y + joint.y).toBeCloseTo(low, 5);
  expect(lips.z + joint.z).toBeCloseTo(front + 0.0105, 5);
});
