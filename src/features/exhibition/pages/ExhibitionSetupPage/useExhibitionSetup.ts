import * as React from "react";

import { useBroadcastSettings } from "@blipit/broadcast/components/settings";
import type { TimeOfDay } from "@blipit/league";
import {
  customTeamToBenchRoster,
  customTeamToDisplayName,
  customTeamToGameId,
  customTeamToHandednessMap,
  customTeamToLineupOrder,
  customTeamToPitcherRoster,
  customTeamToPlayerOverrides,
  validateCustomTeamForGame,
} from "@feat/customTeams/adapters/customTeamAdapter";
import { readableSeed } from "@feat/gameplay/engineAdapter/seed";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { generateFreshSeed, reinitSeed } from "@shared/utils/rng";
import { isTimeOfDay } from "@shared/utils/timeOfDay";
import { useLocalStorage } from "usehooks-ts";

import type { ExhibitionGameSetup } from "@storage/types";

/** Returns SP-eligible pitchers from a roster, preserving their original index. */
const getSpEligiblePitchers = (
  pitchers: { id: string; name: string; pitchingRole?: "SP" | "RP" | "SP/RP" }[],
): Array<{ id: string; name: string; pitchingRole?: "SP" | "RP" | "SP/RP"; idx: number }> =>
  pitchers
    .map((p, i) => ({ ...p, idx: i }))
    .filter((p) => !p.pitchingRole || p.pitchingRole === "SP" || p.pitchingRole === "SP/RP");

type ManagedTeam = 0 | 1 | null;

