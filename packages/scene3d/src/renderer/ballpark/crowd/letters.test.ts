import { afterEach, expect, it, vi } from "vitest";

import { paintRow } from "../../logoRow";
import { createLetters } from "./letters";

vi.mock("../../logoRow", () => ({ paintRow: vi.fn() }));
afterEach(() => {
  vi.restoreAllMocks();
});

it("pairs both clubs' logos and roster backs across rows without padding numbers", async () => {
  const fillText = vi.fn();
  const putImageData = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillText,
    putImageData,
    drawImage: vi.fn(),
  } as never);
  const colors = { primary: "#990000", secondary: "#eeeeee" };
  const away = {
    ...colors,
    home: false,
    abbreviation: "VIS",
    fanColors: { ...colors, primary: "#008800" },
    fanShirts: [{ name: "LEE", number: 7 }],
  };
  const home = {
    ...colors,
    home: true,
    abbreviation: "HOM",
    fanShirts: [
      { name: "WU", number: 0 },
      { name: "FOX", number: 20 },
      { name: "RAY", number: 98 },
    ],
  };
  const pixels = {} as ImageData;
  vi.mocked(paintRow).mockResolvedValue(pixels);
  const texture = createLetters([away, home], async (team) => team.primary);
  await vi.waitFor(() => expect(putImageData).toHaveBeenCalledTimes(2));
  expect(paintRow).toHaveBeenCalledWith(["#008800"], 128);
  expect(paintRow).toHaveBeenCalledWith(["#990000"], 128);
  expect(putImageData).toHaveBeenCalledWith(pixels, 256, 0);
  expect(putImageData).toHaveBeenCalledWith(pixels, 384, 0);
  expect(texture.image.height).toBe(256);
  expect(fillText).toHaveBeenCalledWith("LEE", 576, 18, 118);
  expect(fillText).toHaveBeenCalledWith("7", 576, 81, 110);
  expect(fillText).toHaveBeenCalledWith("0", 704, 81, 110);
  expect(fillText).toHaveBeenCalledWith("RAY", 192, 146, 118);
  expect(fillText).toHaveBeenCalledWith("98", 192, 209, 110);
  texture.dispose();
});
