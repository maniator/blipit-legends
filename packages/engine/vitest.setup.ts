import { afterEach } from "vitest";

// Whole games never pause, so the runner gets a moment between tests to report on them.
afterEach(() => new Promise<void>((resolve) => void setTimeout(resolve, 0)));
