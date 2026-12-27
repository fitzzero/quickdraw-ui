// What each small thing costs, in counts, because those are the same on every machine. While nothing
// changes, nothing of ours runs at all.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Setter, State } from "../demo/team/main";
import { middleOf, openDrawn, quiet } from "./board";

interface Counts {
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
type Counted = Window & { counts: Counts };
type Hatch = Window & { set: Setter<State> };

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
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
      new MutationObserver(add).observe(seen as Element, what);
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
});
const now = (page: Page): Promise<Counts> =>
  page.evaluate(() => ({ ...(window as unknown as Counted).counts }));
/** Does something, and finds out that it costs so much, and nothing more a bit later. */
async function costs(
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
const openChats = async (page: Page, every = 0, count = 20): Promise<void> => {
  await page.goto(`/chats/index.html?shipped&every=${every}&count=${count}`);
  await expect(page.locator("canvas")).toBeVisible();
};
/** A busy machine can take that long for what is done in half a second elsewhere. */
const PATIENT = { timeout: 20_000 };
/** Waits until no frame runs anymore, or nothing is written. */
async function rests(page: Page, what: keyof Counts = "frames"): Promise<void> {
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
async function layoutsOf(page: Page, browserName: string): Promise<() => Promise<number>> {
  const isChrome = browserName === "chromium";
  const chrome = isChrome ? await page.context().newCDPSession(page) : undefined;
  await chrome?.send("Performance.enable");
  return async () => {
    const { metrics } = (await chrome?.send("Performance.getMetrics")) ?? { metrics: [] };
    return metrics.find(({ name }) => name === "LayoutCount")?.value ?? 0;
  };
}
const NOTHING = { pictures: 0, frames: 0, writes: 0 };
const PICTURE = { pictures: 1, frames: 1 };

test("nothing runs while nothing changes", async ({ page }) => {
  await openChats(page);
  await costs(page, () => page.waitForTimeout(1000), NOTHING);
  // Nor while somebody only looks for something with the mouse.
  await costs(page, () => page.mouse.move(200, 600, { steps: 10 }), NOTHING);
});

test("one change is one picture", async ({ page }) => {
  await openChats(page);
  await page.mouse.move(337, 40);
  await costs(page, () => page.mouse.down(), { ...PICTURE, writes: 0 });
  // The button comes up again, and the dialog opens. One picture shows both.
  await costs(page, () => page.mouse.up(), PICTURE);
  // The first letter wakes the button below. The field shows the others by itself.
  await costs(page, () => page.keyboard.press("a"), { ...PICTURE, writes: 1 });
  await costs(page, () => page.keyboard.press("a"), NOTHING);
  await costs(page, () => page.keyboard.press("Escape"), PICTURE);
  await page.getByRole("textbox", { name: "Write a message" }).click();
  await page.keyboard.press("a");
  // Nothing on the page is different but a chat that has come.
  await costs(page, () => page.keyboard.press("Enter"), PICTURE);
});

test("a new size of the window is one picture as well", async ({ page }) => {
  await openChats(page);
  const narrower = (): Promise<void> => page.setViewportSize({ width: 360, height: 700 });
  await costs(page, narrower, { pictures: 1 });
  // Also when something else changes in the same moment.
  await page.goto("/team/index.html");
  await expect(page.locator("canvas")).toBeVisible();
  const both = (): Promise<void> =>
    page.evaluate(() => {
      (window as unknown as Hatch).set(() => ({ said: "Narrower" }));
      (document.getElementById("app") as HTMLElement).style.width = "300px";
    });
  await costs(page, both, { pictures: 1 });
});

test("a chat that changes writes only its own row", async ({ page }) => {
  await openChats(page, 300);
  const before = await now(page);
  await expect.poll(async () => (await now(page)).pictures - before.pictures).toBeGreaterThan(3);
  const { pictures, frames, writes } = await now(page);
  expect(frames - before.frames).toBe(pictures - before.pictures);
  // The dot comes or goes, and nothing else is touched. A browser tells about that a bit later, so at
  // the edges one may be counted without the other.
  const more = writes - before.writes - (pictures - before.pictures);
  expect(Math.abs(more)).toBeLessThanOrEqual(1);
});

test("20 remarks and a question go along with the view, and nothing is laid out for that", async ({
  page,
  browserName,
}) => {
  const [boxes, notes] = [Array.from({ length: 20 }, (_, k) => `Box ${k}`), new Array<unknown>()];
  for (const name of boxes) {
    notes.push({ id: name, says: `About ${name}`, on: `Page.${name}`, by: "Ada" });
  }
  notes.push({ id: "asked", says: "What is this for?", on: "Page.Box 3", by: "Eva", asks: true });
  const text = `Page: screen, 390 x 844\n${boxes.map((name) => `  ${name}: 24 high\n`).join("")}`;
  await openDrawn(page, text, { notes });
  await expect(page.locator(".remarks")).toHaveCount(20);
  await expect(page.locator(".bubble.asks")).toBeVisible();
  await page.mouse.move(200, 400);
  await rests(page);
  await costs(page, () => page.waitForTimeout(1000), NOTHING);
  const layouts = await layoutsOf(page, browserName);
  const before = await layouts();
  // Each folded corner, the bubble and its line, and they only get another `transform`.
  const moved = { pictures: 1, frames: 1, writes: 22 };
  for (const [x, y] of [
    [8, 0],
    [0, 12],
    [-20, 6],
  ] as const) {
    await costs(page, () => page.mouse.wheel(x, y), moved);
  }
  expect(await layouts()).toBe(before);
  // While somebody pushes the board, the bubble only rides along and stays in the window.
  await page.waitForTimeout(200);
  const startSpots = (await now(page)).spots;
  await page.mouse.move(700, 400);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(100, 420, { steps: 8 });
  await rests(page);
  expect((await now(page)).spots).toBe(startSpots);
  expect((await page.locator(".bubble.asks").boundingBox())?.x).toBeGreaterThanOrEqual(8);
  await page.mouse.up({ button: "right" });
  await expect.poll(async () => (await now(page)).spots - startSpots).toBe(1);
  // The same when the wheel moves the board across several frames: it looks once after resting. On a slow machine, a
  // single frame can take so long that the view rests in between, and then it may look there as well.
  const { counts, rests: most } = await page.evaluate(async () => {
    const all = (window as unknown as Counted).counts;
    const canvas = document
      .getElementById("board")
      ?.firstElementChild?.shadowRoot?.querySelector("canvas");
    let [last, long] = [performance.now(), 0];
    const { spots } = all;
    for (let k = 0; k < 5; k++) {
      canvas?.dispatchEvent(
        new WheelEvent("wheel", { deltaX: -40, clientX: 400, clientY: 400, cancelable: true }),
      );
      await new Promise((then) => {
        requestAnimationFrame(then);
      });
      long += Number(performance.now() - last > 100);
      last = performance.now();
    }
    return { counts: [spots, all.spots], rests: long };
  });
  const [first = 0, last = 0] = counts;
  expect(last - first).toBeLessThanOrEqual(most);
  await expect.poll(async () => (await now(page)).spots).toBeGreaterThan(first);
  await rests(page);
  expect((await now(page)).spots - first).toBeLessThanOrEqual(most + 1);
});

test("a mouse that only moves over a board draws nothing, and the light near a hand goes out again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/board/index.html?new");
  await page.mouse.move(200, 300);
  await rests(page);
  await costs(page, () => page.mouse.move(700, 500, { steps: 20 }), NOTHING);
  await page.keyboard.press("p");
  await page.mouse.down();
  await page.mouse.move(800, 600, { steps: 3 });
  await rests(page);
  // While the hand holds still, nothing runs. And each of its moves is one picture, as without the light.
  await costs(page, () => page.waitForTimeout(500), NOTHING);
  await costs(page, () => page.mouse.move(820, 610), PICTURE);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.keyboard.press("v");
  await rests(page);
  await costs(page, () => page.mouse.move(300, 300, { steps: 20 }), NOTHING);
});

