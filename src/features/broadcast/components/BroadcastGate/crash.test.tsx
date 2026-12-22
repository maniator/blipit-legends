import * as React from "react";

import { sendEvent } from "@shared/utils/analytics";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import BroadcastGate from ".";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@feat/broadcast/offline/fetchCode", () => ({ fetchCode: async () => {} }));
vi.mock("../BroadcastStage", () => ({
  default: () => {
    throw new Error("no such bone");
  },
}));

/** Stands in for the app's own error page. */
class AppPage extends React.Component<React.PropsWithChildren, { message: string }> {
  state = { message: "" };
  static getDerivedStateFromError = ({ message }: Error) => ({ message });
  render(): React.ReactNode {
    return this.state.message || this.props.children;
  }
}

afterEach(() => vi.restoreAllMocks());

it("reports a 3D view that breaks and still leaves it to the app's error page", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const props = {
    onUnavailable: vi.fn(),
    teams: ["away", "home"],
  } as unknown as React.ComponentProps<typeof BroadcastGate>;
  render(
    <AppPage>
      <BroadcastGate {...props} />
    </AppPage>,
  );
  expect(await screen.findByText("no such bone")).toBeInTheDocument();
  const sent = vi.mocked(sendEvent).mock.calls;
  expect(sent.filter(([name]) => name === "broadcast_failed")).toEqual([
    ["broadcast_failed", { reason: "crash" }],
  ]);
});
