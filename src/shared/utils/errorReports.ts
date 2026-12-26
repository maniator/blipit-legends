import {
  chromeStackLineParser,
  createStackParser,
  DOMExceptionCoercer,
  ErrorCoercer,
  ErrorPropertiesBuilder,
  type Exception,
  geckoStackLineParser,
} from "@posthog/core/error-tracking";

import { openRoute } from "./analytics";

/**
 * How browsers begin their own messages about our code. Only this part is sent: what follows can
 * be a value, such as the name of a team.
 */
const KNOWN_MESSAGES = [
  /^Cannot (read|set) properties of (undefined|null)/,
  /^(undefined|null) is not an object/,
  /^can't access property/,
  /^[\w$.]+ is not (a function|a constructor|defined|iterable)/,
  /^Maximum call stack size exceeded|^too much recursion/,
  /^Invalid (array length|time value|date)/,
  /^Failed to fetch( dynamically imported module)?|^Load failed|^NetworkError/,
  /^error loading dynamically imported module|^Importing a module script failed/,
];
const ERROR_CODE = /^[A-Z]{1,8}\d{0,3}$/;

const builder = new ErrorPropertiesBuilder(
  [new DOMExceptionCoercer(), new ErrorCoercer()],
  createStackParser("web:javascript", chromeStackLineParser, geckoStackLineParser),
);

/** The place in the code says which error it was when its message is left out. */
const safeMessage = (message: string, error: unknown): string => {
  if (error instanceof DOMException) return error.name; // "QuotaExceededError"
  const code = (error as { code?: unknown } | undefined)?.code;
  if (typeof code === "string" && ERROR_CODE.test(code)) return code;
  for (const known of KNOWN_MESSAGES) {
    const [start] = known.exec(message) ?? [];
    if (start) return start;
  }
  return "(message left out)";
};

const OWN_FOLDERS = ["/assets/", "/help/_astro/"];

/** Only our own files: an address of a page has ids in it, and extensions are not ours. */
const ownFrames = (exception: Exception) =>
  exception.stacktrace?.frames?.filter(({ filename }) =>
    OWN_FOLDERS.some((folder) => filename?.startsWith(`${window.location.origin}${folder}`)),
  );

/** Sends an error to PostHog's error tracking, unless other people's code made it. */
export const sendError = (error: Error | DOMException, handled: boolean): boolean => {
  const { $exception_list: list, $exception_level } = builder.buildFromUnknown(error, {
    mechanism: { handled, type: "generic" },
  });
  const [thrown] = list;
  if (thrown.stacktrace?.frames?.length && !ownFrames(thrown)?.length) return false;
  let source: unknown = error;
  const $exception_list = list.map((exception) => {
    const type = exception.type ?? "Error";
    const value = safeMessage(exception.value ?? "", source);
    source = (source as Error | undefined)?.cause;
    const frames = ownFrames(exception);
    return {
      type,
      value,
      mechanism: exception.mechanism,
      ...(frames && { stacktrace: { type: "raw", frames } }),
    };
  });
  window.blipitReport?.("$exception", { $exception_list, $exception_level }, openRoute());
  return true;
};