test("with any tool, a mouse at rest costs nothing, also where it shows what a press would do", async ({
  page,
}) => {
  await openDrawn(page, "Page: screen, 390 x 844\n  Dragon: 200 high\n");
  const { width: wide, height: high } = page.viewportSize() ?? { width: 0, height: 0 };
  for (const letter of "hpbtufiac") {
    await page.keyboard.press(letter);
    // In the page, and beside it.
    for (const across of [0.5, 0.1]) {
      await page.mouse.move(wide * across, high * 0.6, { steps: 3 });
      await rests(page);
      await costs(page, () => page.waitForTimeout(300), NOTHING);
    }
  }
});

test("a frame around several is one picture for each move, and nothing goes on after that", async ({
  page,
}) => {
  await openDrawn(
    page,
    ["Home", "Shop", "Cart"].map((name) => `${name}: screen, 390 x 844\n`).join("\n"),
    { places: { Home: [0, 0], Shop: [500, 0], Cart: [1000, 0] } },
  );
  // Below them, where the board is free.
  const [x, y] = await middleOf(page, "Shop");
  const low = y + 300;
  await page.mouse.move(x, low);
  await rests(page);
  await page.mouse.down();
  await page.mouse.move(x - 40, low - 20, { steps: 3 });
  await rests(page);
  await costs(page, () => page.waitForTimeout(500), NOTHING);
  // One that takes nothing more, and one that takes a page.
  await costs(page, () => page.mouse.move(x - 60, low - 30), PICTURE);
  await costs(page, () => page.mouse.move(x - 60, y), PICTURE);
  await costs(page, () => page.mouse.move(x - 260, y), PICTURE);
  await page.mouse.up();
  await expect(page.getByText("2 pages")).toBeVisible();
  await rests(page);
  await costs(page, () => page.waitForTimeout(500), NOTHING);
  // Whoever carries both of them needs one for each move as well.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 10, { steps: 3 });
  await rests(page);
  await costs(page, () => page.mouse.move(x + 60, y + 20), PICTURE);
  await page.mouse.up();
  await rests(page);
  await costs(page, () => page.waitForTimeout(500), NOTHING);
});

