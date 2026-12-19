import { type Break, intermission } from "@feat/gameplay/broadcast/commentary/intermission";
import {
  closeMic,
  level,
  masterVolume,
  onAir,
  studioVoice,
  takeMic,
  updateMix,
} from "@feat/gameplay/broadcast/commentary/microphone";
import { neuralAvailable, prepareNamePreview } from "@feat/gameplay/broadcast/commentary/neural";
import { discardWalkup, introduce, walkupDurationMs } from "@feat/gameplay/broadcast/commentary/pa";
import { type FlightCall, flightText } from "@feat/gameplay/broadcast/commentary/performance";
import type { Announcers, CommentaryPlan, Role } from "@feat/gameplay/broadcast/commentary/types";
import {
  availableClip,
  availableLocalFlight,
  getBoothStatus,
} from "@feat/gameplay/broadcast/commentary/voiceBank";
import { broadcastHidden } from "@feat/gameplay/broadcast/pip/visibility";

export { setSpeechRate } from "@feat/gameplay/broadcast/commentary/device";
export { prepareWalkup } from "@feat/gameplay/broadcast/commentary/pa";
export { masterVolume as getAnnouncementVolume, onAir as isAnnouncementPlaying };

const synth = window.speechSynthesis;
let timer: ReturnType<typeof setTimeout> | undefined;
let watchdog: ReturnType<typeof setTimeout> | undefined;
let deadline: number | undefined;
let batch: string[] = [];
let ignoreStaleFlags = false;
let interlude: "flight" | "tradition" | "opening" | "preview" | "walkup" | undefined;
let pendingTradition: Break | undefined;
let walkup: { line: string; until: number; restMs: number } | undefined;
let finishingInRest = false;
let paTimer: ReturnType<typeof setTimeout> | undefined;

function dropEntrance() {
  clearTimeout(paTimer);
  walkup = paTimer = undefined;
}
export type PreviewResult = "busy" | "muted" | "unavailable" | "done";
interface Preview {
  recorded: boolean;
  text?: string;
  onFinish: (result: PreviewResult) => void;
}
let preview: Preview | undefined;
let cancelName: (() => void) | undefined;

function clearSpeech(result: PreviewResult = "done") {
  const waiting = walkup;
  dropEntrance();
  if (waiting && !pendingTradition && result === "done") {
    // Give the final word a little space. This is never an autoplay gate.
    paTimer = setTimeout(() => {
      paTimer = undefined;
      const remaining = waiting.until - performance.now();
      if (remaining > 0) callWalkup(waiting.line, remaining, waiting.restMs);
    }, 170);
  }
  clearTimeout(timer);
  clearTimeout(watchdog);
  timer = watchdog = interlude = undefined;
  finishingInRest = false;
  deadline = undefined;
  pendingTradition = undefined;
  batch = [];
  const old = preview;
  preview = undefined;
  cancelName?.();
  cancelName = undefined;
  old?.onFinish(result);
}

function stop(result: PreviewResult) {
  dropEntrance();
  closeMic();
  clearSpeech(result);
  ignoreStaleFlags = Boolean(synth?.speaking || synth?.pending);
}

export function cancelAnnouncements() {
  discardWalkup();
  stop("done");
}

export function setAnnouncementVolume(value: number, mix?: Announcers) {
  if (updateMix(value, mix)) cancelAnnouncements();
}

export function isSpeechPending(): boolean {
  // Optional intros, flight reactions and previews yield to gameplay. They
  // still duck the crowd, but can never hold the autoplay gate open.
  if (interlude) return interlude === "opening";
  const busy = Boolean(synth?.speaking || synth?.pending);
  if (!busy) ignoreStaleFlags = false;
  return timer !== undefined || onAir() || (busy && !ignoreStaleFlags);
}

export const canAnnounce = () => !isSpeechPending();

function hasAnalysis(plan: CommentaryPlan) {
  return (
    level("analyst") > 0 &&
    Boolean(
      plan.analysis || plan.recordings?.analysis || (!level("lead") && plan.recordings?.detail),
    )
  );
}

