import * as React from "react";

import { customTeamToAbbreviation } from "@feat/customTeams/adapters/customTeamAdapter";
import {
  classicContactMs,
  HIT_MS,
  HIT_TYPES,
  hitDistances,
  PITCH_MS,
} from "@feat/gameplay/components/Ball/constants";
import { useGameContext, useSimulationEvent } from "@feat/gameplay/context/index";
import { theme } from "@shared/theme";
import { reducedMotionQuery } from "@shared/utils/mediaQueries";

import type { TeamWithRoster } from "@storage/types";

import { FIELD_HEIGHT, SCORE_HEIGHT, WIDTH } from "./layout";
import type { Picture } from "./picture";
import { broadcastHidden, onBroadcastVisibility, requestBroadcastFrame } from "./visibility";

const { colors } = theme;

function diamond(ctx: CanvasRenderingContext2D, bases: boolean[]) {
  ctx.fillStyle = colors.bgGame;
  ctx.fillRect(0, SCORE_HEIGHT, WIDTH, FIELD_HEIGHT);
  ctx.save();
  ctx.translate(WIDTH / 2, SCORE_HEIGHT + FIELD_HEIGHT - 9);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 166, -Math.PI * 0.75, -Math.PI * 0.25);
  ctx.fillStyle = colors.fieldGrass;
  ctx.fill();
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = colors.fieldDirt;
  ctx.fillRect(-80, -80, 80, 80);
  ctx.fillStyle = colors.fieldGrass;
  ctx.fillRect(-66, -66, 52, 52);
  ctx.fillStyle = colors.fieldDirt;
  ctx.beginPath();
  ctx.arc(-40, -40, 13, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle =
      i === 0 ? colors.textPrimary : bases[i - 1] ? colors.baseOccupied : colors.baseAway;
    ctx.fillRect(i === 2 || i === 3 ? -84 : -4, i === 1 || i === 2 ? -84 : -4, 8, 8);
  }
  ctx.restore();
}

interface Props {
  picture: Picture;
  customTeams: readonly TeamWithRoster[];
}

/** Classic uses DOM/CSS, which can't be captured as a video. Project its
 * diamond once per change and animate only a fresh physical pitch. No
 * independent game clock, announcements, state dispatch or idle loop. */
export default function ClassicPicture({ picture, customTeams }: Props) {
  const state = useGameContext();
  const event = useSimulationEvent();
  const initial = React.useRef(event?.sequence);
  const { baseLayout, gameInstanceId, pitchKey } = state;
  const bases = React.useMemo(() => baseLayout.map(Boolean), [baseLayout]);
  React.useLayoutEffect(() => {
    picture.setScore({
      ...state,
      bases,
      teamAbbreviations: [
        customTeamToAbbreviation(state.teams[0], customTeams),
        customTeamToAbbreviation(state.teams[1], customTeams),
      ],
    });
  }, [state, bases, picture, customTeams]);
  React.useLayoutEffect(() => {
    const { ctx } = picture;
    diamond(ctx, bases);
    if (
      !event ||
      initial.current === event.sequence ||
      event.after.gameInstanceId !== gameInstanceId ||
      event.after.pitchKey !== pitchKey ||
      window.matchMedia?.(reducedMotionQuery).matches
    )
      return;
    const contact = classicContactMs(event.outcome);
    if (contact === null) return;
    const hit = HIT_TYPES[event.outcome.kind];
    const distance = hit === undefined ? 0 : hitDistances[hit];
    const duration = distance ? HIT_MS : PITCH_MS;
    const start = performance.now();
    let cancel: (() => void) | undefined;
    let previous = -Infinity;
    const sample = (now: number) => {
      const elapsed = Math.max(0, now - start);
      if (elapsed >= duration || broadcastHidden()) {
        diamond(ctx, bases);
        return;
      }
      if (now - previous >= 32) {
        previous = now;
        const progress = Math.min(1, elapsed / (distance ? duration * 0.8 : contact));
        const offset = distance
          ? Math.min(166, distance * 0.55) * (1 - (1 - progress) ** 2)
          : 56 * (1 - progress ** 2);
        const fade = distance ? duration * 0.8 : contact;
        diamond(ctx, bases);
        ctx.save();
        ctx.globalAlpha = Math.min(1, (duration - elapsed) / (duration - fade));
        ctx.fillStyle = colors.textPrimary;
        ctx.beginPath();
        ctx.arc(
          WIDTH / 2,
          SCORE_HEIGHT + FIELD_HEIGHT - 9 - offset,
          distance ? 5 - progress * 2 : 3 + progress * 2,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }
      cancel = requestBroadcastFrame(sample);
    };
    const reschedule = () => {
      cancel?.();
      sample(performance.now());
    };
    reschedule();
    const unsubscribe = onBroadcastVisibility(reschedule);
    return () => {
      unsubscribe();
      cancel?.();
    };
  }, [picture, bases, event, pitchKey, gameInstanceId]);
  return null;
}
