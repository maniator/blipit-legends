import {
  closeMic,
  level,
  masterVolume,
  onAir,
  takeMic,
  updateMix,
} from "@feat/gameplay/broadcast/commentary/microphone";
import type { Announcers, CommentaryPlan, Role } from "@feat/gameplay/broadcast/commentary/types";
import { availableClip } from "@feat/gameplay/broadcast/commentary/voiceBank";

export { setSpeechRate } from "@feat/gameplay/broadcast/commentary/device";
export { masterVolume as getAnnouncementVolume, onAir as isAnnouncementPlaying };

const synth = window.speechSynthesis;
let timer: ReturnType<typeof setTimeout> | undefined;
let watchdog: ReturnType<typeof setTimeout> | undefined;
let batch: string[] = [];
let ignoreStaleFlags = false;
let interlude: "flight" | "tradition" | "preview" | undefined;
let pendingTradition: keyof typeof traditions | undefined;
export type PreviewResult = "busy" | "muted" | "unavailable" | "done";
interface Preview {
  recorded: boolean;
  text?: string;
  onFinish: (result: PreviewResult) => void;
}
let preview: Preview | undefined;

function clearSpeech(result: PreviewResult = "done") {
  clearTimeout(timer);
  clearTimeout(watchdog);
  timer = watchdog = interlude = undefined;
  pendingTradition = undefined;
  batch = [];
  const old = preview;
  preview = undefined;
  old?.onFinish(result);
}

function stop(result: PreviewResult) {
  closeMic();
  clearSpeech(result);
  ignoreStaleFlags = Boolean(synth?.speaking || synth?.pending);
}

export function cancelAnnouncements() {
  stop("done");
}

export function setAnnouncementVolume(value: number, mix?: Announcers) {
  if (updateMix(value, mix)) cancelAnnouncements();
}

export function isSpeechPending(): boolean {
  // Optional intros, flight reactions and previews yield to gameplay. They
  // still duck the crowd, but can never hold the autoplay gate open.
  if (interlude) return false;
  const busy = Boolean(synth?.speaking || synth?.pending);
  if (!busy) ignoreStaleFlags = false;
  return timer !== undefined || onAir() || (busy && !ignoreStaleFlags);
}

export const canAnnounce = () => !isSpeechPending();

function hasAnalysis(plan: CommentaryPlan) {
  return level("analyst") > 0 && Boolean(plan.analysis || plan.recordings?.analysis);
}

function speak(plan: CommentaryPlan, role: Role) {
  timer = undefined;
  const lead = role === "lead";
  if (!level(role)) {
    if (lead && hasAnalysis(plan)) speak(plan, "analyst");
    else clearSpeech();
    return;
  }
  takeMic({
    role,
    energy: plan.energy,
    clip: lead ? plan.recordings?.call : plan.recordings?.analysis,
    text: lead ? plan.call : plan.analysis,
    finish(played) {
      if (pendingTradition) {
        const kind = pendingTradition;
        clearSpeech();
        interlude = "tradition";
        timer = setTimeout(() => startTradition(kind), 180);
        return;
      }
      if (!played) return stop("unavailable");
      if (!lead || !hasAnalysis(plan)) return clearSpeech();
      timer = setTimeout(() => speak(plan, "analyst"), plan.energy === "excited" ? 400 : 260);
    },
  });
}

/** One exchange owns the channel until its last speaker finishes. A winding
 * play can itself take several seconds before the first line is due. */
export function speakCommentary(plan: CommentaryPlan): void {
  if (interlude || isSpeechPending()) cancelAnnouncements();
  if (
    (!level("lead") && !hasAnalysis(plan)) ||
    (!plan.recordings && (!synth?.speak || typeof SpeechSynthesisUtterance === "undefined"))
  )
    return;
  watchdog = setTimeout(cancelAnnouncements, plan.delayMs + 7600);
  const first = level("lead") ? "lead" : "analyst";
  if (plan.delayMs) timer = setTimeout(() => speak(plan, first), plan.delayMs);
  else speak(plan, first);
}

function canInterject() {
  return !document.hidden && !interlude && !isSpeechPending() && level("lead") > 0;
}

export function callFlight(kind: "deepFlight" | "inTheGap") {
  const clip = availableClip(kind);
  if (!clip || !canInterject()) return;
  interlude = "flight";
  watchdog = setTimeout(cancelAnnouncements, 3000);
  takeMic({ role: "lead", energy: "excited", clip, finish: () => clearSpeech() });
}

export function cancelFlight() {
  if (interlude === "flight") cancelAnnouncements();
}

const traditions = {
  pregame: "Welcome to the ballpark. We're just about ready for baseball!",
  stretch: "Time to get up and stretch. It's the middle of the seventh.",
  extras: "Nine innings weren't enough. We're headed to extras!",
};

export function callTradition(kind: keyof typeof traditions) {
  // The inning break may begin while the third out is still on air. Let the
  // speaker finish, then yield the analyst's slot rather than talking over it.
  if (kind !== "pregame" && !document.hidden && level("lead") && isSpeechPending()) {
    pendingTradition = kind;
    return;
  }
  if (!canInterject()) return;
  interlude = "tradition";
  startTradition(kind);
}

function startTradition(kind: keyof typeof traditions) {
  if (document.hidden || !level("lead")) return clearSpeech();
  watchdog = setTimeout(cancelAnnouncements, 5600);
  takeMic({
    role: "lead",
    energy: "normal",
    clip: availableClip(kind),
    text: traditions[kind],
    finish: () => clearSpeech(),
  });
}

export function cancelTradition() {
  pendingTradition = undefined;
  if (interlude === "tradition") cancelAnnouncements();
}

/** Audition only on request. Stop is scoped to this particular preview. */
export function previewAnnouncer(role: Role, request: Preview) {
  if (preview) cancelAnnouncements();
  if (!level(role)) request.onFinish("muted");
  else if (document.hidden || interlude || isSpeechPending()) request.onFinish("busy");
  else {
    interlude = "preview";
    preview = request;
    watchdog = setTimeout(() => stop("unavailable"), 6000);
    const lead = role === "lead";
    const sample = availableClip(lead ? "previewLead" : "previewColor");
    takeMic({
      role,
      energy: lead ? "excited" : "normal",
      clip: request.recorded ? (sample ?? (lead ? "double" : "doublePlayThreat")) : undefined,
      text:
        request.text ??
        (lead
          ? "Extra bases! In at second with a double!"
          : "With a runner on first, the double play is an option."),
      finish: (played) => clearSpeech(played ? "done" : "unavailable"),
    });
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
