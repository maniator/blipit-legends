import * as React from "react";

import {
  type UniformPlayer,
  type UniformScene,
  type UniformTeam,
} from "@blipit/scene3d/renderer/UniformScene";
import { drawUniformLogos } from "@feat/teamLogos/drawUniformLogos";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";

import { QuietButton } from "../shared.styles";
import {
  CanvasHolder,
  EquipmentButton,
  FaceButton,
  ModelFrame,
  ModelNote,
  ModelPicture,
  PreviewActions,
  StandIn,
  TurnButton,
  TurnButtons,
} from "./styles";

type Status = "loading" | "ready" | "failed";
const RADIANS = Math.PI / 180;
const TURN = 45;
const DRESS_DELAY = 250;

type Props = UniformTeam & {
  /** One player at home, or two: at home and on the road. A team without any has samples. */
  players?: readonly UniformPlayer[];
  /** Says who is in the picture, for everyone who can't see it. */
  label: string;
  /** Offer a close-up when editing one player's appearance. */
  allowFaceZoom?: boolean;
  equipmentAction?: { label: string; onClick: () => void };
  /** A drawing to look at while the players load, or if they can't. */
  children?: React.ReactNode;
};

type PlayersProps = Props & { onRetry: () => void };

const Players: React.FunctionComponent<PlayersProps> = ({
  colors,
  abbreviation,
  logo,
  players,
  label,
  allowFaceZoom = false,
  equipmentAction,
  children,
  onRetry,
}) => {
  const holder = React.useRef<HTMLDivElement>(null);
  const [scene, setScene] = React.useState<UniformScene | null>(null);
  const [status, setStatus] = React.useState<Status>("loading");
  const [degrees, setDegrees] = React.useState(0);
  const [faceZoom, setFaceZoom] = React.useState(false);
  const { primary, secondary } = colors;
  // As text, because the editor makes a new object with every key typed.
  const logoText = JSON.stringify(logo);
  const playersText = players && JSON.stringify(players);
  const heldItem = players?.[0]?.holds;
  // Only the first ones: whoever comes later is fetched then.
  const [firstPlayers] = React.useState(players);

  React.useEffect(() => {
    const host = holder.current;
    if (!host) return;
    const abort = new AbortController();
    let created: UniformScene | null = null;
    // A canvas keeps its first context for life, so every scene gets a fresh one.
    const surface = document.createElement("canvas");
    host.append(surface);
    // Without its graphics card the picture stays blank for good. Closing it isn't a failure.
    const lose = () => {
      setScene(null);
      setStatus("failed");
    };
    surface.addEventListener("webglcontextlost", lose, { signal: abort.signal });
    const observer = new ResizeObserver(() =>
      created?.resize(surface.clientWidth, surface.clientHeight),
    );
    const open = async () => {
      const { UniformScene: Uniforms } = await import("@blipit/scene3d/renderer/UniformScene");
      const opened = await Uniforms.create(
        surface,
        import.meta.env.BASE_URL,
        abort.signal,
        drawUniformLogos,
        firstPlayers,
      );
      if (abort.signal.aborted) return opened.dispose();
      created = opened;
      observer.observe(surface);
      setScene(opened);
    };
    open().catch((error: unknown) => {
      if (abort.signal.aborted) return;
      appLog.warn("[broadcast] Uniform preview unavailable:", error);
      setStatus("failed");
    });
    return () => {
      abort.abort();
      observer.disconnect();
      created?.dispose();
      surface.remove();
      setScene(null);
    };
  }, [firstPlayers]);

  React.useEffect(() => {
    if (!scene) return;
    let isCurrent = true;
    // New uniforms take a moment to make, so wait until typing or dragging a color pauses.
    const timer = setTimeout(async () => {
      const team = {
        colors: { primary, secondary },
        abbreviation,
        logo: JSON.parse(logoText) as UniformTeam["logo"],
      };
      try {
        await scene.dress(
          team,
          playersText ? (JSON.parse(playersText) as UniformPlayer[]) : undefined,
        );
        if (isCurrent) setStatus("ready");
      } catch (error: unknown) {
        if (!isCurrent) return;
        appLog.warn("[broadcast] Uniform preview unavailable:", error);
        setScene(null);
        setStatus("failed");
      }
    }, DRESS_DELAY);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [scene, primary, secondary, abbreviation, logoText, playersText]);
  React.useEffect(() => scene?.turn(degrees * RADIANS), [scene, degrees]);
  React.useEffect(() => setFaceZoom(false), [heldItem]);
  React.useEffect(() => {
    if (!allowFaceZoom) setFaceZoom(false);
    scene?.zoomFace(allowFaceZoom && faceZoom);
  }, [scene, allowFaceZoom, faceZoom]);

  const turn = (by: number) =>
    setDegrees((before) => ((((before + by + 180) % 360) + 360) % 360) - 180);
  const drag = (event: React.PointerEvent) => {
    if (event.buttons) turn(event.movementX * 0.8);
  };

  return (
    <ModelFrame data-testid="uniform-model" data-ready={status === "ready"} onPointerMove={drag}>
      <ModelPicture>
        {status !== "ready" && <StandIn>{children}</StandIn>}
        {status !== "failed" && (
          <CanvasHolder ref={holder} role="img" aria-label={label} $shown={status === "ready"} />
        )}
        {status === "loading" && <ModelNote>Loading 3D…</ModelNote>}
        {status === "ready" && (
          <>
            <TurnButtons>
              <TurnButton type="button" aria-label="Turn left" onClick={() => turn(-TURN)}>
                <Icon name="turnLeft" />
              </TurnButton>
              <TurnButton type="button" aria-label="Turn right" onClick={() => turn(TURN)}>
                <Icon name="turnRight" />
              </TurnButton>
            </TurnButtons>
          </>
        )}
        {status === "failed" && (
          <ModelNote role="status">
            3D couldn&apos;t load.
            <QuietButton type="button" onClick={onRetry}>
              Try again
            </QuietButton>
          </ModelNote>
        )}
      </ModelPicture>
      {status === "ready" && (allowFaceZoom || equipmentAction) && (
        <PreviewActions>
          {allowFaceZoom && (
            <FaceButton type="button" onClick={() => setFaceZoom(!faceZoom)}>
              {faceZoom ? "Zoom out" : "Zoom in on face"}
            </FaceButton>
          )}
          {equipmentAction && (
            <EquipmentButton type="button" onClick={equipmentAction.onClick}>
              {equipmentAction.label}
            </EquipmentButton>
          )}
        </PreviewActions>
      )}
    </ModelFrame>
  );
};

/** The team's uniforms on the players of 3D Broadcast. Drag or use the buttons to turn them. */
const UniformModel: React.FunctionComponent<Props> = (props) => {
  const [attempt, setAttempt] = React.useState(0);
  return <Players key={attempt} {...props} onRetry={() => setAttempt((n) => n + 1)} />;
};

export default UniformModel;
