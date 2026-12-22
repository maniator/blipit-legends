import type { Vec3 } from "@feat/broadcast/field/geometry";
import { contactOf } from "@feat/broadcast/timeline/contact";
import { sampleBall, sampleRoot } from "@feat/broadcast/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/types";
import type { PerspectiveCamera } from "three";

import type { Seat } from "../ballpark/stands";
import type { Attention } from "./gaze";
import { SeatCamera } from "./SeatCamera";
import type { SeatChoice } from "./seats";
import { seatFor } from "./seats";

/** Seconds to look up and find the ball after hearing the bat. */
const NOTICE = 0.1;
/**
 * Metres in front of the eyes where the picture starts. The crowd keeps farther away than this
 * (`crowd/clearance.ts`), so that nobody is ever cut open; much less would make far lines flicker.
 */
export const SEAT_NEAR = 0.25;

/** The ball once it is hit, for as long as the play has one. Never anything about the outcome. */
export const ballToFollow = (script: PlayScript, time: number): Vec3 | null => {
  if (time < contactOf(script) + NOTICE || time > script.duration) return null;
  return sampleBall(script, time);
};

/** Metres above the ground at which people look at somebody. */
const CHEST = 1.2;

/** A new pitcher, from the bullpen all the way in: everybody in the park turns to see who it is. */
export const pitcherToFollow = ({ actors, event }: PlayScript, time: number): Vec3 | null => {
  if (event.kind !== "pitching_change") return null;
  const track = actors.find(({ role }) => role === "relief");
  if (!track) return null;
  const [x, z] = sampleRoot(track, time).at;
  return [x, CHEST, z];
};

/** Watching from the stands: nothing exists until somebody takes a seat. */
export class SeatView {
  private view: SeatCamera | null = null;
  private listeners = new Set<() => void>();
  private still = false;
  private covered = false;
  private disposed = false;
  private last = 0;
  private readonly usualNear: number;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly onSeat: (seat: Seat | null) => void = () => {},
  ) {
    this.usualNear = camera.near;
  }

  get taken(): boolean {
    return this.view !== null;
  }

  /** Null leaves the stands. */
  sit(choice: SeatChoice | null): void {
    if (this.disposed) return;
    if (!choice) {
      if (!this.view) return;
      this.onSeat(null);
      this.view.dispose();
      this.view = null;
      this.camera.near = this.usualNear;
      this.camera.updateProjectionMatrix();
      this.listeners.forEach((listener) => listener());
      return;
    }
    const seat = seatFor(choice);
    // First, so that whoever had the canvas gives it back before the seat takes it.
    this.onSeat(seat);
    const notify = () => this.listeners.forEach((listener) => listener());
    this.view ??= new SeatCamera(this.camera, this.canvas, notify, this.still);
    this.view.covered = this.covered;
    this.view.sit(seat);
    notify();
    this.camera.near = SEAT_NEAR;
  }

  /** Motion that would bother this viewer: the head no longer turns by itself. */
  setStill(still: boolean): void {
    this.still = still;
    if (this.view) this.view.still = still;
  }

  /** False while a replay has the picture, so that input meant for it does not turn the head. */
  setActive(active: boolean): void {
    this.view?.setActive(active);
  }

  setCovered(covered: boolean): void {
    this.covered = covered;
    if (this.view) this.view.covered = covered;
  }

  look(attention: Exclude<Attention, "own">): void {
    this.view?.look(attention);
  }

  /** Whether the picture is what they see through binoculars. */
  binoculars = (): boolean => this.view?.glasses ?? false;

  attention = (): Attention => this.view?.attention ?? "play";

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** `dt` is zero while the broadcast is paused, but a head can still turn then. */
  update(frame: { script: PlayScript; time: number } | null, dt: number): void {
    const now = performance.now();
    const seconds = dt || Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const follow =
      frame &&
      (pitcherToFollow(frame.script, frame.time) ?? ballToFollow(frame.script, frame.time));
    this.view?.update(follow, seconds, frame?.script.event.kind === "steal");
  }

  dispose(): void {
    this.disposed = true;
    this.view?.dispose();
    this.view = null;
    this.listeners.clear();
  }
}
