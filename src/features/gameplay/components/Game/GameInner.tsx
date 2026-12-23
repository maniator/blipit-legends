import * as React from "react";

import { track } from "@feat/broadcast/analytics/events";
import BetaNote from "@feat/broadcast/components/BetaNote";
import { useBroadcastSettings } from "@feat/broadcast/components/settings";
import type { GameView } from "@feat/broadcast/components/ViewSwitcher";
import VoiceQuestion from "@feat/broadcast/components/VoiceQuestion";
import { broadcastSupport } from "@feat/broadcast/support";
import { useGameHistorySync } from "@feat/careerStats/hooks/useGameHistorySync";
import { resolveRestoreLabels } from "@feat/customTeams/adapters/customTeamAdapter";
import { type NotOpened, useNewGameKeeper } from "@feat/engineGames/hooks/useNewGameKeeper";
import { reportGameStarted, useGameFinishedReport } from "@feat/gameplay/analytics/useGameReports";
import Diamond from "@feat/gameplay/components/Diamond";
import GameControls from "@feat/gameplay/components/GameControls";
import GameNote from "@feat/gameplay/components/GameNote";
import LineScore from "@feat/gameplay/components/LineScore";
import PitchNoteCard from "@feat/gameplay/components/PitchNoteCard";
import PlayAnnouncer from "@feat/gameplay/components/PlayAnnouncer";
import PlayByPlay from "@feat/gameplay/components/PlayByPlay";
import PlayerStatsPanel from "@feat/gameplay/components/PlayerStatsPanel";
import TeamTabBar from "@feat/gameplay/components/TeamTabBar";
import UmpireCrew from "@feat/gameplay/components/UmpireCrew";
import { describeWeather, weatherForSeed } from "@feat/gameplay/context/ballInPlay";
import type { GameAction, State, Strategy } from "@feat/gameplay/context/index";
import { useGameContext } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import {
  getDefaultDecisionValues,
  sanitizeManagerDecisionValues,
  STEAL_PCT_MIN,
} from "@feat/gameplay/context/managerDecisionValues";
import {
  NewEngineContext,
  SaveNewGameContext,
  useIsNewEngineGame,
} from "@feat/gameplay/context/newEngine";
import { PresentationProvider } from "@feat/gameplay/context/presentation";
import { useTellGameMoment } from "@feat/gameplay/hooks/useTellGameMoment";
import { umpiresForSeed } from "@feat/gameplay/umpires/assignUmpires";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { canResume, findMatchedSave } from "@feat/gameplay/utils/gameToResume";
import { useSeasonGameProgress } from "@feat/leagues/hooks/useSeasonGameProgress";
import { useSeasonGameSync } from "@feat/leagues/hooks/useSeasonGameSync";
import {
  isSeasonGameOpen,
  lastSeasonGameId,
  markOtherGameStarted,
  readSeasonGameProgress,
  type SeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { isLeagueCopy, leagueCopyId, leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import { reportSaveFailed } from "@feat/saves/analytics/saveReports";
import { ActionBtn } from "@feat/saves/components/SaveSlotList/styles";
import { type GameProgress, useRxdbGameSync } from "@feat/saves/hooks/useRxdbGameSync";
import { useSaveStore } from "@feat/saves/hooks/useSaveStore";
import { forgetLeftGame, readLeftGame, type ResumableGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import {
  forgetStartedGame,
  keepStartedGame,
  readStartedGame,
  type StartedGame,
} from "@feat/saves/storage/startedGame";
import { keepTrying } from "@feat/saves/utils/keepTrying";
import { SaveIsGone } from "@feat/saves/utils/savesMoved";
import { setFreeSpaceOpen } from "@feat/space/freeSpace";
import { unsavedText, unsavedTitle } from "@feat/space/unsavedText";
import { useUnsaved } from "@feat/space/useUnsaved";
import Fold from "@shared/components/Fold";
import Icon from "@shared/components/Icon";
import StatusBanner from "@shared/components/StatusBanner";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { getSeed, peekSeed, reinitSeed, restoreRng, restoreSeed } from "@shared/utils/rng";
import { currentSeedStr } from "@shared/utils/saves";
import { useLocalStorage } from "usehooks-ts";

import { dismissUnsaved } from "@storage/deviceSpace";
import { generateGameInstanceId, generateSaveId } from "@storage/generateId";
import type { ExhibitionGameSetup } from "@storage/types";
import type { GameSaveSetup, SaveRecord } from "@storage/types";

import { FieldPanel, GameBody, GameDiv, LogPanel, StealClampNotice } from "./styles";

// ... rest of the file continues ...
// FULL CONTENT FOLLOWS FROM THE PATCHED FILE