function speak(plan: CommentaryPlan, role: Role, answered = false) {
  timer = undefined;
  const lead = role === "lead";
  if (!level(role)) {
    if (lead && hasAnalysis(plan)) speak(plan, "analyst");
    else clearSpeech();
    return;
  }
  takeMic({
    role,
    deadline,
    scoreReply:
      !lead &&
      answered &&
      Boolean(plan.recordings?.detail) &&
      ["walkOff", "walkOffHomer", "bigHomer", "gone", "grandSlam"].includes(
        plan.recordings?.call ?? "",
      ),
    energy: plan.energy,
    clip: lead ? plan.recordings?.call : plan.recordings?.analysis,
    text: lead ? plan.call : (plan.analysis ?? plan.recordings?.detail),
    finish(played, recorded) {
      if (pendingTradition) {
        const kind = pendingTradition;
        clearSpeech();
        interlude = "tradition";
        timer = setTimeout(() => startTradition(kind), 180);
        return;
      }
      if (!played) return stop("unavailable");
      if (!lead && answered) plan.afterReply?.();
      const prompt = recorded && plan.recordings?.prompt;
      if (lead && prompt) {
        timer = setTimeout(() => {
          timer = undefined;
          if (!level("lead") || !level("analyst")) return clearSpeech();
          takeMic({
            role: "lead",
            deadline,
            energy: plan.energy,
            clip: prompt,
            finish(asked) {
              if (!asked) return clearSpeech();
              timer = setTimeout(() => speak(plan, "analyst", true), plan.handoffMs ?? 220);
            },
          });
        }, 110);
        return;
      }
      const detail = recorded && plan.recordings?.detail;
      const follow = recorded && plan.recordings?.follow;
      if (lead && follow) {
        const next = {
          call: plan.recordings?.detail ?? plan.analysis ?? "",
          recordings: { call: follow },
          delayMs: 0,
          energy: plan.energy,
        };
        timer = setTimeout(() => speak(next, "lead"), plan.handoffMs ?? 280);
        return;
      }
      // A short studio interjection never replaces a final score or a
      // substitution identity, including when the analyst is switched off.
      if (lead && detail && !level("analyst")) {
        timer = setTimeout(
          () => speak({ call: detail, delayMs: 0, energy: plan.energy }, "lead"),
          plan.handoffMs ?? 260,
        );
        return;
      }
      const next = detail ? { ...plan, analysis: detail } : plan;
      if (!lead || !hasAnalysis(next)) return clearSpeech();
      timer = setTimeout(
        () => speak(next, "analyst", true),
        plan.handoffMs ?? (plan.energy === "excited" ? 400 : 260),
      );
    },
  });
}

/** One exchange owns the channel until its last speaker finishes. A winding
 * play can itself take several seconds before the first line is due. */
export function speakCommentary(plan: CommentaryPlan): void {
  dropEntrance();
  if (interlude || isSpeechPending()) cancelAnnouncements();
  if (
    (!level("lead") && !hasAnalysis(plan)) ||
    (!plan.recordings &&
      !neuralAvailable() &&
      (!synth?.speak || typeof SpeechSynthesisUtterance === "undefined"))
  )
    return;
  const budget = plan.delayMs + (plan.exchangeMs ?? 7600);
  deadline = performance.now() + budget;
  watchdog = setTimeout(cancelAnnouncements, budget);
  const first = level("lead") ? "lead" : "analyst";
  if (plan.delayMs) timer = setTimeout(() => speak(plan, first), plan.delayMs);
  else speak(plan, first);
}

function canInterject() {
  return !broadcastHidden() && !interlude && !isSpeechPending() && level("lead") > 0;
}

export function callFlight(kind: FlightCall) {
  if (!canInterject()) return;
  interlude = "flight";
  watchdog = setTimeout(cancelAnnouncements, 3000);
  takeMic({
    role: "lead",
    energy: "excited",
    clip: availableClip(kind),
    localFlight: availableLocalFlight(kind),
    text: flightText[kind],
    finish: () => clearSpeech(),
  });
}

export function cancelFlight() {
  if (interlude === "flight") cancelAnnouncements();
}

/** The entrance starts the PA clock. Only the end of a measured reading
 * may use the existing rest. The next delivery always takes precedence. */
export function callWalkup(line?: string, entranceMs = Infinity, restMs = 0) {
  dropEntrance();
  if (!line || broadcastHidden() || !level("lead") || interlude) return;
  if (isSpeechPending()) {
    if (Number.isFinite(entranceMs) && entranceMs > 0 && deadline !== undefined)
      walkup = { line, until: performance.now() + entranceMs, restMs };
    return;
  }
  const duration = walkupDurationMs(line);
  const grace = duration === undefined ? 0 : Math.min(1000, Math.max(0, restMs - 250));
  const budget = Math.min(5200, entranceMs + grace);
  // Retain the four-second reserve for unmeasured device voices. A failed
  // mixer must not start an unbounded fallback in a shorter window.
  const required = duration === undefined ? 4000 : duration + 120;
  if (required > budget) return;
  finishingInRest = required > entranceMs;
  interlude = "walkup";
  watchdog = setTimeout(cancelAnnouncements, budget);
  introduce(line, () => clearSpeech(), finishingInRest || entranceMs < 4000);
}

export function cancelWalkup({ allowFinish = false } = {}) {
  dropEntrance();
  discardWalkup();
  if (allowFinish && finishingInRest) return;
  if (interlude === "walkup") cancelAnnouncements();
}

/** Called during the scoreboard cutaway, after the third out. The seventh
 * and the start of extras have longer, separately directed introductions. */