test("a thread that is open costs nothing while nobody does anything, nor while somebody writes", async ({
  page,
}) => {
  await openDrawn(page, "Page: screen, 390 x 844\n  Dragon: 200 high\n");
  // The first one is the board. The other one is only the die.
  await page.locator("canvas").first().click();
  await page.keyboard.press("/");
  await page.keyboard.type("Is this right?");
  await page.keyboard.press("Enter");
  await expect(page.locator(".word p")).toHaveText("Is this right?");
  await expect(page.locator(".pins .pin")).toHaveText(["1"]);
  await rests(page);
  await costs(page, () => page.waitForTimeout(1000), NOTHING);
  await costs(page, () => page.keyboard.type("And this one"), NOTHING);
  // The pin goes along with its box, in the same picture.
  await page.mouse.move(700, 600);
  await costs(page, () => page.mouse.wheel(0, 12), PICTURE);
});

test("from the side, a board at rest draws nothing either, and each move of it is a handful of draws", async ({
  page,
}) => {
  const openPages = async (count: number): Promise<void> => {
    const one = "screen, 390 x 844\n  Head: 64 high, row\n    Go: button\n  List: rest\n";
    await openDrawn(page, Array.from({ length: count }, (_, k) => `Page ${k}: ${one}`).join("\n"));
    await quiet(page);
  };
  const move = async (): Promise<void> => {
    const { draws } = await now(page);
    await costs(page, () => page.mouse.wheel(0, 12), PICTURE);
    expect((await now(page)).draws - draws).toBeLessThanOrEqual(6);
  };
  await openPages(3);
  await page.mouse.move(640, 120);
  for (const face of ["2", "4", "3"]) {
    // It turns for a while, and that ends. The first picture from there can take long, and it isn't the last one.
    await page.keyboard.press(face);
    await quiet(page);
    await costs(page, () => page.waitForTimeout(1000), NOTHING);
    const [x, y] = await middleOf(page, "Page 1.List");
    // What is below the mouse gets a ring, and after that it can go anywhere in there.
    await page.mouse.move(x, y);
    await quiet(page);
    await costs(page, () => page.mouse.move(x + 20, y + 30, { steps: 10 }), NOTHING);
    await move();
  }
  await page.keyboard.press("1");
  await quiet(page);
  await costs(page, () => page.waitForTimeout(500), NOTHING);
  // It takes no more of them, however many pages there are.
  await openPages(40);
  await page.keyboard.press("2");
  await quiet(page);
  await move();
});

test("the editor costs nothing while it's open, nor while somebody types in it, and the view goes on below it", async ({
  page,
  browserName,
}) => {
  await openDrawn(page, "Page: screen, 390 x 844\n  Dragon: 200 high\n");
  // The first one is the board. The other one is only the die.
  await page.locator("canvas").first().click();
  const editor = page.getByRole("form");
  await expect(editor).toBeVisible();
  await rests(page);
  await costs(page, () => page.waitForTimeout(1000), NOTHING);
  await editor.getByRole("textbox", { name: "Remark" }).click();
  await costs(page, () => page.keyboard.type("Never two of them"), NOTHING);
  await page.keyboard.press("Escape");
  await page.mouse.move(700, 600);
  await rests(page);
  const layouts = await layoutsOf(page, browserName);
  const before = await layouts();
  await costs(page, () => page.mouse.wheel(0, 12), PICTURE);
  expect(await layouts()).toBe(before);
});

