import { bones } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { expect, it } from "vitest";
import { sample } from "#twin/sample";
import { DRAWINGS } from "../drawings";
import { pagesOf } from "./pages";

it("has a page for each screen, and one for a whole back end", () => {
  const pages = Object.entries(DRAWINGS).flatMap(([file, drawing]) => pagesOf(file, drawing));
  expect(new Set(pages.map(({ key }) => key)).size).toBe(pages.length);
  for (const { drawing, screen } of pages) {
    const values = sample(drawing, screen);
    expect(() => write({ drawing, screen, values }, bones)).not.toThrow();
  }
  expect(pages.find(({ key }) => key === "night-post")).toMatchObject({ wide: 390, high: 844 });
});
