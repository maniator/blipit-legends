import * as React from "react";

import type { PictureControls } from "../props";
import type { BroadcastSettings, QualityChoice } from "../settings";
import { QUALITY_OPTIONS } from "../settings";
import { Field } from "../SettingsPanel/styles";
import { SelectBox } from "../shared.styles";
import { Note } from "../VoicePackSection/styles";

type Props = {
  quality: BroadcastSettings["quality"];
  picture: PictureControls;
  onChange: (quality: QualityChoice) => void;
};

const REFRESH_MS = 1000;

/** Graphics quality, with the level Automatic is using and the size being drawn. */
const QualityField: React.FunctionComponent<Props> = ({ quality, picture, onChange }) => {
  const { autoLevel, size } = picture;
  const [drawn, setDrawn] = React.useState(size);
  const latest = React.useRef(size);
  latest.current = size;
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      const next = latest.current();
      setDrawn((now) => (now?.width === next?.width && now?.height === next?.height ? now : next));
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  const levelName = QUALITY_OPTIONS.find(({ value }) => value === autoLevel)?.label;
  return (
    <>
      <Field>
        Graphics quality
        <SelectBox value={quality} onChange={(e) => onChange(e.target.value as QualityChoice)}>
          {QUALITY_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {value === "auto" ? `Automatic (${levelName})` : label}
            </option>
          ))}
        </SelectBox>
      </Field>
      {drawn && (
        <Note data-testid="broadcast-picture-size">
          Drawing {drawn.width} × {drawn.height} pixels.
          {quality === "auto" && " Automatic lowers this if the game starts to stutter."}
        </Note>
      )}
    </>
  );
};

export default QualityField;
