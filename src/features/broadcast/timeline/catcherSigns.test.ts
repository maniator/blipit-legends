import { getMotionInfo } from "@blipit/scene3d/motion";
import { sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { FINGERS } from "./catcherSigns";
import { recordedPitchOf } from "./recordedPitch";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

/** Naftali, 2026-12-22: "Also the catcher is giving no hand signals" */
vi.setConfig({ testTimeout: 300_000 });

const film = (seed: number): PlayScript[] => {
  let stage: Stage | null = null;
  return playGame(seed).events.map((event) => {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    return script;
  });
};

const pitchOf = ({ event }: PlayScript): PitchType | null =>
  event.kind === "pitch"
    ? (recordedPitchOf(event)?.flight.kind ?? event.pitchType ?? "fastball")
    : null;

/** The catcher's signs before this pitch, and the pitcher's answer to them. */
const talkOf = ({ actors }: PlayScript) => {
  const [catcher, pitcher] = ["C", "P"].map((who) => actors.find(({ role }) => role === who));
  const given = catcher?.segments.find(({ motion }) => motion === "catcher_signs");
  const answer = pitcher?.segments.find(({ motion }) => /^pitch_sign_/.test(motion));
  if (!catcher || !given || !answer) return null;
  return { catcher, given, answer, signs: given.params.signs! };
};

it("gives the sign for the pitch that comes, in time for the pitcher's nod", () => {
  const seen = { pitches: 0, answered: 0, single: 0, rows: 0, shaken: 0 };
  for (const script of [...film(42), ...film(7)]) {
    const pitch = pitchOf(script);
    if (!pitch) continue;
    seen.pitches++;
    const talk = talkOf(script);
    if (!talk) continue;
    seen.answered++;
    const { given, answer, signs } = talk;
    const where = `#${script.event.seq}`;
    const { markers } = getMotionInfo(answer.motion, answer.params);
    const nods = answer.t0 + markers.call!;
    expect(given.t0 + signs[0].at, `${where} looks in`).toBeGreaterThan(answer.t0 + 0.4);
    const last = signs[signs.length - 1];
    const over = given.t0 + last.at + last.shown;
    expect(over, where).toBeLessThan(nods);
    expect(over, where).toBeGreaterThan(nods - 0.2);
    if (answer.motion === "pitch_sign_shake") {
      // Shaken off: something else first, and then what he throws.
      expect(signs.length, where).toBeGreaterThan(1);
      expect(last.fingers, where).toBe(FINGERS[pitch]);
      for (const { fingers } of signs.slice(0, -1)) expect(fingers, where).not.toBe(last.fingers);
      seen.shaken++;
    } else if (script.event.before.baseLayout[1]) {
      expect(
        signs.map(({ fingers }) => fingers),
        where,
      ).toContain(FINGERS[pitch]);
      expect(signs.length, where).toBeGreaterThan(2);
      seen.rows++;
    } else {
      expect(
        signs.map(({ fingers }) => fingers),
        where,
      ).toEqual([FINGERS[pitch]]);
      seen.single++;
    }
  }
  expect(seen.answered / seen.pitches).toBeGreaterThan(0.3);
  expect(seen.single).toBeGreaterThan(20);
  expect(seen.rows).toBeGreaterThan(5);
  expect(seen.shaken).toBeGreaterThan(5);
});

it("holds out as many fingers as the sign has, from the crouch", () => {
  let checked = 0;
  for (const script of film(42)) {
    const talk = talkOf(script);
    if (!talk) continue;
    for (const { at, fingers } of talk.signs) {
      const t = talk.given.t0 + at + 0.08;
      const { pose } = sampleActor(talk.catcher, t);
      const hand = pose.fingers?.[talk.catcher.throws === "R" ? 1 : 0] ?? [];
      const where = `#${script.event.seq} at ${t.toFixed(1)}`;
      expect(hand.filter((straight) => straight > 0.8).length, where).toBe(fingers);
      expect(pose.pelvis[1], where).toBeLessThan(0.65);
      expect(sampleRoot(talk.catcher, t).speed, where).toBeLessThan(0.05);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(20);
});

it("is down in the crouch whenever the pitcher takes a sign", () => {
  let checked = 0;
  for (const script of [...film(42), ...film(7)]) {
    const [catcher, pitcher] = ["C", "P"].map((who) => script.actors.find((a) => a.role === who));
    const answer = pitcher?.segments.find(({ motion }) => /^pitch_sign_/.test(motion));
    if (!catcher || !answer) continue;
    const nods = answer.t0 + getMotionInfo(answer.motion, answer.params).markers.call!;
    expect(sampleActor(catcher, nods).pose.pelvis[1], `#${script.event.seq}`).toBeLessThan(0.65);
    checked++;
  }
  expect(checked).toBeGreaterThan(100);
});
