import * as React from "react";

import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { useLogoArt } from "@feat/teamLogos/hooks/useLogoArt";

import { type EditorAction, type EditorState, logoChoiceOf } from "./editorState";
import { FieldHint, FormSection, GenerateBtn, TextInput } from "./styles";
import { ColorFieldset, ColorLegend } from "./teamColorsStyles";
import {
  LogoButtons,
  LogoLayout,
  MascotGrid,
  MascotLabel,
  MascotPicture,
  MascotRadio,
  OnUniforms,
} from "./teamLogoStyles";

type LogoArt = NonNullable<ReturnType<typeof useLogoArt>>;
type SetMascot = (mascot: string | undefined) => void;

type MascotOptionsProps = Pick<EditorState, "name" | "city" | "colors" | "mascot"> & {
  teamId: string;
  options: LogoArt["MASCOT_OPTIONS"];
  setMascot: SetMascot;
};

/** Every mascot in the team's colors. Memoized, because drawing them all takes a moment. */
const MascotOptions = React.memo<MascotOptionsProps>(
  ({ teamId, name, city, colors, mascot, options, setMascot }) => (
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
            <TeamLogo team={{ id: teamId, name, city, colors, logo: { mascot: id } }} size={56} />
          </MascotPicture>
        </MascotLabel>
      ))}
    </MascotGrid>
  ),
);
MascotOptions.displayName = "MascotOptions";

const NO_OPTIONS: LogoArt["MASCOT_OPTIONS"] = [];

const pickedLabel = (art: LogoArt | null, mascot: string): string => {
  // Until the drawings are here, any mascot would look unknown.
  if (!art) return "your own mascot";
  const known = art.MASCOT_OPTIONS.find(({ id }) => id === mascot);
  return known?.label ?? "a mascot from a newer version of the game";
};

type Props = {
  /** Decides small details of the logo, such as the pose. */
  teamId: string;
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
};

export const TeamLogoSection: React.FunctionComponent<Props> = ({ teamId, state, dispatch }) => {
  const art = useLogoArt();
  const [picking, setPicking] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const { name, city, colors, mascot } = state;
  // Typing a name or dragging a color must not wait for a hundred drawings.
  const shownName = React.useDeferredValue(name);
  const shownCity = React.useDeferredValue(city);
  const shownColors = React.useDeferredValue(colors);
  const logo = logoChoiceOf(state);
  const wanted = React.useDeferredValue(search.trim().toLowerCase());
  const found = React.useMemo(
    () =>
      (art?.MASCOT_OPTIONS ?? NO_OPTIONS).filter(({ label }) =>
        label.toLowerCase().includes(wanted),
      ),
    [art, wanted],
  );
  const picked = mascot === undefined ? null : pickedLabel(art, mascot);
  const setMascot = React.useCallback<SetMascot>(
    (choice) => dispatch({ type: "SET_MASCOT", mascot: choice }),
    [dispatch],
  );

  return (
    <FormSection data-testid="team-logo-section">
      <LogoLayout>
        <TeamLogo team={{ id: teamId, name, city, colors, logo }} size={128} />
        <div>
          <FieldHint>
            {picked === null
              ? "Your team's name decides its mascot. You can also pick one yourself."
              : `Your mascot: ${picked}.`}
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
              aria-disabled={picked === null}
              onClick={() => picked !== null && setMascot(undefined)}
              data-testid="mascot-from-name"
            >
              Use the one from the name
            </GenerateBtn>
          </LogoButtons>
          <OnUniforms>
            <input
              type="checkbox"
              checked={state.logoOnUniforms}
              onChange={(e) => dispatch({ type: "SET_LOGO_ON_UNIFORMS", shown: e.target.checked })}
              aria-describedby="ct-logo-on-uniforms-hint"
              data-testid="logo-on-uniforms"
            />
            Wear the logo on caps and sleeves in 3D
          </OnUniforms>
          <FieldHint id="ct-logo-on-uniforms-hint">
            The mascot goes on the left sleeve, and a decorated letter on caps and helmets. Without
            them, the front of the jersey has the short name unless you pick something else.
          </FieldHint>
        </div>
      </LogoLayout>
      {picking && (
        <ColorFieldset data-testid="mascot-picker">
          <ColorLegend>
            Mascot: <strong>{picked ?? "From the name"}</strong>
          </ColorLegend>
          <TextInput
            type="search"
            value={search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
            placeholder="Find a mascot, like bear"
            aria-label="Find a mascot"
            data-testid="mascot-search"
          />
          <FieldHint role="status">
            {wanted && (found.length === 0 ? "No mascot by that name." : `${found.length} found.`)}
          </FieldHint>
          <MascotOptions
            teamId={teamId}
            name={shownName}
            city={shownCity}
            colors={shownColors}
            mascot={mascot}
            options={found}
            setMascot={setMascot}
          />
        </ColorFieldset>
      )}
    </FormSection>
  );
};
