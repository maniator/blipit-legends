/**
 * What a recording may show. Everything that can hold a name is hidden before it leaves the
 * device: all text but short numbers, all fields, and every attribute that isn't needed to draw the
 * page. Pictures drawn on a canvas, such as the 3D game, are not recorded at all.
 */

/** Spread on an element whose words are always the same, never on one that can show a name. */
export const SHOWN_IN_RECORDINGS = { "data-recording": "shown" } as const;

const SHOWN = "[data-recording=shown]";
/** Scores, counts and averages. Longer numbers can be a year in a name, or a phone number. */
const SHORT_NUMBER = /^[\s.,:/%+\-–—]*(\d[\s.,:/%+\-–—]*){0,3}$/;
/** Attributes that decide how a page looks. Anything else, such as `aria-label`, is hidden. */
const FOR_DRAWING =
  /^(class|id|style|type|role|rel|media|width|height|src|srcset|sizes|disabled|checked|selected|open|hidden|colspan|rowspan|rows|cols|size|dir|lang|viewbox|xmlns|d|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|points|transform|fill|stroke|(fill|stroke|stop|clip|font|text)-[\w-]+|offset|opacity|gradient\w+|preserveaspectratio|_csstext|rr_\w+)$/i;

const hide = (text: string): string => text.replace(/\S/g, "*");

export const maskText = (text: string, element?: Element | null): string =>
  SHORT_NUMBER.test(text) || element?.closest(SHOWN) ? text : hide(text);

export const maskAttribute = (name: string, value: string, element?: Element): string => {
  if (FOR_DRAWING.test(name)) return value;
  // Style sheets and the parts of a drawing are found by their address; links carry ids.
  if (/href$/i.test(name) && element && !element.matches("a, area")) return value;
  return hide(value);
};
