// Counts what a page does: its pictures, its frames and what it writes. Those numbers are the same on every machine.
import { expect, type Page } from "playwright/test";

export interface Counts {
  /** Pictures that were drawn. */
  pictures: number;
  /** Frames in which something of ours ran. */
  frames: number;
  /** Changes to the HTML. */
  writes: number;
  /** How often open bubbles looked for a free place. */
  spots: number;
  /** How often the graphics card was told to draw something. */
  draws: number;
  /** Animation frames asked for that haven't run yet. */
  pending?: number;
}
export type Counted = Window & { counts: Counts };

/** From here on, the pages that this window opens are counted. */
export async function countIn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const counts: Counts = { pictures: 0, frames: 0, writes: 0, spots: 0, draws: 0 };
    Object.assign(window, { counts });
    // Each picture begins with that, however many calls it takes: a board paints one layer after the other.
    const { prototype } = WebGL2RenderingContext;
    const begin = prototype.viewport;
    prototype.viewport = function first(...sizes): void {
      counts.pictures++;
      begin.apply(this, sizes);
    };
    const draw = prototype.drawArraysInstanced;
    prototype.drawArraysInstanced = function drawn(...what): void {
      counts.draws++;
      draw.apply(this, what);
    };
    const pending = new Set<number>();
    const [ask, cancel] = [window.requestAnimationFrame, window.cancelAnimationFrame];
    window.requestAnimationFrame = (then) => {
      const id = ask.call(window, (time) => {
        pending.delete(id);
        [counts.frames, counts.pending] = [counts.frames + 1, pending.size];
        then(time);
      });
      counts.pending = pending.add(id).size;
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      pending.delete(id);
      counts.pending = pending.size;
      cancel.call(window, id);
    };
    window.addEventListener("load", () => {
      const what = { subtree: true, childList: true, characterData: true, attributes: true };
      const add = (records: readonly MutationRecord[]): void => {
        counts.writes += records.length;
      };
      const board = document.getElementById("board")?.firstElementChild?.shadowRoot;
      const seen = document.getElementById("app") ?? board?.querySelector(".bubbles");
      // Some tests only put their app into the page after that, and don't count what it writes.
      if (seen) {
        new MutationObserver(add).observe(seen, what);
      }
      const people = board?.querySelector(".corner.end");
      const left = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetLeft")?.get;
      if (people && left) {
        Object.defineProperty(people, "offsetLeft", {
          get(): number {
            counts.spots++;
            return left.call(this) as number;
          },
        });
      }
    });
  });
}
export const now = (page: Page): Promise<Counts> =>
  page.evaluate(() => ({ ...(window as unknown as Counted).counts }));
/** Does something, and finds out that it costs so much, and nothing more a bit later. */
export async function costs(
  page: Page,
  what: () => Promise<unknown>,
  wanted: Partial<Counts>,
): Promise<void> {
  // Whatever came before has been drawn by then.
  await page.evaluate(
    () =>
      new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      }),
  );
  const before = await now(page);
  const since = async (): Promise<Partial<Counts>> => {
    const all = Object.entries(await now(page)) as [keyof Counts, number][];
    return Object.fromEntries(all.map(([name, count]) => [name, count - (before[name] ?? 0)]));
  };
  await what();
  await expect.poll(since).toMatchObject(wanted);
  await page.waitForTimeout(200);
  expect(await since()).toMatchObject(wanted);
}
/** A busy machine can take that long for what is done in half a second elsewhere. */
export const PATIENT = { timeout: 20_000 };
/** Waits until no frame runs anymore, or nothing is written. */
export async function rests(page: Page, what: keyof Counts = "frames"): Promise<void> {
  let before = -1;
  const isStill = async (): Promise<boolean> => {
    const { [what]: count, pending = 0 } = await now(page);
    const isSame = count === before && (what !== "frames" || pending === 0);
    before = count ?? 0;
    return isSame;
  };
  await expect.poll(isStill, { ...PATIENT, intervals: [300] }).toBe(true);
}
/** How often the page has been laid out so far. Only Chrome says that. */
export async function layoutsOf(page: Page, browserName: string): Promise<() => Promise<number>> {
  const isChrome = browserName === "chromium";
  const chrome = isChrome ? await page.context().newCDPSession(page) : undefined;
  await chrome?.send("Performance.enable");
  return async () => {
    const { metrics } = (await chrome?.send("Performance.getMetrics")) ?? { metrics: [] };
    return metrics.find(({ name }) => name === "LayoutCount")?.value ?? 0;
  };
}
export const NOTHING = { pictures: 0, frames: 0, writes: 0 };
export const PICTURE = { pictures: 1, frames: 1 };
