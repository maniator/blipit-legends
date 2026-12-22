import * as React from "react";

import Icon from "@feat/broadcast/components/Icon";
import type { PhotoControls } from "@feat/broadcast/components/props";
import type { ScorebugView } from "@feat/broadcast/components/scorebugView";
import { QuietButton, SrOnly, TextButton } from "@feat/broadcast/components/shared.styles";
import type { TeamPair } from "@feat/broadcast/components/teamInk";
import { appLog } from "@shared/utils/logger";

import { lensOf, zoomOf } from "../lens";
import { canShare, photoName, sharePhoto, toPhotoFile } from "../photoFile";
import { drawScoreTag } from "../scoreTag";
import {
  Card,
  CardActions,
  Controls,
  Layer,
  Note,
  Preview,
  SaveLink,
  ScoreToggle,
  Shutter,
  Tag,
  TopRow,
  Zoom,
} from "./styles";

type Props = {
  photo: PhotoControls;
  view: ScorebugView;
  teams: TeamPair;
  teamNames: readonly [string, string];
  onResetView: () => void;
  onClose: () => void;
};

/** The lens also changes when the view is reset, by a button, a key or a double tap. */
const LENS_CHECK_MS = 200;

const FAILED = "That photo did not work. Please try again.";

/** Replaces the broadcast graphics while the viewer frames, takes and keeps a photo. */
const PhotoMode: React.FunctionComponent<Props> = ({
  photo,
  view,
  teams,
  teamNames,
  onResetView,
  onClose,
}) => {
  const [withScore, setWithScore] = React.useState(true);
  const [zoom, setZoom] = React.useState(() => zoomOf(photo.lens()));
  const [taken, setTaken] = React.useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const tagRef = React.useRef<HTMLCanvasElement>(null);
  const shutterRef = React.useRef<HTMLButtonElement>(null);
  const saveRef = React.useRef<HTMLAnchorElement>(null);
  const mounted = React.useRef(false);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const { lens } = photo;
  const lensRef = React.useRef(lens);
  lensRef.current = lens;
  React.useEffect(() => {
    const timer = setInterval(() => setZoom(zoomOf(lensRef.current())), LENS_CHECK_MS);
    return () => clearInterval(timer);
  }, []);

  // Keyboard users go straight to the next useful button.
  React.useEffect(() => {
    (taken ? saveRef : shutterRef).current?.focus({ preventScroll: true });
  }, [taken]);
  React.useEffect(() => (taken ? () => URL.revokeObjectURL(taken.url) : undefined), [taken]);

  const retake = () => {
    setTaken(null);
    setMessage("");
  };
  const back = taken ? retake : onClose;
  const backRef = React.useRef(back);
  backRef.current = back;
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") backRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // The same drawing goes over the view and into the photo, so the two cannot differ.
  const showTag = withScore && !taken;
  React.useEffect(() => {
    const canvas = tagRef.current;
    if (!showTag || !canvas) return;
    const paint = () => {
      const sharpness = window.devicePixelRatio || 1;
      canvas.width = Math.round(canvas.clientWidth * sharpness);
      canvas.height = Math.round(canvas.clientHeight * sharpness);
      const context = canvas.getContext("2d");
      if (context) drawScoreTag(context, canvas, view, teams);
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [showTag, view, teams]);

  const take = async () => {
    setBusy(true);
    setMessage("");
    try {
      const picture = photo.take();
      const context = picture.getContext("2d");
      if (withScore && context) drawScoreTag(context, picture, view, teams);
      const file = await toPhotoFile(picture, photoName(teamNames, view, new Date()));
      if (mounted.current) setTaken({ file, url: URL.createObjectURL(file) });
    } catch (error) {
      appLog.warn("[broadcast] photo failed:", error);
      if (mounted.current) setMessage(FAILED);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const share = async (file: File) => {
    try {
      if (await sharePhoto(file)) setMessage("Shared.");
    } catch (error) {
      appLog.warn("[broadcast] sharing refused:", error);
      setMessage("Sharing did not work here. You can save the photo instead.");
    }
  };

  const status = <Note role="status">{message}</Note>;

  if (taken) {
    return (
      <Layer role="group" aria-label="Your photo" data-testid="photo-preview" $dim>
        <Card>
          <Preview src={taken.url} alt="The photo you just took" />
          {status}
          <CardActions>
            <SaveLink
              ref={saveRef}
              href={taken.url}
              download={taken.file.name}
              onClick={() => setMessage("Saved with your downloads.")}
            >
              Save
            </SaveLink>
            {canShare(taken.file) && (
              <TextButton type="button" onClick={() => void share(taken.file)}>
                Share
              </TextButton>
            )}
            <QuietButton type="button" onClick={retake}>
              Take another
            </QuietButton>
            <QuietButton type="button" onClick={onClose}>
              Back to game
            </QuietButton>
          </CardActions>
        </Card>
      </Layer>
    );
  }

  return (
    <Layer role="group" aria-label="Photo mode" data-testid="photo-mode">
      {withScore && <Tag ref={tagRef} aria-hidden="true" data-testid="photo-score" />}
      <TopRow>
        <QuietButton type="button" onClick={onResetView}>
          Reset view
        </QuietButton>
        <QuietButton type="button" onClick={onClose}>
          Back to game
        </QuietButton>
      </TopRow>
      {status}
      <Controls>
        <Zoom>
          <span>Zoom</span>
          <input
            type="range"
            min={0}
            max={100}
            value={zoom}
            aria-valuetext={`${zoom}%`}
            onChange={(e) => {
              const next = Number(e.target.value);
              setZoom(next);
              photo.onLensChange(lensOf(next));
            }}
          />
        </Zoom>
        <Shutter
          ref={shutterRef}
          type="button"
          onClick={() => void take()}
          disabled={busy}
          title="Take photo"
        >
          <Icon name="camera" />
          <SrOnly>Take photo</SrOnly>
        </Shutter>
        <ScoreToggle>
          <input
            type="checkbox"
            checked={withScore}
            onChange={(e) => setWithScore(e.target.checked)}
          />
          Score
        </ScoreToggle>
      </Controls>
    </Layer>
  );
};

export default PhotoMode;
