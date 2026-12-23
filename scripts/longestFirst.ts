import { readFileSync } from "node:fs";
import path from "node:path";

import { BaseSequencer, type TestSpecification } from "vitest/node";

const seconds: Record<string, number> = JSON.parse(
  readFileSync(path.join(__dirname, "long-unit-tests.json"), "utf8"),
);

const secondsOf = ({ moduleId }: TestSpecification) =>
  seconds[path.relative(path.join(__dirname, ".."), moduleId).replaceAll("\\", "/")] ?? 0;

/** Starts the long test files first, so that none of them runs on alone at the end. */
export class LongestFirst extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const usual = await super.sort(files);
    return usual.sort((a, b) => secondsOf(b) - secondsOf(a));
  }
}
