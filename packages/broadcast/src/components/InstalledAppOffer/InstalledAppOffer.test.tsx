import { render, screen } from "@testing-library/react";
import type * as React from "react";
import { beforeEach, expect, it, vi } from "vitest";

import InstalledAppOffer from ".";

const app = vi.hoisted(() => ({ installed: true }));
vi.mock("usehooks-ts", async (original) => ({
  ...(await original<object>()),
  useMediaQuery: () => app.installed,
}));
vi.mock("@feat/broadcast/support", () => ({ broadcastSupport: () => null }));
vi.mock("../VoiceQuestion", () => ({
  default: ({ title }: React.PropsWithChildren<{ title: string }>) => <p>{title}</p>,
}));

beforeEach(() => localStorage.clear());

it.each([
  { installed: true, view: "broadcast", offered: true },
  { installed: true, view: "classic", offered: false },
  { installed: true, view: null, offered: false },
  { installed: false, view: "broadcast", offered: false },
])("offers 3D downloads: %o", ({ installed, view, offered }) => {
  app.installed = installed;
  if (view) localStorage.setItem("gameView", JSON.stringify(view));
  render(<InstalledAppOffer />);
  expect(screen.queryAllByText(/studio announcers/i)).toHaveLength(offered ? 1 : 0);
});