test.describe("on a board, every step at once", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a state, a list and a word that lights up are one picture each, and nothing runs after that", async ({
    page,
  }) => {
    const text = `Page: screen, 390 x 844
  List: rest
    Row: 60 high, only in filled, many
    Hint: text "None", only in empty
`;
    await openDrawn(page, text);
    await rests(page);
    // The list shows three boxes, and stands still.
    await costs(page, () => page.waitForTimeout(1000), NOTHING);
    const empty = await middleOf(page, "Page.List: empty");
    const filled = await middleOf(page, "Page.List: filled");
    const row = await middleOf(page, "Page.List.Row");
    // Letters that nobody has seen yet need a picture of their own first. From then on, they're there. Two quick clicks can
    // be over before there is any picture.
    for (const state of [empty, filled]) {
      await page.mouse.click(...state);
      await rests(page);
    }
    await costs(page, () => page.mouse.move(...empty), PICTURE);
    await page.mouse.down();
    await costs(page, () => page.mouse.up(), PICTURE);
    await page.mouse.click(...filled);
    await page.mouse.click(...row);
    const many = page.getByRole("button", { name: "Many" });
    // On its way there, the mouse leaves the row, and that's a picture as well.
    await many.hover();
    await rests(page);
    for (let turn = 0; turn < 2; turn++) {
      await costs(page, () => many.click(), PICTURE);
    }
    // Somebody else draws in a state that one doesn't see. The word for it is lit for three seconds, and then it goes.
    // With a picture for every frame, that would be more than a hundred of them.
    await page.mouse.move(100, 400);
    await rests(page);
    const { pictures: before } = await now(page);
    await page.evaluate(() => {
      const { wire } = window as unknown as {
        wire: { seat: (who: object) => { send: (sent: object) => Promise<unknown> } };
      };
      const { n } = JSON.parse(localStorage.getItem("quickdraw-board") ?? "{}") as { n: number };
      const box = { name: "Start", kind: "button", onlyIn: "empty" };
      const changes = [{ do: "add", into: "Page.List", box }];
      return wire.seat({ id: "ben", name: "Ben" }).send({ id: "one", page: "ben", at: n, changes });
    });
    await page.waitForTimeout(3500);
    await rests(page);
    const { pictures: after } = await now(page);
    expect(after - before).toBeGreaterThan(1);
    expect(after - before).toBeLessThan(10);
    await costs(page, () => page.waitForTimeout(1000), NOTHING);
  });
});

