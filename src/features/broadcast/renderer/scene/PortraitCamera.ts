import { sampleRoot } from "@feat/broadcast/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/types";
import { type PerspectiveCamera, Vector3 } from "three";

const WIDTH = 400;
const HEIGHT = 450;
/** Metres above the ground that the portrait shows: chest to just over the helmet. */
const LOW = 0.95;
const HIGH = 2;
/** The least a portrait may be enlarged from, in screen pixels, before it looks blurry. */
const ENOUGH = 200;
/** How squarely a batter has to face the camera; 1 is head on. */
const FACING = 0.25;

interface Watched {
  script: PlayScript;
  time: number;
  replaying: boolean;
}

/**
 * Takes one still of each batter for the stadium screen, out of a picture that is being shown
 * anyway, so it never costs a second drawing of the park. Call right after drawing.
 */
export class PortraitCamera {
  private taken: string | null = null;
  private readonly top = new Vector3();
  private readonly bottom = new Vector3();
  private readonly toCamera = new Vector3();

  constructor(
    private readonly source: HTMLCanvasElement,
    private readonly deliver: (playerId: string, picture: HTMLCanvasElement) => void,
  ) {}

  watch({ script, time, replaying }: Watched, camera: PerspectiveCamera): void {
    if (replaying || time >= script.revealAt) return;
    const batter = script.actors.find(({ role }) => role === "batter");
    if (!batter?.playerId || batter.playerId === this.taken) return;
    if (time < batter.visible[0] || time > batter.visible[1]) return;
    const { at, yaw } = sampleRoot(batter, time);
    this.toCamera.copy(camera.position).sub(this.bottom.set(at[0], camera.position.y, at[1]));
    this.toCamera.normalize();
    if (this.toCamera.x * Math.sin(yaw) + this.toCamera.z * Math.cos(yaw) < FACING) return;

    this.top.set(at[0], HIGH, at[1]).project(camera);
    this.bottom.set(at[0], LOW, at[1]).project(camera);
    if (this.top.z > 1 || this.bottom.z > 1) return;
    const { width, height } = this.source;
    const y = ((1 - this.top.y) / 2) * height;
    const tall = ((this.top.y - this.bottom.y) / 2) * height;
    const wide = (tall * WIDTH) / HEIGHT;
    const x = ((this.top.x + this.bottom.x + 2) / 4) * width - wide / 2;
    if (tall < ENOUGH || x < 0 || y < 0 || x + wide > width || y + tall > height) return;

    const picture = document.createElement("canvas");
    picture.width = WIDTH;
    picture.height = HEIGHT;
    const ink = picture.getContext("2d");
    // Marked as done first: a device out of canvases should not be asked again every frame.
    this.taken = batter.playerId;
    if (!ink) return;
    ink.drawImage(this.source, x, y, wide, tall, 0, 0, WIDTH, HEIGHT);
    this.deliver(batter.playerId, picture);
  }
}