export function callInningBreak(inning: number, atBat: 0 | 1) {
  if (!canInterject() || inning < 1 || inning > 9 || !Number.isInteger(inning)) return;
  if ((!atBat && inning === 7) || (atBat && inning === 9)) return;
  const clip = availableClip(`${atBat ? "end" : "middle"}${inning}`);
  if (!clip) return;
  interlude = "tradition";
  watchdog = setTimeout(cancelAnnouncements, 3500);
  takeMic({
    role: "lead",
    energy: "calm",
    clip,
    text: `${atBat ? "End" : "Middle"} of inning ${inning}.`,
    finish: () => clearSpeech(),
  });
}

export function callTradition(kind: Break, classic = false) {
  // The inning break may begin while the third out is still on air. Let the
  // speaker finish, then yield the analyst's slot rather than talking over it.
  if (
    (kind === "stretch" || kind === "extras") &&
    !broadcastHidden() &&
    level("lead") &&
    isSpeechPending()
  ) {
    pendingTradition = kind;
    return;
  }
  if (!canInterject()) return;
  // Classic has no establishing shot to hold the first pitch. Only the
  // opening can use its existing bounded autoplay speech gate.
  interlude = classic && kind === "pregame" ? "opening" : "tradition";
  startTradition(kind);
}

function startTradition(kind: Break, checks = 0) {
  if (broadcastHidden() || !level("lead")) return clearSpeech();
  // Let the first MP3 decode finish before choosing voices. Skip a late
  // introduction instead of naming the wrong booth or missing the walk-up.
  const opening = kind === "pregame";
  if (opening && studioVoice("lead") && getBoothStatus() === "loading") {
    if (checks >= 10) return clearSpeech();
    timer = setTimeout(() => startTradition(kind, checks + 1), 100);
    return;
  }
  const studioOpening = opening && getBoothStatus() === "ready";
  const budget = kind === "stretch" ? 8700 : 6900;
  deadline = performance.now() + budget;
  watchdog = setTimeout(cancelAnnouncements, budget);
  const turns = intermission(kind, level("analyst") > 0);
  function next() {
    timer = undefined;
    const line = turns.shift();
    if (!line || broadcastHidden() || !level(line.role)) return clearSpeech();
    takeMic({
      ...line,
      deadline,
      // Keep both readings from the same session even if neural becomes
      // available between them. The bank is scoped to the selected pair.
      text: studioOpening && line.clip && studioVoice(line.role) ? undefined : line.text,
      finish(played) {
        if (!played || !turns.length) return clearSpeech();
        timer = setTimeout(next, kind === "stretch" ? 360 : 210);
      },
    });
  }
  next();
}

export function cancelTradition() {
  pendingTradition = undefined;
  if (interlude === "tradition" || interlude === "opening") cancelAnnouncements();
}

/** Audition only on request. Stop is scoped to this particular preview. */
export function previewAnnouncer(role: Role, request: Preview) {
  if (preview) cancelAnnouncements();
  if (!level(role)) request.onFinish("muted");
  else if (broadcastHidden() || interlude || isSpeechPending()) request.onFinish("busy");
  else {
    interlude = "preview";
    preview = request;
    watchdog = setTimeout(() => stop("unavailable"), 6000);
    const lead = role === "lead";
    const line = {
      role,
      energy: !request.text && lead ? "excited" : "normal",
      text:
        request.text ??
        (lead
          ? "Extra bases! In at second with a double!"
          : "With a runner on first, the double play is an option."),
    } as const;
    function start() {
      if (preview !== request) return;
      if (!level(role) || broadcastHidden()) return clearSpeech("muted");
      clearTimeout(watchdog);
      watchdog = setTimeout(() => stop("unavailable"), 6000);
      takeMic({
        ...line,
        clip:
          request.recorded && !request.text ? (lead ? "previewLead" : "previewColor") : undefined,
        finish: (played) => clearSpeech(played ? "done" : "unavailable"),
      });
    }
    if (request.recorded && studioVoice(role)) cancelName = prepareNamePreview(line, start);
    if (!cancelName) start();
  }
  return () => {
    if (preview === request) cancelAnnouncements();
  };
}

/** Compatibility for legacy callers. Raw announcements cannot interleave
 * with a live play or an analyst handoff. */
export function announce(message: string, opts?: { preprocessor?: (text: string) => string }) {
  if (!masterVolume() || watchdog !== undefined) return;
  const processed = opts?.preprocessor ? opts.preprocessor(message) : message;
  const text = processed
    .replace(/={2,}/g, "")
    .replace(/^[\s\-|]+$/, "")
    .trim();
  if (!text) return;
  batch.push(text);
  if (batch.length > 6) batch.shift();
  if (timer === undefined)
    timer = setTimeout(() => {
      const call = batch.join(". ");
      batch = [];
      timer = undefined;
      speakCommentary({ call, energy: "normal", delayMs: 0 });
    }, 50);
}
