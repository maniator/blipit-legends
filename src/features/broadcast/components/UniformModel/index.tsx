import * as React from "react";

import { type UniformScene, type UniformTeam } from "@feat/broadcast/renderer/UniformScene";
import { appLog } from "@shared/utils/logger";

import { ModelCanvas, ModelFrame, ModelNote, TurnLabel, TurnSlider } from "./styles";

type Status = "loading" | "ready" | "failed";
const RADIANS = Math.PI / 180;

/** The team's uniforms on the players of 3D Broadcast. Drag or use the slider to turn them. */
const UniformModel: React.FunctionComponent<UniformTeam> = ({ colors, abbreviation, player }) => {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = React.useState<UniformScene | null>(null);
  const [status, setStatus] = React.useState<Status>("loading");
  const [degrees, setDegrees] = React.useState(0);
  const { primary, secondary } = colors;

  React.useEffect(() => {
    const host = canvas.current;
    if (!host) return;
    const abort = new AbortController();
    let created: UniformScene | null = null;
    // A canvas keeps its first context for life, so every scene gets a fresh one.
    const surface = host.cloneNode() as HTMLCanvasElement;
    host.replaceWith(surface);
    const observer = new ResizeObserver(() =>
      created?.resize(surface.clientWidth, surface.clientHeight),
    );
    const open = async () => {
      const { UniformScene: Uniforms } = await import("@feat/broadcast/renderer/UniformScene");
      const opened = await Uniforms.create(surface, import.meta.env.BASE_URL, abort.signal);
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
      surface.replaceWith(host);
      setScene(null);
    };
  }, []);

  React.useEffect(() => {
    if (!scene) return;
    scene.dress({ colors: { primary, secondary }, abbreviation, player });
    setStatus("ready");
  }, [scene, primary, secondary, abbreviation, player]);
  React.useEffect(() => scene?.turn(degrees * RADIANS), [scene, degrees]);

  const drag = (event: React.PointerEvent) => {
    if (!event.buttons) return;
    const turned = degrees + event.movementX * 0.8;
    setDegrees(((((turned + 180) % 360) + 360) % 360) - 180);
  };

  if (status === "failed")
    return (
      <ModelNote role="status">
        The 3D players couldn&apos;t load. Check your connection, then try again.
      </ModelNote>
    );
  return (
    <>
      <ModelFrame data-testid="uniform-model" data-ready={status === "ready"} onPointerMove={drag}>
        <ModelCanvas ref={canvas} aria-hidden="true" />
        {status === "loading" && <ModelNote role="status">Loading the players…</ModelNote>}
      </ModelFrame>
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

export default UniformModel;
