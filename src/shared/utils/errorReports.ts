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

/** Written by the browser, about the code. JSON's SyntaxError is not here: it quotes the file. */
const BROWSER_ERRORS = /^(TypeError|ReferenceError|RangeError)$/;
const ERROR_CODE = /^[A-Z]{1,8}\d{0,3}$/;
const CODE_WORD = /^[a-z]\w{0,30}$/;
const MOST_LETTERS = 200;

const builder = new ErrorPropertiesBuilder(
  [new DOMExceptionCoercer(), new ErrorCoercer()],
  createStackParser("web:javascript", chromeStackLineParser, geckoStackLineParser),
);

/** Anything in quotes can be a name, unless it is a plain word of the code. */
const withoutQuotes = (message: string): string =>
  message.replace(/(["'`])(.*)\1/s, (_all, quote: string, inside: string) =>
    CODE_WORD.test(inside) ? `${quote}${inside}${quote}` : `${quote}…${quote}`,
  );

/**
 * The game's own messages, and those of its database, can hold a team or a whole save. They are
 * left out: the place in the code says which one it was.
 */
const safeMessage = (type: string, message: string, error: unknown): string => {
  if (BROWSER_ERRORS.test(type))
    return withoutQuotes(message.replace(/\bhttps?:\S+/g, "(address)")).slice(0, MOST_LETTERS);
  if (error instanceof DOMException) return error.name; // "QuotaExceededError"
  const code = (error as { code?: unknown } | undefined)?.code;
  return typeof code === "string" && ERROR_CODE.test(code) ? code : "(message left out)";
};

/** Only files of the game: an address of a page has ids in it, and extensions are not ours. */
const ownFrames = (exception: Exception) =>
  exception.stacktrace?.frames?.filter(({ filename }) =>
    filename?.startsWith(`${window.location.origin}/assets/`),
  );

/** Sends an error to PostHog's error tracking, or nothing when it didn't come from the game. */
export const sendError = (error: unknown, handled: boolean): void => {
  // Something thrown that is not an error has no place in the code to look at.
  if (!(error instanceof Error || error instanceof DOMException)) return;
  const { $exception_list: list, $exception_level } = builder.buildFromUnknown(error, {
    mechanism: { handled, type: "generic" },
  });
  const [thrown] = list;
  if (thrown.stacktrace?.frames?.length && !ownFrames(thrown)?.length) return;
  let source: unknown = error;
  const $exception_list = list.map((exception) => {
    const type = exception.type ?? "Error";
    const value = safeMessage(type, exception.value ?? "", source);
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
};
