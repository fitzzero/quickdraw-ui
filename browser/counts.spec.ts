// What each small thing costs, in counts, because those are the same on every machine. While nothing
// changes, nothing of ours runs at all.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Setter, State } from "../demo/team/main";
import { middleOf, openDrawn } from "./board";
import { costs, countIn, type Counted, layoutsOf, NOTHING, now, PICTURE, rests } from "./counts";
import * as boat from "./files";
import * as trip from "./picked";
import { runApp } from "./run-app";
import { focus, nothingFor, PATIENT, quiet, stretch } from "./waits";

type Hatch = Window & { set: Setter<State> };

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => countIn(page));
const openChats = async (page: Page, every = 0, count = 20): Promise<void> => {
  await page.goto(`/chats/index.html?shipped&every=${every}&count=${count}`);
  await expect(page.locator("canvas")).toBeVisible();
};

test("nothing runs while nothing changes", async ({ page }) => {
  await openChats(page);
  await costs(page, () => nothingFor(page, 1000), NOTHING);
  // Nor while somebody only looks for something with the mouse.
  await costs(page, () => page.mouse.move(200, 600, { steps: 10 }), NOTHING);
});

test("one change is one picture", async ({ page }) => {
  // With more motion, the others make room for a new chat a bit longer: see below.
  await page.emulateMedia({ reducedMotion: "reduce" });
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

test("in a field that grows, only a letter that begins a new line costs a picture", async ({
  page,
}) => {
  await openChats(page);
  const field = page.getByRole("textbox", { name: "Write a message" });
  await field.click();
  await page.keyboard.type("Hello Ada");
  await page.mouse.move(200, 400);
  await rests(page);
  await costs(page, () => page.keyboard.press("a"), NOTHING);
  await costs(page, () => page.keyboard.press("Backspace"), NOTHING);
  // The field and the list above it have another height, and that's one picture, right with the letter.
  await costs(page, () => page.keyboard.press("Shift+Enter"), { ...PICTURE, writes: 0 });
  await costs(page, () => page.keyboard.press("a"), NOTHING);
  await costs(page, () => page.keyboard.press("Backspace"), NOTHING);
  await costs(page, () => page.keyboard.press("Backspace"), { ...PICTURE, writes: 0 });
  await page.keyboard.press("Shift+Enter");
  // Once it's sent, the words go, and so does the room that they had. The others would glide away for the new chat: see below.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await rests(page);
  await costs(page, () => page.keyboard.press("Enter"), PICTURE);
  await expect(field).toHaveValue("");
});

test("choosing in a list, a color or a day is one picture", async ({ page, browserName }) => {
  await runApp(page, "choice-app.ts", [390, 844], false);
  await rests(page);
  const size = page.getByRole("combobox", { name: "Shirt size" });
  await costs(page, () => size.selectOption("Medium"), PICTURE);
  await costs(page, () => size.selectOption("Large"), PICTURE);
  await runApp(page, "picked-app.ts", [390, 844], false);
  await costs(page, () => trip.ink(page).fill("#2155c4"), PICTURE);
  // The browser shows the parts of a day by itself, so whoever types them pays nothing until they go on.
  await costs(page, () => focus(trip.born(page)), PICTURE);
  await costs(page, () => trip.typeDay(page, browserName, "05", "17", "1990"), NOTHING);
  await costs(page, () => focus(trip.name(page)), PICTURE);
});

test("files on their way over a page cost nothing, but for the color of a field below them", async ({
  page,
}) => {
  await runApp(page, "files-app.ts", [390, 844], false);
  await rests(page);
  const held = await boat.Dragged.take(page, boat.BOAT);
  const [over, beside] = [boat.photo(page), boat.note(page)];
  // In the bones, a field looks the same below a hand. And a browser says some twenty times in a second where that is.
  const along = async (): Promise<void> => {
    for (const right of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      await held.over(beside, [right, 0.5]);
      await held.over(over, [right, 0.5]);
    }
  };
  await costs(page, along, NOTHING);
  // Nor does it cost anything that code gets them, as long as it changes nothing.
  await costs(page, () => held.dropOn(over), NOTHING);
  await costs(page, () => over.setInputFiles(boat.BOAT), NOTHING);
  // In another look, a color comes and goes, as with a mouse. Then nothing moves, wherever in the field the hand is.
  await boat.wear(page, "office");
  await held.over(over);
  await rests(page);
  await costs(page, () => held.over(over, [0.2, 0.3]), NOTHING);
  await held.over(beside);
  await rests(page);
  await costs(page, () => held.over(beside, [0.2, 0.3]), NOTHING);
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

test("rows on their way are 240 ms of pictures and then none, and with less motion it's one", async ({
  page,
}) => {
  await page.goto("/scores/index.html?shipped&every=0");
  await expect(page.locator("canvas")).toBeVisible();
  // With the keyboard, because a button that the mouse holds down is a picture as well.
  await focus(page.locator("[data-press]").nth(6));
  await rests(page);
  const before = await now(page);
  await page.keyboard.press("Enter");
  await rests(page);
  const { pictures, frames } = await now(page);
  // One for each frame of the screen, and one more for the end. A slow machine has fewer of them.
  expect(pictures - before.pictures).toBeGreaterThan(2);
  expect(pictures - before.pictures).toBeLessThanOrEqual(Math.ceil((240 * 60) / 1000) + 2);
  expect(frames - before.frames).toBe(pictures - before.pictures);
  await costs(page, () => nothingFor(page, 1000), NOTHING);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await rests(page);
  await costs(page, () => page.keyboard.press("Enter"), PICTURE);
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

test("an open menu costs nothing at rest, and goes along in the picture of its list", async ({
  page,
}) => {
  await page.goto("/menus/index.html?shipped&count=40");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "More" }).nth(3).hover();
  await page.mouse.down();
  // The button comes up again, and its menu opens. One picture shows both.
  await costs(page, () => page.mouse.up(), PICTURE);
  await costs(page, () => nothingFor(page, 1000), NOTHING);
  const scroll = (top: number): Promise<void> =>
    page.locator(".v").evaluate((view, to) => view.scrollTo(0, to), top);
  // The only thing that changes in the HTML is where the menu stands.
  await costs(page, () => scroll(20), { ...PICTURE, writes: 1 });
  await costs(page, () => scroll(33), { ...PICTURE, writes: 1 });
  // Its button goes out of sight, and so does the menu. From there on, there is nothing to write.
  await costs(page, () => scroll(600), { ...PICTURE, writes: 1 });
  await costs(page, () => scroll(700), { ...PICTURE, writes: 0 });
  await costs(page, () => page.keyboard.press("Escape"), PICTURE);
  await costs(page, () => scroll(20), { ...PICTURE, writes: 0 });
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
  await costs(page, () => nothingFor(page, 1000), NOTHING);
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
  await quiet(page);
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
  await costs(page, () => nothingFor(page, 500), NOTHING);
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
      await costs(page, () => nothingFor(page, 300), NOTHING);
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
  const low = y + 335;
  await page.mouse.move(x, low);
  await rests(page);
  await page.mouse.down();
  await page.mouse.move(x - 40, low - 10, { steps: 3 });
  await rests(page);
  await costs(page, () => nothingFor(page, 500), NOTHING);
  // One that takes nothing yet, one that takes a page, and one that takes two.
  await costs(page, () => page.mouse.move(x - 60, low - 15), PICTURE);
  await costs(page, () => page.mouse.move(x - 60, y), PICTURE);
  await costs(page, () => page.mouse.move(x - 260, y), PICTURE);
  await page.mouse.up();
  await expect(page.getByText("2 pages")).toBeVisible();
  await rests(page);
  await costs(page, () => nothingFor(page, 500), NOTHING);
  // Whoever carries both of them needs one for each move as well.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 10, { steps: 3 });
  await rests(page);
  await costs(page, () => page.mouse.move(x + 60, y + 20), PICTURE);
  await page.mouse.up();
  await rests(page);
  await costs(page, () => nothingFor(page, 500), NOTHING);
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
  await costs(page, () => nothingFor(page, 1000), NOTHING);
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
    await costs(page, () => nothingFor(page, 1000), NOTHING);
    const [x, y] = await middleOf(page, "Page 1.List");
    // What is below the mouse gets a ring, and after that it can go anywhere in there.
    await page.mouse.move(x, y);
    await quiet(page);
    await costs(page, () => page.mouse.move(x + 20, y + 30, { steps: 10 }), NOTHING);
    await move();
  }
  await page.keyboard.press("1");
  await quiet(page);
  await costs(page, () => nothingFor(page, 500), NOTHING);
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
  await costs(page, () => nothingFor(page, 1000), NOTHING);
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
    await costs(page, () => nothingFor(page, 1000), NOTHING);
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
    const [x, y] = empty;
    const clip = { x: Math.round(x) - 12, y: Math.round(y) - 6, width: 24, height: 12 };
    const usual = await page.screenshot({ clip });
    const isLit = async (): Promise<boolean> => !(await page.screenshot({ clip })).equals(usual);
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
    await expect.poll(isLit).toBe(true);
    await expect.poll(isLit, PATIENT).toBe(false);
    await rests(page);
    const { pictures: after } = await now(page);
    expect(after - before).toBeGreaterThan(1);
    expect(after - before).toBeLessThan(10);
    await costs(page, () => nothingFor(page, 1000), NOTHING);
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
    await costs(page, () => nothingFor(page, 1000), NOTHING);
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
    await nothingFor(page, 1000);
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
  await costs(page, () => nothingFor(page, 1000), NOTHING);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true });

  test("a finger that begins to swipe holds down nothing", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
    // The player waits a moment before a finger counts.
    await stretch(page, 1, 99);
    // The chat is at the top at once then, and nothing but the finger is counted.
    await page.emulateMedia({ reducedMotion: "reduce" });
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