/** All state, derived values, and the submit handler for ExhibitionSetupPage. */
export const useExhibitionSetup = (onStartGame: (setup: ExhibitionGameSetup) => void) => {
  const [managed, setManaged] = React.useState<"none" | "0" | "1">("none");
  // Auto-generates a fresh seed on mount. User edits are preserved since seedInput
  // is normal state — the initializer only runs once per component mount.
  const [seedInput, setSeedInput] = React.useState(() => generateFreshSeed().toString(36));
  // It was a setting of 3D before, so somebody who had chosen one there starts with that.
  const [{ timeOfDay: usualTime }] = useBroadcastSettings();
  const [lastTime, setTimeOfDay] = useLocalStorage<TimeOfDay>("exhibitionTimeOfDay", usualTime);
  const timeOfDay = isTimeOfDay(lastTime) ? lastTime : usualTime;
  const [teamValidationError, setTeamValidationError] = React.useState<string>("");

  const { teams: customTeams } = useCustomTeams();
  const [customAwayId, setCustomAwayId] = React.useState<string>("");
  const [customHomeId, setCustomHomeId] = React.useState<string>("");

  const userHasPicked = React.useRef(false);

  React.useEffect(() => {
    if (customTeams.length === 0) return;
    const ids = customTeams.map((t) => t.id);
    const awayId = ids.includes(customAwayId) ? customAwayId : ids[0];
    // On the first launch the starter teams can arrive one at a time, and the first of them is
    // then the default for both sides. The home side moves on as soon as there is another team.
    const keepsHome =
      ids.includes(customHomeId) && (userHasPicked.current || customHomeId !== awayId);
    setCustomAwayId(awayId);
    if (!keepsHome) setCustomHomeId(ids.find((id) => id !== awayId) ?? awayId);
  }, [customTeams, customAwayId, customHomeId]);

  const pickAway = (id: string) => {
    userHasPicked.current = true;
    setCustomAwayId(id);
  };
  const pickHome = (id: string) => {
    userHasPicked.current = true;
    setCustomHomeId(id);
  };

  const awayDoc = customTeams.find((t) => t.id === customAwayId);
  const homeDoc = customTeams.find((t) => t.id === customHomeId);
  const awaySpPitchers = getSpEligiblePitchers(awayDoc?.roster?.pitchers ?? []);
  const homeSpPitchers = getSpEligiblePitchers(homeDoc?.roster?.pitchers ?? []);

  const [starters, setStarters] = React.useState<Record<string, number>>({});
  const awayStarterIdx = starters[customAwayId] ?? awaySpPitchers[0]?.idx ?? 0;
  const homeStarterIdx = starters[customHomeId] ?? homeSpPitchers[0]?.idx ?? 0;
  const setAwayStarterIdx = (idx: number) => setStarters((s) => ({ ...s, [customAwayId]: idx }));
  const setHomeStarterIdx = (idx: number) => setStarters((s) => ({ ...s, [customHomeId]: idx }));

  const swapSides = () => {
    pickAway(customHomeId);
    pickHome(customAwayId);
    setManaged((side) => (side === "none" ? side : side === "0" ? "1" : "0"));
  };

  React.useEffect(() => {
    setTeamValidationError("");
  }, [customAwayId, customHomeId]);

  const awayLabel = awayDoc ? customTeamToDisplayName(awayDoc) : "Away";
  const homeLabel = homeDoc ? customTeamToDisplayName(homeDoc) : "Home";

  // Proactive inline check — shown immediately when both dropdowns are the same,
  // before the user clicks Play Ball.  Only meaningful when ≥2 teams exist;
  // with one team the selector is forced to the same value and the submit
  // handler shows the "create more teams" message instead.
  const isSameTeam = customTeams.length >= 2 && !!customAwayId && customAwayId === customHomeId;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    reinitSeed(readableSeed(seedInput));
    const mt: ManagedTeam = managed === "none" ? null : (Number(managed) as 0 | 1);

    if (customTeams.length < 2) {
      setTeamValidationError(
        "Create at least two custom teams before starting a custom exhibition.",
      );
      return;
    }

    if (!awayDoc || !homeDoc) {
      setTeamValidationError("Select valid away and home custom teams before starting the game.");
      return;
    }

    if (customAwayId === customHomeId) {
      setTeamValidationError("Away and home teams must be different. Choose two different teams.");
      return;
    }

    const awayError = validateCustomTeamForGame(awayDoc);
    if (awayError) {
      setTeamValidationError(`Away team: ${awayError}`);
      return;
    }
    const homeError = validateCustomTeamForGame(homeDoc);
    if (homeError) {
      setTeamValidationError(`Home team: ${homeError}`);
      return;
    }

    if (mt !== null) {
      const managedSpPitchers = mt === 0 ? awaySpPitchers : homeSpPitchers;
      const managedLabel = mt === 0 ? awayLabel : homeLabel;
      if (managedSpPitchers.length === 0) {
        setTeamValidationError(
          `${managedLabel} has no SP-eligible pitchers. Add at least one SP or SP/RP pitcher to start a managed game.`,
        );
        return;
      }
    }

    setTeamValidationError("");
    onStartGame({
      homeTeam: customTeamToGameId(homeDoc),
      awayTeam: customTeamToGameId(awayDoc),
      homeTeamLabel: homeLabel,
      awayTeamLabel: awayLabel,
      managedTeam: mt,
      timeOfDay,
      playerOverrides: {
        away: customTeamToPlayerOverrides(awayDoc),
        home: customTeamToPlayerOverrides(homeDoc),
        awayOrder: customTeamToLineupOrder(awayDoc),
        homeOrder: customTeamToLineupOrder(homeDoc),
        awayBench: customTeamToBenchRoster(awayDoc),
        homeBench: customTeamToBenchRoster(homeDoc),
        awayPitchers: customTeamToPitcherRoster(awayDoc),
        homePitchers: customTeamToPitcherRoster(homeDoc),
        awayHandedness: customTeamToHandednessMap(awayDoc),
        homeHandedness: customTeamToHandednessMap(homeDoc),
        startingPitcherIdx:
          mt !== null
            ? [
                awaySpPitchers.find((p) => p.idx === awayStarterIdx)?.idx ?? 0,
                homeSpPitchers.find((p) => p.idx === homeStarterIdx)?.idx ?? 0,
              ]
            : undefined,
      },
    });
  };

  return {
    managed,
    swapSides,
    setManaged,
    seedInput,
    setSeedInput,
    timeOfDay,
    setTimeOfDay,
    teamValidationError,
    isSameTeam,
    customTeams,
    customAwayId,
    setCustomAwayId: pickAway,
    customHomeId,
    setCustomHomeId: pickHome,
    awayDoc,
    homeDoc,
    awaySpPitchers,
    homeSpPitchers,
    awayStarterIdx,
    setAwayStarterIdx,
    homeStarterIdx,
    setHomeStarterIdx,
    awayLabel,
    homeLabel,
    handleSubmit,
  };
};
