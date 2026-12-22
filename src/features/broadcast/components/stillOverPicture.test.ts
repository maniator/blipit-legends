import { readdirSync, readFileSync } from "fs";
import path from "path";
import { expect, it } from "vitest";

/** In Chrome on Windows, either of these over the 3D canvas stops the picture for about 0.3 s. */
const FREEZES = [
  /transition[^;]*\b(opacity|transform|all)\b[^;]*;/,
  /keyframes`[^`]*\b(opacity|transform)\b[^`]*`/,
];

it("nothing drawn over the 3D picture animates opacity or transform", () => {
  const files = readdirSync(__dirname, { recursive: true, encoding: "utf8" }).filter(
    (file) =>
      /\.tsx?$/.test(file) &&
      !file.includes(".test.") &&
      // Radio has no 3D picture to freeze.
      !file.startsWith("RadioScreen"),
  );
  expect(files.length).toBeGreaterThan(30);
  const offenders = files.filter((file) => {
    const source = readFileSync(path.join(__dirname, file), "utf8");
    return FREEZES.some((pattern) => pattern.test(source));
  });
  expect(offenders).toEqual([]);
});
