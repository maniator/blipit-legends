import "fake-indexeddb/auto";

import * as React from "react";

import { keepDraft } from "@feat/customTeams/components/CustomTeamEditor/keptDraft";
import {
  _resetLockCacheForTests,
  CustomTeamStore,
} from "@feat/customTeams/storage/customTeamStore";
import { createSeason } from "@feat/league/storage/leagueStore";
import NextSeasonButton from "@feat/leagues/components/NextSeasonButton";
import { cleanup, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { RxDatabaseProvider } from "rxdb/plugins/react";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import type { SeasonRecord, TeamRoster } from "@storage/types";
import { rosterOf } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

let db: BallgameDb;
let first: SeasonRecord;

const NAMES = ["Owls", "Suns", "Kings", "Foxes", "Bears", "Gulls", "Stags", "Lions"];
const idOf = (name: string) => `ct_${name.toLowerCase()}`;

/** A league of eight whose first season is over. A name in `short` has that many pitchers. */
const finishLeague = async (short: Record<string, TeamRoster> = {}) => {
  for (const name of NAMES) {
    const roster = short[name] ?? rosterOf(idOf(name));
    await CustomTeamStore.createCustomTeam({ name, roster }, { id: idOf(name) });
  }
  first = await createSeason({
    ...{ name: "Coast League", masterSeed: "m", preset: "mini", seasonLength: "sprint" },
    leagues: [{ id: "lg", name: "L", teamIds: NAMES.map(idOf), dhEnabled: true }],
  });
  const season = await db.seasons.findOne(first.id).exec();
  await season!.patch({ status: "complete" });
  _resetLockCacheForTests();
};

const tired = (name: string) => ({ [name]: rosterOf(idOf(name), 4) });

const press = async () => {
  const router = createMemoryRouter([
    { path: "/", element: <NextSeasonButton season={first} /> },
    { path: "*", element: <p>Elsewhere</p> },
  ]);
  render(
    <RxDatabaseProvider database={db as never}>
      <RouterProvider router={router} />
    </RxDatabaseProvider>,
  );
  const button = await screen.findByTestId("play-next-season");
  button.focus();
  fireEvent.click(button);
  return router;
};
const findWindow = () => screen.findByRole("alertdialog", { name: "Some rosters are short" });
const buttonIn = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole("button", { name });

const secondSeason = async () =>
  (await db.seasons.find({ selector: { status: "active" } }).exec()).at(0);
const untilStarted = () => waitFor(async () => expect(await secondSeason()).toBeTruthy());
const sizeOf = ({ lineup, bench = [], pitchers }: TeamRoster) =>
  lineup.length + bench.length + pitchers.length;
const savedRoster = async (name: string) =>
  (await CustomTeamStore.getCustomTeam(idOf(name)))!.roster;
/** How many players each team has in its copy for a season. */
const sizesIn = async (seasonId: string) => {
  const teams = await db.seasonTeams.find({ selector: { seasonId } }).exec();
  return Object.fromEntries(
    teams.map((team) => {
      const { rosterSnapshot } = team.toJSON() as { rosterSnapshot: unknown };
      const copy = rosterSnapshot as { name: string; roster?: TeamRoster } & TeamRoster;
      return [copy.name, sizeOf(copy.roster ?? copy)];
    }),
  );
};

beforeEach(async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  sessionStorage.clear();
  _resetLockCacheForTests();
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
});
afterEach(async () => {
  cleanup();
  await db.close();
});

