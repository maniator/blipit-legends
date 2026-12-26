import * as React from "react";

import { track } from "@blipit/broadcast/analytics/events";
import AnnouncerField from "@blipit/broadcast/components/AnnouncerField";
import OfflineSection from "@blipit/broadcast/components/OfflineSection";
import { announcerChoice, useBroadcastSettings } from "@blipit/broadcast/components/settings";
import type { GameView } from "@blipit/broadcast/components/ViewSwitcher";
import { ViewSwitcher } from "@blipit/broadcast/components/ViewSwitcher";
import VoicePackSection from "@blipit/broadcast/components/VoicePackSection";
import { broadcastSupport } from "@blipit/broadcast/support";
import StarterPitcherSelector from "@feat/exhibition/components/StarterPitcherSelector";
import SaveLimitNotice from "@feat/saves/components/SaveLimitNotice";
import Icon from "@shared/components/Icon";
import { TIME_OF_DAY_LABELS, TIMES_OF_DAY } from "@shared/utils/timeOfDay";
import { useNavigate, useOutletContext } from "react-router";
import { useLocalStorage } from "usehooks-ts";

import type { AppShellOutletContext } from "@storage/types";

import CustomTeamMatchup from "../../components/CustomTeamMatchup";
import {
  FieldGroup,
  FieldLabel,
  Input,
  PlayBallButton,
  RadioLabel,
  SectionLabel,
  SeedHint,
  TeamValidationError,
} from "../../styles";
import { BackBtn, PageContainer, PageHeader, PageTitle, SetupForm, TimeChoices } from "./styles";
import { useExhibitionSetup } from "./useExhibitionSetup";

/**
 * Full-page Exhibition Setup — the primary "New Game" entry point.
 * Custom-teams-only entry point.
 */
const ExhibitionSetupPage: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { onStartGame } = useOutletContext<AppShellOutletContext>();

  const {
    managed,
    setManaged,
    seedInput,
    setSeedInput,
    timeOfDay,
    setTimeOfDay,
    teamValidationError,
    isSameTeam,
    customTeams,
    customAwayId,
    setCustomAwayId,
    customHomeId,
    setCustomHomeId,
    awaySpPitchers,
    homeSpPitchers,
    awayStarterIdx,
    setAwayStarterIdx,
    homeStarterIdx,
    setHomeStarterIdx,
    awayLabel,
    homeLabel,
    handleSubmit,
  } = useExhibitionSetup(onStartGame);

  const [view, setView] = useLocalStorage<GameView>("gameView", "classic");
  const [broadcastProblem] = React.useState<string | null>(broadcastSupport);

  const handleViewChange = (chosen: GameView) => {
    setView(chosen);
    track("game_view_chosen", { view: chosen, place: "setup" });
  };

  const [broadcastSettings, setBroadcastSettings] = useBroadcastSettings();
  const onRadio = broadcastSettings.watching === "radio";
  const inBroadcast = view === "broadcast" && (onRadio || !broadcastProblem);

  // Derive starting-pitcher selector values once (avoids IIFE in JSX).
  const isAwayManaged = managed === "0";
  const managedSpPitchers =
    managed !== "none" ? (isAwayManaged ? awaySpPitchers : homeSpPitchers) : [];
  const managedStarterIdx = isAwayManaged ? awayStarterIdx : homeStarterIdx;
  const managedSetStarterIdx = isAwayManaged ? setAwayStarterIdx : setHomeStarterIdx;
  const managedTeamLabel = isAwayManaged ? awayLabel : homeLabel;

  return (
    <PageContainer data-testid="exhibition-setup-page">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={() => navigate("/")}
          data-testid="new-game-back-home-button"
          aria-label="Back to Home"
        >
          ← Back to Home
        </BackBtn>
      </PageHeader>
      <PageTitle>
        <Icon name="ball" /> New Exhibition Game
      </PageTitle>
      <SetupForm onSubmit={handleSubmit}>
        <CustomTeamMatchup
          teams={customTeams}
          awayTeamId={customAwayId}
          homeTeamId={customHomeId}
          onAwayChange={setCustomAwayId}
          onHomeChange={setCustomHomeId}
          onManageTeams={() => navigate("/teams")}
        />
        {(teamValidationError || isSameTeam) && (
          <TeamValidationError role="alert" data-testid="team-validation-error">
            <Icon name="warning" />{" "}
            {teamValidationError
              ? teamValidationError
              : "Away and home teams must be different. Choose two different teams."}
          </TeamValidationError>
        )}

        <FieldGroup>
          <SectionLabel>Manage a team?</SectionLabel>
          {(["none", "0", "1"] as const).map((v) => (
            <RadioLabel key={v}>
              <input
                type="radio"
                name="managed"
                value={v}
                checked={managed === v}
                onChange={() => setManaged(v)}
              />
              {v === "none"
                ? "None, just watch"
                : v === "0"
                  ? `Away (${awayLabel})`
                  : `Home (${homeLabel})`}
            </RadioLabel>
          ))}
        </FieldGroup>

        {managed !== "none" && managedSpPitchers.length > 0 && (
          <StarterPitcherSelector
            teamLabel={managedTeamLabel}
            startIdx={managedStarterIdx}
            pitchers={managedSpPitchers}
            onSelect={managedSetStarterIdx}
          />
        )}

        <FieldGroup role="radiogroup" aria-labelledby="time-of-day-label">
          <SectionLabel id="time-of-day-label">Time of day</SectionLabel>
          <TimeChoices>
            {TIMES_OF_DAY.map((time) => (
              <RadioLabel key={time}>
                <input
                  type="radio"
                  name="time-of-day"
                  value={time}
                  checked={timeOfDay === time}
                  onChange={() => setTimeOfDay(time)}
                />
                {TIME_OF_DAY_LABELS[time]}
              </RadioLabel>
            ))}
          </TimeChoices>
        </FieldGroup>

        <FieldGroup>
          <SectionLabel>How do you want to watch?</SectionLabel>
          <ViewSwitcher
            view={view}
            onViewChange={handleViewChange}
            unavailableReason={broadcastProblem}
          />
          <SeedHint>You can switch at any time during the game.</SeedHint>
          {inBroadcast && (
            <>
              <AnnouncerField settings={broadcastSettings} onChange={setBroadcastSettings} />
              {announcerChoice(broadcastSettings) !== "off" && <VoicePackSection />}
            </>
          )}
          {inBroadcast && !onRadio && <OfflineSection />}
        </FieldGroup>

        <SaveLimitNotice onOpenSaves={() => navigate("/saves")} />

        <PlayBallButton type="submit" disabled={isSameTeam} data-testid="play-ball-button">
          Play Ball!
        </PlayBallButton>

        <FieldGroup>
          <FieldLabel htmlFor="esp-seed">Seed (optional)</FieldLabel>
          <Input
            id="esp-seed"
            type="text"
            data-testid="seed-input"
            value={seedInput}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSeedInput(e.target.value)}
            placeholder="random"
            autoComplete="off"
            spellCheck={false}
          />
          <SeedHint>
            The same seed and teams replay the same game. Leave it as it is for a new one.
          </SeedHint>
        </FieldGroup>
      </SetupForm>
    </PageContainer>
  );
};

export default ExhibitionSetupPage;
