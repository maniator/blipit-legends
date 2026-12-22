import * as React from "react";

import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { useLogoArt } from "@feat/teamLogos/hooks/useLogoArt";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";

import type { EditorAction, EditorState } from "./editorState";
import { FieldHint, FormSection, GenerateBtn, SectionHeading } from "./styles";
import { ColorFieldset, ColorLegend } from "./teamColorsStyles";
import {
  LogoButtons,
  LogoLayout,
  MascotGrid,
  MascotLabel,
  MascotPicture,
  MascotRadio,
} from "./teamLogoStyles";

type Props = {
  /** Decides small details of the logo, such as the pose. */
  teamId: string;
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamLogoSection: React.FunctionComponent<Props> = ({ teamId, state, dispatch }) => {
  const art = useLogoArt();
  const [picking, setPicking] = React.useState(false);
  const { name, city, colors, mascot } = state;
  const drawnAs = (picked: string | undefined): TeamWithLogo => ({
    id: teamId,
    name,
    city,
    colors,
    logo: picked === undefined ? undefined : { mascot: picked },
  });
  const options = art?.MASCOT_OPTIONS ?? [];
  const chosen = options.find(({ id }) => id === mascot);
  const isFromName = mascot === undefined;
  const setMascot = (picked: string | undefined) =>
    dispatch({ type: "SET_MASCOT", mascot: picked });

  return (
    <FormSection data-testid="team-logo-section">
      <SectionHeading>Team Logo</SectionHeading>
      <LogoLayout>
        <TeamLogo team={drawnAs(mascot)} size={128} />
        <div>
          <FieldHint>
            {isFromName
              ? "Your team's name decides its mascot. You can also pick one yourself."
              : `You picked: ${chosen?.label ?? "a mascot from a newer version of the game"}.`}
          </FieldHint>
          <LogoButtons>
            <GenerateBtn
              type="button"
              aria-expanded={picking}
              onClick={() => setPicking((shown) => !shown)}
              data-testid="mascot-picker-toggle"
            >
              {picking ? "Close the mascots" : "Pick a mascot"}
            </GenerateBtn>
            <GenerateBtn
              type="button"
              aria-disabled={isFromName}
              onClick={() => !isFromName && setMascot(undefined)}
              data-testid="mascot-from-name"
            >
              Use the one from the name
            </GenerateBtn>
          </LogoButtons>
        </div>
      </LogoLayout>
      {picking && (
        <ColorFieldset data-testid="mascot-picker">
          <ColorLegend>
            Mascot: <strong>{chosen?.label ?? "From the name"}</strong>
          </ColorLegend>
          <MascotGrid>
            {options.map(({ id, label }) => (
              <MascotLabel key={id} title={label}>
                <MascotRadio
                  type="radio"
                  name="ct-mascot"
                  value={id}
                  checked={id === mascot}
                  onChange={() => setMascot(id)}
                  aria-label={label}
                />
                <MascotPicture>
                  <TeamLogo team={drawnAs(id)} size={56} />
                </MascotPicture>
              </MascotLabel>
            ))}
          </MascotGrid>
        </ColorFieldset>
      )}
    </FormSection>
  );
};
