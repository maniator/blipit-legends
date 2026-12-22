import { expect, it } from "vitest";

import { maskAttribute, maskText } from "./masking";

const element = (html: string): Element => {
  document.body.innerHTML = html;
  return document.body.querySelector("[id=x]")!;
};

it("hides words, keeps their shape, and shows numbers", () => {
  expect(maskText("Babe Ruth")).toBe("**** ****");
  expect(maskText("José 24")).toBe("**** **");
  expect(maskText("3 - 2")).toBe("3 - 2");
  expect(maskText(".312")).toBe(".312");
  expect(maskText("1927")).toBe("****");
  expect(maskText("555-1234")).toBe("********");
});

it("shows only words marked as always the same", () => {
  expect(maskText("Home", element('<p data-recording="shown"><b id="x"></b></p>'))).toBe("Home");
  expect(maskText("Home", element('<p><b id="x"></b></p>'))).toBe("****");
});

it("hides every attribute that isn't needed to draw the page", () => {
  const image = element('<img id="x" />');
  expect(maskAttribute("alt", "Babe Ruth", image)).toBe("**** ****");
  expect(maskAttribute("aria-label", "Babe", image)).toBe("****");
  expect(maskAttribute("value", "Babe", image)).toBe("****");
  expect(maskAttribute("title", "Babe", image)).toBe("****");
  expect(maskAttribute("class", "big", image)).toBe("big");
  expect(maskAttribute("width", "20", image)).toBe("20");
});

it("hides where links go, but not where style sheets are", () => {
  expect(maskAttribute("href", "/teams/ct_1", element('<a id="x"></a>'))).toBe("***********");
  expect(maskAttribute("href", "/a.css", element('<link id="x" />'))).toBe("/a.css");
});
