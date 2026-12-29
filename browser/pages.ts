// The pages that the tests open: every screen of every drawing, and each of them once more with what can
// lie on top.
import type { Page } from "playwright/test";
import { choices } from "#twin/sample";
import { DRAWINGS } from "../demo/drawings";
import { pagesOf } from "../demo/same/pages";
import { PATIENT } from "./waits";

export interface Shown {
  /** What stands behind the `#` of its address. */
  readonly key: string;
  readonly width: number;
  readonly height: number;
}
export const PAGES: readonly Shown[] = Object.entries(DRAWINGS)
  .flatMap(([file, drawing]) => pagesOf(file, drawing))
  .flatMap(({ key, drawing, screen, wide: width, high: height }) => {
    const onTop = choices(drawing, screen).filter(({ states }) => !states);
    return ["", ...onTop.map((choice) => `|${choice.key}`)].map((more) => ({
      ...{ key: `${key}${more}`, width, height },
    }));
  });

/** Opens one page as large as the window, and waits until the engine draws it. */
export async function openPage(page: Page, key: string): Promise<void> {
  await page.goto(`/same/index.html#${encodeURIComponent(key)}`);
  await drawnBy(page, "Engine");
  // The buttons say who draws, so they would never look the same.
  await page.addStyleTag({ content: "#hands{visibility:hidden}" });
}
export const drawnBy = async (page: Page, who: "Engine" | "HTML"): Promise<void> => {
  await page.waitForFunction(
    (name) => document.querySelector("#flip")?.textContent === name,
    who,
    PATIENT,
  );
};
export const flip = async (page: Page): Promise<void> => {
  await page.evaluate(() => document.querySelector<HTMLElement>("#flip")?.click());
};
