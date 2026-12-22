/** Spoken-English helpers. Everything the booth says is written the way it is said. */

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORDINALS: Record<string, string> = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth",
};

/** 0–999 in words. */
export const spell = (n: number): string => {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` ${spell(rest)}` : ""}`;
};

export const ordinal = (n: number): string => {
  const [last, ...head] = spell(n).split("-").reverse();
  const word = ORDINALS[last] ?? (last.endsWith("y") ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return [...head.reverse(), word].join("-");
};

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${spell(n)} ${n === 1 ? one : many}`;

export const listOf = (items: string[]): string =>
  items.length < 3
    ? items.join(" and ")
    : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;

/** Capitalizes sentence starts, so templates never have to care where a name lands. */
export const sentenceCase = (text: string): string =>
  text.replace(
    /(^|[.!?…]["”]?\s+)([a-z])/g,
    (_, lead: string, c: string) => lead + c.toUpperCase(),
  );

/** Conversational broadcast pace, including the breath after a sentence. */
export const estimateSeconds = (text: string): number =>
  0.25 + text.length / 15.5 + (text.match(/[.!?…]\s/g)?.length ?? 0) * 0.3;

export const secondsFor = (lines: readonly { text: string }[]): number =>
  lines.reduce((sum, line) => sum + estimateSeconds(line.text), 0);
