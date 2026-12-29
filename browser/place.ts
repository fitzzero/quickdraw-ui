// What a test does in the pages of place-app.ts, and what it finds there.
import { type Locator, type Page, test } from "playwright/test";
import type { PagePlace } from "#web/place";
import type { App, Chat, Going, Name } from "./place-app";
import { runApp } from "./run-app";

type Shop = Window & App;
export const CHATS: readonly Chat[] = Array.from({ length: 200 }, (_, at) => ({
  id: `Chat ${at}`,
}));

/** Opens the app. `isPlain` leaves the drawing to the browser. */
export const open = (page: Page, isPlain: boolean): Promise<void> =>
  runApp(page, "place-app.ts", [900, 600], isPlain);
/** Whoever draws the page, it does the same. */
export function always(name: string, use: (page: Page) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await open(page, isPlain);
      await use(page);
    });
  }
}

export const go = (page: Page, name: Name, at?: unknown, more: Going = {}): Promise<void> =>
  page.evaluate(([to, how]) => (window as unknown as Shop).go(to, how), [
    name,
    { at, ...more },
  ] as const);
/**
 * Goes to the chats, and they only come so many milliseconds later. By the clock of the page, because it waits for them by that
 * one as well. Says what is in the list until then.
 */
export const goAhead = (
  page: Page,
  at: PagePlace,
  chats: readonly Chat[],
  after: number,
): Promise<string> =>
  page.evaluate(
    ([place, all, wait]) =>
      new Promise((then) => {
        const shop = window as unknown as Shop;
        shop.go("Chats", { at: place });
        setTimeout(() => {
          const words = document.querySelector('[aria-label="List"]')?.textContent ?? "";
          shop.set(all);
          then(words);
        }, wait);
      }),
    [at, chats, after] as const,
  );
export const set = (page: Page, chats: readonly Chat[] | undefined): Promise<void> =>
  page.evaluate((all) => (window as unknown as Shop).set(all), chats);
export const link = (page: Page, name: Name): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shop).link(to), name);
export const turn = (page: Page, isNarrow: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Shop).turn(is), isNarrow);
export const seenIn = (page: Page): Promise<readonly number[]> =>
  page.evaluate(() => (window as unknown as Shop).seen);
/** As an app gets it back out of the address: a copy, made of text. */
export async function placeOn(page: Page): Promise<PagePlace> {
  const said = await page.evaluate(() => JSON.stringify((window as unknown as Shop).place()));
  return JSON.parse(said) as PagePlace;
}

export const list = (page: Page): Locator => page.getByRole("group", { name: "List", exact: true });
export const shelves = (page: Page): Locator =>
  page.getByRole("group", { name: "Places", exact: true });
/** The button in the row of a chat. */
export const more = (page: Page, id: string): Locator =>
  page
    .locator(".r", { hasText: new RegExp(`^${id}(?!\\d)`) })
    .getByRole("button", { name: "More" });

export const scrolledTo = (view: Locator): Promise<number> =>
  view.evaluate(({ scrollTop }) => scrollTop);
/** The browser tells about it with the next frame, and then the engine draws. */
export const scrollTo = (view: Locator, to: number): Promise<void> =>
  view.evaluate(async (element, top) => {
    element.scrollTop = top;
    for (let left = 3; left > 0; left--) {
      await new Promise((then) => {
        requestAnimationFrame(then);
      });
    }
  }, to);
/** The chat that one sees at the upper edge of the list, and how much of it is cut off there. */
export const topOf = (page: Page): Promise<readonly [id: string, cut: number]> =>
  list(page).evaluate((view) => {
    const { top } = view.getBoundingClientRect();
    for (const row of view.querySelectorAll(".r")) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom > top + 1) {
        const [id = ""] = /Chat \d+/.exec(row.textContent ?? "") ?? [];
        return [id, Math.round(top - rect.top)] as const;
      }
    }
    return ["", 0] as const;
  });
/** The last chat that begins in sight. */
export const lastOf = (page: Page): Promise<string> =>
  list(page).evaluate((view) => {
    const { bottom } = view.getBoundingClientRect();
    const rows = [...view.querySelectorAll(".r")];
    const seen = rows.filter((row) => row.getBoundingClientRect().top < bottom);
    return /Chat \d+/.exec(seen.at(-1)?.textContent ?? "")?.[0] ?? "";
  });
/** How far below the upper edge of the list a chat begins. */
export const standsAt = (page: Page, id: string): Promise<number> =>
  list(page).evaluate((view, name) => {
    const row = [...view.querySelectorAll(".r")].find(
      (one) => /Chat \d+/.exec(one.textContent ?? "")?.[0] === name,
    );
    const { top = Number.NaN } = row?.getBoundingClientRect() ?? {};
    return Math.round(top - view.getBoundingClientRect().top);
  }, id);
