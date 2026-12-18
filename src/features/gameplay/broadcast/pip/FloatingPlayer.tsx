import * as React from "react";
import { createPortal } from "react-dom";

import { StyleSheetManager } from "styled-components";

import { DecisionButton, Notice, PictureHost, Player, Transport } from "./styles";
import type { FloatingControls, FloatingSession } from "./useFloatingPlayer";

interface Props extends FloatingControls {
  session: FloatingSession;
  paused: boolean;
  gameOver: boolean;
  close: () => void;
  restore: () => void;
  away: boolean;
}

function Action({
  label,
  path,
  onClick,
  disabled,
}: {
  label: string;
  path: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        width="21"
        height="21"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </button>
  );
}

/** Portal only the picture and actions. The game, mixer and field renderer
 * keep the same React owner when this view moves across screens. */
export function FloatingPlayer({
  session,
  muted,
  setMuted,
  paused,
  setPaused,
  decision,
  gameOver,
  close,
  restore,
  away,
}: Props) {
  const { picture, destination } = session;
  const [top, setTop] = React.useState(false);
  const attach = React.useCallback(
    (host: HTMLDivElement | null) => {
      if (host) host.append(picture.canvas);
      else picture.canvas.remove();
    },
    [picture],
  );
  if (!destination || (destination.kind === "video" && !away)) return null;
  const external = destination.kind === "document";
  const target = external ? destination.window.document : document;
  const player = (
    <Player
      data-testid="floating-player"
      data-destination={destination.kind}
      aria-label="Floating baseball broadcast"
      $external={external}
      $top={top}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
    >
      {destination.kind !== "video" && <PictureHost ref={attach} />}
      {decision ? (
        <DecisionButton type="button" onClick={restore}>
          Decision needed · Return to game
        </DecisionButton>
      ) : (
        destination.kind === "inline" && (
          <Notice role="status">Mini player · In this tab only</Notice>
        )
      )}
      <Transport>
        <Action
          label={paused ? "Resume game" : "Pause game"}
          path={paused ? "M6 4 L19 12 L6 20 Z" : "M8 5 V19 M16 5 V19"}
          onClick={() => setPaused(!paused)}
          disabled={decision || gameOver}
        />
        <Action
          label={muted ? "Unmute broadcast" : "Mute broadcast"}
          path={`M3 9 H7 L12 5 V19 L7 15 H3 Z ${muted ? "M16 9 L22 15 M16 15 L22 9" : "M16 9 Q19 12 16 15 M19 6 Q24 12 19 18"}`}
          onClick={() => setMuted(!muted)}
        />
        {!external && (
          <Action
            label={top ? "Move player to bottom" : "Move player to top"}
            path={
              top
                ? "M5 20 H19 M12 4 V15 M7 10 L12 15 L17 10"
                : "M5 4 H19 M12 20 V9 M7 14 L12 9 L17 14"
            }
            onClick={() => setTop((value) => !value)}
          />
        )}
        <Action
          label="Return to game"
          path="M9 4 H4 V9 M15 4 H20 V9 M9 20 H4 V15 M15 20 H20 V15"
          onClick={restore}
        />
        <Action label="Close player" path="M5 5 L19 19 M19 5 L5 19" onClick={close} />
      </Transport>
    </Player>
  );
  return createPortal(
    external ? <StyleSheetManager target={target.head}>{player}</StyleSheetManager> : player,
    target.body,
  );
}
