import * as React from "react";

import type { AnnouncerChoice, BroadcastSettings } from "../settings";
import { ANNOUNCER_OPTIONS, announcerChoice, chooseAnnouncers } from "../settings";
import { Field } from "../SettingsPanel/styles";
import { SelectBox } from "../shared.styles";
import { Note } from "../VoicePackSection/styles";

type Props = {
  settings: BroadcastSettings;
  onChange: (patch: Partial<BroadcastSettings>) => void;
};

/** Television, radio or no announcers. Separate from the picture: radio works with 3D too. */
const AnnouncerField: React.FunctionComponent<Props> = ({ settings, onChange }) => {
  const choice = announcerChoice(settings);
  return (
    <>
      <Field>
        Announcers
        <SelectBox
          value={choice}
          onChange={(e) => onChange(chooseAnnouncers(settings, e.target.value as AnnouncerChoice))}
        >
          {ANNOUNCER_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectBox>
      </Field>
      {choice === "radio" && <Note>Radio describes every play, so you can look away.</Note>}
    </>
  );
};

export default AnnouncerField;
