import * as React from "react";

import { connectPack } from "@feat/gameplay/broadcast/commentary/pack/controller";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { BoothControls } from "./BoothControls";

let dispose: (() => void) | undefined;
afterEach(() => {
  act(() => dispose?.());
  localStorage.clear();
  vi.unstubAllGlobals();
});

it("describes consent, stock pairings and a cancellable download without starting work on selection", async () => {
  const terminate = vi.fn();
  const postMessage = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      terminate = terminate;
      postMessage = postMessage;
    },
  );
  vi.stubGlobal("caches", { has: async () => false, delete: async () => true });
  render(<BoothControls stopPreview={{ current: undefined }} />);
  fireEvent.change(screen.getByTestId("commentary-voices"), { target: { value: "neural" } });
  await act(async () => {
    dispose = connectPack("classic");
  });
  expect(screen.getByRole("link", { name: /apache/i })).toBeInTheDocument();
  expect(screen.getByTestId("neural-pair")).toHaveValue("classic");
  expect(screen.getByTestId("neural-pair")).toHaveTextContent("Grant Ellis");
  expect(screen.getByTestId("neural-pair")).toHaveTextContent("Dana Brooks");
  expect(screen.getByTestId("neural-download")).toHaveTextContent("59 MiB");
  expect(postMessage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTestId("neural-download"));
  expect(postMessage).toHaveBeenCalledWith({ type: "open", download: true });
  expect(screen.getByRole("progressbar")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel download" }));
  expect(terminate).toHaveBeenCalledOnce();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Remove pack" }));
  });
  expect(screen.getByTestId("neural-download")).toBeEnabled();
  fireEvent.change(screen.getByTestId("commentary-voices"), { target: { value: "device" } });
  expect(screen.queryByTestId("neural-pair")).toBeNull();
});
