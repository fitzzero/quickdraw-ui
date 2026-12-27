// What a test does on the page of a chat, and what it finds there.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Setter } from "#engine/screen";
import type { Playing } from "#web/play";
import type { Message, State } from "../demo/talk/screen";
import { expectSame } from "./pictures";

export type Talk = Window & { set: Setter<State>; playing: Playing };
export type { Message, State } from "../demo/talk/screen";

const WORDS =
  "One of us brings the lamps and the long table, and all of the others something to eat.";
/**
 * Words for each message, of any length. Letters of other scripts can look a bit otherwise when the engine draws them, and
 * that isn't what these tests are about.
 */
export const SAYS: Readonly<Record<number, string>> = Object.fromEntries(
  Array.from({ length: 80 }, (_, id) => [id, `${id}. ${WORDS.slice(0, 5 + ((id * 31) % 80))}`]),
);

export interface How {
  /** The browser draws the page, and the engine stays out of it. */
  readonly isPlain?: boolean;
  readonly count?: number;
}
export async function openTalk(
  page: Page,
  { isPlain = false, count = 60 }: How = {},
): Promise<void> {
  await page.goto(`/talk/index.html?every=0&count=${count}${isPlain ? "&plain" : ""}`);
  if (!isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
}
/** Whoever draws the page, it does the same. */
export function always(
  name: string,
  use: (page: Page, how: How) => Promise<void>,
  how?: How,
): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await openTalk(page, { ...how, isPlain });
      await use(page, { ...how, isPlain });
    });
  }
}

export const messages = (page: Page): Locator =>
  page.getByRole("group", { name: "Messages", exact: true });
export const draft = (page: Page): Locator =>
  page.getByRole("textbox", { name: "Write a message" });
export const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });

/** The next pictures have been drawn. */
export const drawn = (page: Page, count = 2): Promise<void> =>
  page.evaluate(async (all) => {
    for (let left = all; left > 0; left--) {
      await new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      });
    }
  }, count);
/** Somebody else writes something, or it comes from a server. */
export async function write(page: Page, says: string, who = "Ben"): Promise<void> {
  await page.evaluate(
    ([words, name]) =>
      (window as unknown as Talk).set(({ messages: all }) => ({
        messages: [...all, { id: (all.at(-1)?.id ?? 0) + 1, who: name, says: words }],
      })),
    [says, who] as const,
  );
  await drawn(page);
}
/** Gives some messages other words, by their ids. */
export async function rewrite(page: Page, words: Readonly<Record<number, string>>): Promise<void> {
  await page.evaluate(
    (all) =>
      (window as unknown as Talk).set(({ messages: now }) => ({
        messages: now.map((one): Message => ({ ...one, says: all[one.id] ?? one.says })),
      })),
    words,
  );
  await drawn(page);
}
/** How far the list is scrolled from its end, in pixels. */
export const fromEnd = (page: Page): Promise<number> =>
  messages(page).evaluate(
    (view) =>
      Math.round(
        ((view.firstElementChild?.getBoundingClientRect().bottom ?? 0) -
          view.getBoundingClientRect().bottom) *
          100,
      ) / 100,
  );
/** Scrolls so far up from the end, as after a real thumb. */
export async function scrollUp(page: Page, by: number): Promise<void> {
  await messages(page).evaluate((view, top) => {
    view.scrollTop = -top;
  }, by);
  // At rest, the page takes a look at what one sees.
  await page.waitForTimeout(250);
  await drawn(page);
}

/** A message that one sees as a whole: its number in the list, its words, and where it stands. */
export interface Seen {
  readonly at: number;
  readonly says: string;
  readonly clip: { x: number; y: number; width: number; height: number };
}
export const seenIn = (page: Page): Promise<readonly Seen[]> =>
  messages(page).evaluate((view) => {
    const { top, bottom } = view.getBoundingClientRect();
    return [...view.querySelectorAll<HTMLElement>(".r>*")].flatMap((row, at) => {
      const { x, y, width, height } = row.getBoundingClientRect();
      const isWhole = y >= top - 0.5 && y + height <= bottom + 0.5;
      return isWhole ? [{ at, says: row.innerText, clip: { x, y, width, height } }] : [];
    });
  });
interface Edges {
  readonly top: number;
  readonly bottom: number;
}
type Watching = Window & { pictures: Edges[][] };
/**
 * Does something, and says where these elements were in each picture meanwhile. It's the picture that counts: between two of
 * them, a browser can know of another size of the window already, and nobody sees anything of that.
 */
export async function inPictures(
  page: Page,
  all: readonly Locator[],
  does: () => Promise<unknown>,
): Promise<readonly (readonly Edges[])[]> {
  const elements = await Promise.all(all.map((one) => one.elementHandle()));
  await page.evaluate((watched) => {
    const pictures: Edges[][] = [];
    Object.assign(window, { pictures });
    const look = (): void => {
      // Each picture has its place from the beginning. When one is late, a browser tells of two at once, in any order.
      const edges: Edges[] = [];
      pictures.push(edges);
      // It says where they stand once everybody has done what they do before the next picture.
      const observer = new IntersectionObserver((seen) => {
        edges.push(...seen.map(({ boundingClientRect: { top, bottom } }) => ({ top, bottom })));
        observer.disconnect();
      });
      watched.forEach((one) => one && observer.observe(one));
      if ((window as unknown as Watching).pictures === pictures) {
        requestAnimationFrame(look);
      }
    };
    requestAnimationFrame(look);
  }, elements);
  await does();
  await drawn(page, 3);
  const pictures = await page.evaluate(() => {
    const { pictures: found } = window as unknown as Watching;
    Object.assign(window, { pictures: undefined });
    return found.filter((edges) => edges.length > 0);
  });
  expect(pictures.length).toBeGreaterThan(2);
  return pictures;
}
/**
 * Does something. In no picture after it, a message that one has seen as a whole stands anywhere else, and it looks the
 * same.
 */
export async function keeps(page: Page, does: () => Promise<unknown>, nth = 1): Promise<void> {
  const found = (await seenIn(page))[nth];
  expect(found, "one sees a message").toBeDefined();
  const { at, clip } = found as Seen;
  const before = await page.screenshot({ clip });
  const row = messages(page).locator(".r>*").nth(at);
  const pictures = await inPictures(page, [row], does);
  expect(pictures.map(([one]) => Math.round((one?.top ?? 0) * 10) / 10)).toEqual(
    pictures.map(() => Math.round(clip.y * 10) / 10),
  );
  await expectSame(page, test.info(), { html: before, engine: await page.screenshot({ clip }) });
}
/** Whether one sees the last message, whole, and right above the lower edge of the list. */
export async function expectEnd(page: Page, says?: string): Promise<void> {
  await drawn(page);
  const last = (await seenIn(page)).at(-1);
  const count = await messages(page).locator(".r").count();
  expect(last?.at, "the last one is in sight").toBe(count - 1);
  if (says !== undefined) {
    expect(last?.says).toContain(says);
  }
  expect(await fromEnd(page)).toBeCloseTo(0, 0);
}