describe("Before a league's next season", () => {
  it("asks nothing when every team is full", async () => {
    await finishLeague();
    await press();
    await untilStarted();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks once, and fills every short team for the new season only", async () => {
    await finishLeague({ ...tired("Owls"), ...tired("Suns") });
    const before = await savedRoster("Owls");
    await press();
    const dialog = await findWindow();
    expect(dialog).toHaveAccessibleDescription(
      "2 of your 8 teams have fewer than 26 players, so their pitchers will tire quickly. " +
        "Want to call some up before Opening Day? " +
        "Everyone you have now stays. The new players join your saved teams too.",
    );
    expect(
      within(dialog)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["", "Play as is", "Choose by team", "Fill every roster"]);
    expect(await secondSeason()).toBeUndefined();

    fireEvent.click(buttonIn(dialog, "Fill every roster"));
    await untilStarted();
    expect(Object.values(await sizesIn((await secondSeason())!.id))).toEqual(NAMES.map(() => 26));
    const after = await savedRoster("Owls");
    expect(after.lineup).toEqual(before.lineup);
    expect(after.bench).toEqual(before.bench);
    expect(after.pitchers.slice(0, 4)).toEqual(before.pitchers);
    // The season that is over keeps the rosters it was played with.
    expect(await sizesIn(first.id)).toMatchObject({ Owls: 17, Suns: 17, Kings: 26 });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("starts with the rosters as they are on Play as is", async () => {
    await finishLeague(tired("Owls"));
    await press();
    fireEvent.click(buttonIn(await findWindow(), "Play as is"));
    await untilStarted();
    expect(await sizesIn((await secondSeason())!.id)).toMatchObject({ Owls: 17, Kings: 26 });
    expect(sizeOf(await savedRoster("Owls"))).toBe(17);
  });

  it.each(["the ✕", "Escape"])("changes nothing on %s, and can be asked again", async (wayOut) => {
    await finishLeague(tired("Owls"));
    await press();
    const dialog = await findWindow();
    expect(buttonIn(dialog, "Close")).toHaveFocus();
    if (wayOut === "Escape") fireEvent(dialog, createEvent("cancel", dialog, { cancelable: true }));
    else fireEvent.click(buttonIn(dialog, "Close"));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const button = screen.getByTestId("play-next-season");
    await waitFor(() => expect(button).toBeEnabled());
    expect(await secondSeason()).toBeUndefined();
    expect(sizeOf(await savedRoster("Owls"))).toBe(17);
    fireEvent.click(button);
    await findWindow();
  });

  it("doesn't take the tap that opened it for an answer", async () => {
    await finishLeague(tired("Owls"));
    await press();
    fireEvent.click(buttonIn(await findWindow(), "Play as is"), { detail: 1 });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("lets the player choose by team", async () => {
    await finishLeague({ ...tired("Owls"), Suns: rosterOf(idOf("Suns"), 13, 9) });
    await press();
    const dialog = await findWindow();
    fireEvent.click(buttonIn(dialog, "Choose by team"));
    const teams = within(dialog).getAllByTestId("short-team");
    expect(teams).toHaveLength(2);
    expect(teams[0]).toHaveTextContent("Owls9 players short");
    expect(teams[1]).toHaveTextContent("Suns4 players short, no backup catcher");
    expect(within(teams[1]).getByRole("link", { name: "Edit Suns" })).toHaveAttribute(
      "href",
      "/teams/ct_suns/edit",
    );

    fireEvent.click(buttonIn(dialog, "Fill Suns to 26"));
    await waitFor(() => expect(teams[1]).toHaveTextContent("Has all 26 players"));
    expect(within(teams[1]).getByRole("link", { name: "Edit Suns" })).toHaveFocus();
    fireEvent.click(buttonIn(dialog, "Play season 2"));
    await untilStarted();
    expect(await sizesIn((await secondSeason())!.id)).toMatchObject({ Owls: 17, Suns: 26 });
  });

  it("doesn't start with a team that can't play until it can", async () => {
    await finishLeague({ Owls: rosterOf(idOf("Owls"), 13, 5) });
    await press();
    const dialog = await findWindow();
    expect(dialog).toHaveTextContent(
      "Owls can’t play yet: a team needs nine hitters and a pitcher.",
    );
    expect(within(dialog).queryByRole("button", { name: "Play as is" })).toBeNull();
    fireEvent.click(buttonIn(dialog, "Choose by team"));
    expect(buttonIn(dialog, "Play season 2")).toBeDisabled();
    fireEvent.click(buttonIn(dialog, "Fill Owls to 26"));
    await waitFor(() => expect(buttonIn(dialog, "Play season 2")).toBeEnabled());
    // Nothing is left to offer there.
    expect(within(dialog).queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("leaves a team with unsaved changes to its page", async () => {
    await finishLeague({ ...tired("Owls"), ...tired("Suns") });
    const owls = await CustomTeamStore.getCustomTeam(idOf("Owls"));
    const state = { lineup: [], bench: [], pitchers: [] };
    keepDraft(owls!.id, { teamId: owls!.id, savedAt: owls!.updatedAt, state: state as never });
    await press();
    const dialog = await findWindow();
    fireEvent.click(buttonIn(dialog, "Fill every roster"));
    await waitFor(() => expect(within(dialog).getAllByTestId("short-team")).toHaveLength(2));
    const [first, second] = within(dialog).getAllByTestId("short-team");
    expect(first).toHaveTextContent("Has changes you haven’t saved");
    expect(within(first).queryByRole("button")).toBeNull();
    expect(second).toHaveTextContent("Has all 26 players");
    expect(await secondSeason()).toBeUndefined();
    expect(sizeOf(await savedRoster("Owls"))).toBe(17);
  });
});
