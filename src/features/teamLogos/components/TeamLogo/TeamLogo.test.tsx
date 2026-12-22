import { render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { logoTeamOf } from "../../logoTeam";
import TeamLogo from "./index";
import { logoAddress } from "./logoAddress";

vi.unmock("@feat/teamLogos/hooks/useLogoArt");
const foxes = { id: "ct_a", name: "Foxes", city: "Boise" };

describe("TeamLogo", () => {
  // Loading the drawings for the first time can take longer than a test waits.
  beforeAll(() => import("../../art"));

  it("draws the team's logo and stays out of screen readers", async () => {
    render(<TeamLogo team={foxes} size={24} />);
    const logo = screen.getByTestId("team-logo");
    await waitFor(() => expect(logo.querySelector("img")?.src).toMatch(/^data:image\/svg/));
    expect(logo.getAttribute("aria-hidden")).toBe("true");
  });

  it("still draws a team whose imported city is not text", async () => {
    const imported = { ...foxes, city: 7 as unknown as string };
    render(<TeamLogo team={imported} size={24} />);
    await waitFor(() =>
      expect(screen.getByTestId("team-logo").querySelector("img")).not.toBeNull(),
    );
  });

  it("holds an empty place while the team is looked up", () => {
    render(<TeamLogo team={undefined} size={24} />);
    expect(screen.getByTestId("team-logo").querySelector("img")).toBeNull();
  });
});

describe("logoAddress", () => {
  it("draws a team once, and again when its colors, mascot or size change", () => {
    const drawMascot = vi.fn(() => "<svg/>");
    const draw = (team: Parameters<typeof logoTeamOf>[0], variant: "small" | "full" = "small") =>
      logoAddress({ drawMascot }, logoTeamOf(team), variant);
    draw({ ...foxes, id: "ct_once" });
    draw({ ...foxes, id: "ct_once" });
    expect(drawMascot).toHaveBeenCalledTimes(1);
    draw({ ...foxes, id: "ct_once", colors: { primary: "#111111", secondary: "#eeeeee" } });
    draw({ ...foxes, id: "ct_once", logo: { mascot: "bear" } });
    draw({ ...foxes, id: "ct_once" }, "full");
    expect(drawMascot).toHaveBeenCalledTimes(4);
  });
});

describe("logoTeamOf", () => {
  it("goes by the name on screen, not by a nickname left over from a random name", () => {
    const team = { ...foxes, name: "Maurices", nickname: "Eagles" };
    expect(logoTeamOf(team).nickname).toBe("Maurices");
  });
});