test("somebody who comes in above is one picture, also when that moves the list", async ({
  page,
}) => {
  await page.goto("/team/index.html");
  await expect(page.locator("canvas")).toBeVisible();
  // This comes from outside, and so with the next frame. A press doesn't wait for one.
  const show = (from: number): Promise<void> =>
    page.evaluate((first) => {
      const guests = Array.from({ length: 60 }, (_, at) => ({ id: `Guest ${at}`, group: "Hall" }));
      const groups = [{ id: "Hall", people: guests.slice(first) }];
      (window as unknown as Hatch).set(() => ({ groups }));
    }, from);
  const view = page.locator(".v");
  await show(1);
  // Before that, there isn't enough in the list to scroll it.
  await expect(page.getByText("Guest 59", { exact: true })).toBeAttached();
  await view.evaluate((element) => {
    element.scrollTop = 600;
  });
  // The browser tells about our own scrolling with the frame after that. Nobody draws for it.
  await costs(page, () => show(0), PICTURE);
  expect(await view.evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(620);
});

test.describe("with 1,000 chats", () => {
  const MOST = 200;
  const rows = (page: Page): Locator => page.locator(".r");
  /** Rows come a few at a time, and as many others go, until all are where they belong. */
  const settled = async (page: Page): Promise<void> => {
    await expect(rows(page)).toHaveCount(MOST, PATIENT);
    await rests(page);
  };
  const scrollTo = async (page: Page, to: number): Promise<void> => {
    await page.locator(".v").evaluate((view, top) => {
      view.scrollTop = top;
    }, to);
  };

  test("only 200 rows are there, and nothing runs while nothing changes", async ({ page }) => {
    await openChats(page, 0, 1000);
    await settled(page);
    await costs(page, () => page.waitForTimeout(1000), NOTHING);
    // Wherever somebody goes, what one sees is there in the same frame, and never are there more.
    const most = await page.locator(".v").evaluate(async (view) => {
      let count = 0;
      const look = (): number => document.querySelectorAll(".r").length;
      new MutationObserver(() => (count = Math.max(count, look()))).observe(view, {
        ...{ subtree: true, childList: true },
      });
      for (const top of [500, 1200, 41_000, 41_300, 90_000, 60_000, 0]) {
        view.scrollTop = top;
        await new Promise((then) => {
          requestAnimationFrame(() => requestAnimationFrame(then));
        });
      }
      return count;
    });
    expect(most).toBeLessThanOrEqual(MOST);
    await settled(page);
  });

  test("a chat that changes costs one picture and one write, and nothing far away", async ({
    page,
  }) => {
    // One of the first eight changes ten times a second.
    await openChats(page, 100, 1000);
    await expect(rows(page)).toHaveCount(MOST, PATIENT);
    const [start, before] = [Date.now(), await now(page)];
    const pictures = async (): Promise<number> => (await now(page)).pictures - before.pictures;
    await expect.poll(pictures, PATIENT).toBeGreaterThan(3);
    const after = await now(page);
    const writes = after.writes - before.writes;
    // Each picture shows a change, and a busy machine may show two of them at once. At the edges, one may
    // be counted without the other.
    expect(after.pictures - before.pictures).toBeLessThanOrEqual(writes + 1);
    expect(writes).toBeLessThanOrEqual((Date.now() - start) / 100 + 1);
    await scrollTo(page, 41_000);
    // The rows of the first ones go as others come. From then on there's nothing to write.
    await expect(page.locator("[aria-posinset='8']")).toHaveCount(0, PATIENT);
    await rests(page, "writes");
    const { pictures: drawn, writes: written } = await now(page);
    await page.waitForTimeout(1000);
    expect(await now(page)).toMatchObject({ pictures: drawn, writes: written });
  });

  test("a chat that comes in above is one picture, also when that moves the list", async ({
    page,
  }) => {
    await openChats(page, 0, 1000);
    await scrollTo(page, 41_000);
    await settled(page);
    await page.getByRole("textbox", { name: "Write a message" }).click();
    await page.keyboard.type("Hello");
    const top = (): Promise<number> => page.locator(".v").evaluate(({ scrollTop }) => scrollTop);
    await costs(page, () => page.keyboard.press("Enter"), PICTURE);
    expect(await top()).toBe(41_082);
  });
});

test("the readout says what a picture costs, and costs none itself", async ({ page }) => {
  await page.goto("/chats/index.html?shipped&every=0&costs");
  await expect(page.locator("canvas")).toBeVisible();
  const says = page.locator("#costs");
  await page.locator(".v").evaluate((view) => {
    view.scrollTop = 100;
  });
  await expect(says).toHaveText(
    /^middle \d+\.\d ms, worst \d+\.\d ms\n20 rows, [1-9]\d* pictures? in the last second$/,
  );
  await expect(says).toContainText("20 rows, 0 pictures in the last second");
  await costs(page, () => page.waitForTimeout(1000), NOTHING);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true });

  test("a finger that begins to swipe holds down nothing", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
    // The player waits a moment before a finger counts. Ten times that, and no busy machine gets between.
    await page.addInitScript(() => {
      const wait = window.setTimeout.bind(window);
      window.setTimeout = ((then: () => void, time = 0) =>
        wait(then, time > 0 && time < 100 ? time * 10 : time)) as typeof window.setTimeout;
    });
    await openChats(page);
    const hand = await page.context().newCDPSession(page);
    const touch = (type: string, y?: number): Promise<unknown> =>
      hand.send("Input.dispatchTouchEvent", {
        type: `touch${type}` as "touchStart",
        touchPoints: y === undefined ? [] : [{ x: 150, y }],
      });
    await costs(page, () => touch("Start", 500), NOTHING);
    for (let y = 490; y > 400; y -= 10) {
      await touch("Move", y);
    }
    await touch("End");
    const top = (): Promise<number> => page.locator(".v").evaluate(({ scrollTop }) => scrollTop);
    await expect.poll(top).toBeGreaterThan(30);
    // The list glides on for a while.
    await rests(page);
    // A finger that stays shows what it holds. When it lets go, the chat goes to the top, and then it
    // looks like all others again.
    await costs(page, () => touch("Start", 300), { pictures: 1 });
    await costs(page, () => touch("End"), { pictures: 2 });
  });
});
