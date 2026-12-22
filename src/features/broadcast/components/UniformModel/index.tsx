import * as React from "react";

import { type UniformScene, type UniformTeam } from "@blipit/scene3d/renderer/UniformScene";
import { drawUniformLogos } from "@feat/teamLogos/drawUniformLogos";
import { appLog } from "@shared/utils/logger";

import { QuietButton } from "../shared.styles";
import {
  CanvasHolder,
  Caption,
  Captions,
  ModelFrame,
  ModelNote,
  TurnLabel,
  TurnSlider,
} from "./styles";

type Status = "loading" | "ready" | "failed";
const RADIANS = Math.PI / 180;

type PlayersProps = UniformTeam & { onRetry: () => void };

const Players: React.FunctionComponent<PlayersProps> = ({
  colors,
  abbreviation,
  player,
  logo,
  onRetry,
}) => {
  const holder = React.useRef<HTMLDivElement>(null);
  const [scene, setScene] = React.useState<UniformScene | null>(null);
  const [status, setStatus] = React.useState<Status>("loading");
  const [degrees, setDegrees] = React.useState(0);
  const { primary, secondary } = colors;
  // As text, because the editor makes a new object with every key typed.
  const logoText = JSON.stringify(logo);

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
  }, []);

  React.useEffect(() => {
    if (!scene) return;
    // New uniforms take a moment to make, so wait until typing or dragging a color pauses.
    const timer = setTimeout(() => {
      const team = JSON.parse(logoText) as UniformTeam["logo"];
      scene.dress({ colors: { primary, secondary }, abbreviation, player, logo: team });
      setStatus("ready");
    }, 250);
    return () => clearTimeout(timer);
  }, [scene, primary, secondary, abbreviation, player, logoText]);
  React.useEffect(() => scene?.turn(degrees * RADIANS), [scene, degrees]);

  const drag = (event: React.PointerEvent) => {
    if (!event.buttons) return;
    const turned = degrees + event.movementX * 0.8;
    setDegrees(((((turned + 180) % 360) + 360) % 360) - 180);
  };

  if (status === "failed")
    return (
      <ModelFrame>
        <ModelNote role="status">
          The 3D players couldn&apos;t load. Check your connection, then try again.
          <QuietButton type="button" onClick={onRetry}>
            Try again
          </QuietButton>
        </ModelNote>
      </ModelFrame>
    );
  return (
    <>
      <ModelFrame data-testid="uniform-model" data-ready={status === "ready"} onPointerMove={drag}>
        <CanvasHolder ref={holder} aria-hidden="true" />
        {status === "loading" && <ModelNote role="status">Loading the players…</ModelNote>}
      </ModelFrame>
      <Captions>
        <Caption>Home</Caption>
        <Caption>Road</Caption>
      </Captions>
      <TurnLabel>
        Turn the players
        <TurnSlider
          type="range"
          min={-180}
          max={180}
          value={Math.round(degrees)}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDegrees(Number(e.target.value))}
        />
      </TurnLabel>
    </>
  );
};

/** The team's uniforms on the players of 3D Broadcast. Drag or use the slider to turn them. */
const UniformModel: React.FunctionComponent<UniformTeam> = (team) => {
  const [attempt, setAttempt] = React.useState(0);
  return <Players key={attempt} {...team} onRetry={() => setAttempt((n) => n + 1)} />;
};

export default UniformModel;
