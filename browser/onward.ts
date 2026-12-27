// What the tests about the focus have in common: who has it, and how somebody presses something.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, State } from "./onward-app";
import { runApp } from "./run-app";

type Desk = Window & { readonly app: App };
export const WINDOW = { width: 400, height: 600 };

/** What has the focus. */
export interface Now {
  /** Its name, or its words, or what it is when it's only a box. */
  readonly on: string;
  readonly isField: boolean;
  /** The first word of the row that it's in. */
  readonly row: string;
  /** The words in it that are marked. */
  readonly marked: string;
  readonly hasRing: boolean;
}
export const now = (page: Page): Promise<Now> =>
  page.evaluate(() => {
    const outside = document.activeElement ?? document.body;
    const one = outside.shadowRoot?.activeElement ?? outside;
    const isUsed = one.matches("button,a,h1,h2,input,textarea");
    const name = one.getAttribute("aria-label") ?? one.textContent ?? "";
    const row = one.closest(".r");
    const said = [...(row?.querySelectorAll("span,input") ?? [])].map((words) =>
      words instanceof HTMLInputElement ? words.value : words.textContent,
    );
    const isField = one instanceof HTMLInputElement || one instanceof HTMLTextAreaElement;
    const markedIn = ({ value, selectionStart, selectionEnd }: HTMLInputElement): string =>
      value.slice(selectionStart ?? 0, selectionEnd ?? 0);
    return {
      on: one === document.body ? "nothing" : isUsed ? name : "a box",
      isField,
      row: said.find((words) => words) ?? "",
      marked: isField ? markedIn(one as HTMLInputElement) : "",
      hasRing: getComputedStyle(one).outlineStyle !== "none",
    };
  });

/** A press can still be on its way in there, and so can its answer. */
export const expectNow = (page: Page, wanted: Partial<Now>): Promise<void> =>
  expect.poll(() => now(page)).toMatchObject(wanted);

export const button = (page: Page, name: string, row = ""): Locator =>
  (row === "" ? page.locator("#app") : rowOf(page, row)).getByRole("button", { name, exact: true });
/** Words that nobody can press. Where they stand is another place with the letters of another machine. */
export const nothing = (page: Page): Locator => page.getByText("Ada", { exact: true });
export const field = (page: Page, name: string): Locator =>
  page.getByRole("textbox", { name, exact: true });
export const rowOf = (page: Page, name: string): Locator =>
  page.locator(".r").filter({ has: page.getByText(name, { exact: true }) });

/** How somebody presses something. */
export const HANDS = {
  "the mouse": (what: Locator) => what.click(),
  "a finger": (what: Locator) => what.tap(),
  "the keyboard": async (what: Locator) => {
    await what.focus();
    await what.page().keyboard.press("Enter");
  },
} as const;
export type Hand = keyof typeof HANDS;
export const handsOf = Object.keys(HANDS) as readonly Hand[];

// --- the app

export const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Desk).app.set(to), change);
/** From now on, the server takes so long for an answer. */
export const slow = (page: Page, after: number): Promise<void> =>
  page.evaluate((by) => {
    (window as unknown as Desk).app.after = by;
  }, after);
/** With `slow(page, Infinity)`, the server only answers now, however long a busy machine has taken for all else. */
export const answer = (page: Page): Promise<void> =>
  page.evaluate(() => {
    for (const one of (window as unknown as Desk).app.answers.splice(0)) {
      one();
    }
  });
/** What code has heard since somebody asked. */
export const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Desk).app.heard.splice(0));
/** So many milliseconds go by. A browser does all of its own in there as well, and that has a clock of its own. */
export async function pass(page: Page, time = 50): Promise<void> {
  await page.evaluate(
    () =>
      new Promise((then) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = then;
        port2.postMessage(0);
      }),
  );
  await page.clock.runFor(time);
}
export async function open(page: Page, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.clock.install();
  await runApp(page, "onward-app.ts", [WINDOW.width, WINDOW.height], isPlain);
}
/** Whoever draws the page, it does the same. */
export function always(name: string, use: (page: Page) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await open(page, isPlain);
      await use(page);
    });
  }
}
/** As in Safari: a button that somebody presses with the mouse doesn't get the focus. */
export const asInSafari = (page: Page): Promise<void> =>
  page.evaluate(() => {
    document.addEventListener("mousedown", (event) => {
      if (event.target instanceof Element && event.target.closest("button,a")) {
        event.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }
    });
  });
