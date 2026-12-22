/** One player's batting and pitching: totals and a game log for the rows it is given. */
import * as React from "react";

import type { BatterGameStatRecord, PitcherGameStatRecord, TeamPlayer } from "@storage/types";

import type { GameLogContext } from "./gameLogContext";
import PlayerCareerBattingTab from "./PlayerCareerBattingTab";
import PlayerCareerPitchingTab from "./PlayerCareerPitchingTab";
import { TabBar, TabBtn } from "./styles";

type Tab = "batting" | "pitching";

type Props = GameLogContext & {
  loading: boolean;
  battingRows: BatterGameStatRecord[];
  pitchingRows: PitcherGameStatRecord[];
  /** Decides the first tab, and which one a player without games gets. */
  rosterRole: TeamPlayer["role"] | null;
};

const PlayerStatsTabs: React.FunctionComponent<Props> = ({
  loading,
  battingRows,
  pitchingRows,
  rosterRole,
  ...gameLog
}) => {
  const [activeTab, setActiveTab] = React.useState<Tab>(
    rosterRole === "pitcher" ? "pitching" : "batting",
  );

  // Determine which tabs are available.
  // Priority: game history rows → roster role → show both (unknown).
  const hasBatting = battingRows.length > 0;
  const hasPitching = pitchingRows.length > 0;
  const hasAnyHistory = hasBatting || hasPitching;
  // When loading, show both tabs as placeholders to avoid layout shift.
  // Once loaded: use history rows when available, else fall back to roster role.
  // If role is unknown (no team context), show both tabs.
  const showBattingTab = loading || hasBatting || (!hasAnyHistory && rosterRole !== "pitcher");
  const showPitchingTab = loading || hasPitching || (!hasAnyHistory && rosterRole !== "batter");

  // Derive the effective tab synchronously so the correct panel renders on the very
  // first frame after loading completes — no transient wrong-panel flash from useEffect.
  const effectiveActiveTab: Tab =
    !loading && activeTab === "batting" && !showBattingTab
      ? "pitching"
      : !loading && activeTab === "pitching" && !showPitchingTab
        ? "batting"
        : activeTab;

  // Keep activeTab state in sync so subsequent user clicks remain correct.
  React.useEffect(() => {
    if (effectiveActiveTab !== activeTab) {
      setActiveTab(effectiveActiveTab);
    }
  }, [effectiveActiveTab, activeTab]);

  return (
    <>
      <TabBar role="group" aria-label="Player stats tabs">
        {showBattingTab && (
          <TabBtn
            type="button"
            $active={effectiveActiveTab === "batting"}
            aria-pressed={effectiveActiveTab === "batting"}
            onClick={() => setActiveTab("batting")}
          >
            Batting
          </TabBtn>
        )}
        {showPitchingTab && (
          <TabBtn
            type="button"
            $active={effectiveActiveTab === "pitching"}
            aria-pressed={effectiveActiveTab === "pitching"}
            onClick={() => setActiveTab("pitching")}
          >
            Pitching
          </TabBtn>
        )}
      </TabBar>

      {!loading && effectiveActiveTab === "batting" && (
        <PlayerCareerBattingTab battingRows={battingRows} {...gameLog} />
      )}

      {!loading && effectiveActiveTab === "pitching" && (
        <PlayerCareerPitchingTab pitchingRows={pitchingRows} {...gameLog} />
      )}
    </>
  );
};

export default PlayerStatsTabs;
