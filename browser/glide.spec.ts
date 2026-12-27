// One of many goes to its new place: in each picture, the engine has drawn every row where the browser has its element, and
// both are where they should be at that time. The clock stands still here, so a test sees one picture after the other.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, Picture, State } from "./glide-app";
import { colorsAt } from "./pictures";
import { runApp } from "./run-app";

type Hatch = Window & { app: App };
const NAMES =
  "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo Mona Nils Olga Paul Quinn Rosa Sami Tilda".split(
    " ",
  );
/** So far it is from the top of a row to the next one, and so many of them one sees at least in part. */
const [PITCH, SEEN] = [60, 10];
/** So long it takes, in milliseconds. */
const TAKES = 240;
/** Slow at both ends. */
const ease = (part: number): number => part * part * (3 - 2 * part);

test.use({ viewport: { width: 400, height: 600 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Hatch).app.set(next), change);
/** All pictures since somebody has asked for them. */
const pictures = (page: Page): Promise<readonly Picture[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.pictures.splice(0));
const pressed = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.pressed.splice(0));
async function open(page: Page, state: Partial<State>, isPlain = false): Promise<void> {
  await page.clock.install();
  await runApp(page, "glide-app.ts", [400, 600], isPlain);
  await set(page, state);
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.clock.runFor(500);
  await pictures(page);
}
/** The list with the one at this place at another one. */
function moved(names: readonly string[], from: number, to: number): readonly string[] {
  const others = names.filter((_, k) => k !== from);
  return [...others.slice(0, to), names[from] as string, ...others.slice(to)];
}
const rowOf = (page: Page, name: string): Locator =>
  page.locator("[data-press]").filter({ has: page.getByText(name, { exact: true }) });
const topOf = async (page: Page, name: string): Promise<number> =>
  (await rowOf(page, name).boundingBox())?.y ?? Number.NaN;
/**
 * The engine has drawn each row that one sees right where the browser has it. What comes back are those that it has drawn
 * beyond these, and for which there's no element any more.
 */
function goneIn({ drawn, twin }: Picture): Picture["drawn"] {
  // Two can be at the same place for a moment. Then the one that one sees less of is the one that goes.
  const rest = [...drawn].sort((one, other) => other.much - one.much);
  for (const [name, [x, y, isSeen]] of Object.entries(twin)) {
    const at = rest.findIndex((one) => Math.abs(one.x - x) < 0.6 && Math.abs(one.y - y) < 0.6);
    expect(at >= 0 || !isSeen, `${name} at ${y}`).toBe(true);
    rest.splice(at, at < 0 ? 0 : 1);
  }
  return rest;
}
/** Nobody is gone here, and everybody is where the browser has them. */
const expectAgreed = (picture: Picture): void => expect(goneIn(picture)).toEqual([]);
const yOf = ({ twin }: Picture, name: string): number | undefined => twin[name]?.[1];
const isSeen = ({ twin }: Picture, name: string): boolean => twin[name]?.[2] === true;
/** How much of its way is behind a row, when it began with the first of these pictures. */
const partOf = ({ time }: Picture, [first]: readonly Picture[]): number =>
  ease(Math.min(1, (time - (first?.time ?? 0)) / TAKES));

test("a row rises from place 7 to 3, in the picture and in the HTML, to the pixel", async ({
  page,
}) => {
  await open(page, { rows: NAMES });
  const top = await topOf(page, "Ada");
  // Its corners are round, and there one sees what lies behind it.
  const clip = { x: 34, y: top + 6 * PITCH + 10, width: 320, height: 30 };
  const before = await page.screenshot({ clip });
  const after = moved(NAMES, 6, 2);
  await set(page, { rows: after });
  // Before there is any picture, one still sees them there, and so that's where they are.
  expect(await topOf(page, "Gia")).toBe(top + 6 * PITCH);
  await page.clock.runFor(1000);
  const all = await pictures(page);
  // One for each frame, the last of them for the end. After that, nothing runs.
  expect(all.length).toBe(Math.ceil(TAKES / 16) + 1);
  for (const picture of all) {
    expectAgreed(picture);
    for (const [k, name] of NAMES.entries()) {
      const [from, to] = [k * PITCH, after.indexOf(name) * PITCH];
      expect(yOf(picture, name)).toBe(top + from + Math.round((to - from) * partOf(picture, all)));
    }
  }
  // On its way, it looks as it does at rest, to the last pixel of its letters. It lies over all others.
  await set(page, { rows: NAMES });
  await page.clock.runFor(130);
  const y = await topOf(page, "Gia");
  expect(y).toBeGreaterThan(top + 3 * PITCH);
  expect(y).toBeLessThan(top + 5 * PITCH);
  await expect
    .poll(async () => {
      const now = await page.screenshot({ clip: { ...clip, y: y + 10 } });
      return now.equals(before);
    })
    .toBe(true);
  await page.clock.runFor(1000);
  expect(await page.locator('.r[style*="z-index"],.r>[style*="transform"]').count()).toBe(0);
});

test("it turns around halfway, and no row jumps", async ({ page }) => {
  await open(page, { rows: NAMES });
  const lists = [moved(NAMES, 6, 2), moved(NAMES, 0, 7), NAMES.slice(3), moved(NAMES, 8, 0)];
  for (const rows of lists) {
    await set(page, { rows });
    await page.clock.runFor(100);
  }
  await page.clock.runFor(1000);
  const all = await pictures(page);
  // The longest way is one of eight rows, and in its middle that's three pixels in each millisecond.
  const most = (8 * PITCH * 1.5) / TAKES;
  for (const [k, picture] of all.entries()) {
    // Three of them go for a while, and that's all that has no element.
    expect(goneIn(picture).length).toBeLessThanOrEqual(3);
    const last = all[k - 1] ?? picture;
    for (const name of NAMES) {
      const [y, before] = [yOf(picture, name), yOf(last, name)];
      // One that nobody sees goes to its place at once.
      if (
        y !== undefined &&
        before !== undefined &&
        (isSeen(picture, name) || isSeen(last, name))
      ) {
        expect(Math.abs(y - before)).toBeLessThanOrEqual(most * (picture.time - last.time) + 1);
      }
    }
  }
  expectAgreed(all.at(-1) as Picture);
  expect(await topOf(page, "Iris")).toBe((await topOf(page, "Ada")) - PITCH);
});

test("a press belongs to the row that one sees there", async ({ page }) => {
  await open(page, { rows: NAMES });
  const top = await topOf(page, "Ada");
  await set(page, { rows: moved(NAMES, 6, 2) });
  await page.clock.runFor(130);
  const pressAt = async (y: number): Promise<readonly string[]> => {
    await page.mouse.click(200, y);
    return pressed(page);
  };
  // That's far away from where it was, and from where it's going to be. There, it lies over another one.
  const [gia, dan] = [await topOf(page, "Gia"), await topOf(page, "Dan")];
  expect(await pressAt(gia + 25)).toEqual(["Gia"]);
  expect(dan).toBeLessThan(gia - 2);
  expect(dan + 50).toBeGreaterThan(gia + 2);
  expect(await pressAt(gia + 2)).toEqual(["Gia"]);
  expect(await pressAt(gia - 2)).toEqual(["Dan"]);
  // Those that make room are where one sees them as well, and where they were is nothing right now.
  expect(await pressAt((await topOf(page, "Cleo")) + 25)).toEqual(["Cleo"]);
  expect(await pressAt(top + 2 * PITCH + 25)).toEqual([]);
  await page.clock.runFor(1000);
  // A hand takes a moment to let go, and what it has pressed glides on meanwhile.
  await set(page, { rows: NAMES });
  await page.clock.runFor(100);
  await page.mouse.move(200, (await topOf(page, "Gia")) + 25);
  await page.mouse.down();
  await page.clock.runFor(90);
  expect(await topOf(page, "Gia")).toBeGreaterThan((page.viewportSize()?.height ?? 0) / 2);
  await page.mouse.up();
  expect(await pressed(page)).toEqual(["Gia"]);
  // Whoever pulls their hand away has changed their mind.
  await page.clock.runFor(1000);
  await page.mouse.move(200, (await topOf(page, "Ben")) + 25);
  await page.mouse.down();
  await page.mouse.move(200, (await topOf(page, "Dan")) + 25);
  await page.mouse.up();
  expect(await pressed(page)).toEqual([]);
});

test("a row on its way lies over others, but not over what comes after the list", async ({
  page,
}) => {
  await open(page, { page: "Bag", rows: NAMES.slice(0, 4) });
  const gift = page.getByRole("switch");
  const top = (await gift.boundingBox())?.y ?? 0;
  await set(page, { rows: NAMES.slice(1, 4) });
  await page.clock.runFor(50);
  // It has made room at once, and stands where the last row still is.
  const { y = 0 } = (await gift.boundingBox()) ?? {};
  const last = await page.locator(".r>*").last().boundingBox();
  expect(y).toBe(top - PITCH);
  expect(last?.y).toBeGreaterThan(y - 20);
  await page.mouse.click(40, y + 10);
  expect(await pressed(page)).toEqual(["Gift"]);
});

test("the mouse, the focus and marked words go with the rows", async ({ page }) => {
  await open(page, { rows: NAMES });
  await page.evaluate(() => (window as unknown as Hatch).app.wear("red"));
  await page.clock.runFor(1000);
  const top = await topOf(page, "Ada");
  await rowOf(page, "Gia").focus();
  // It rests in the middle of the fourth row, where there are no words.
  const at = [220, top + 3 * PITCH + 25] as const;
  await page.mouse.move(...at);
  await page.clock.runFor(1000);
  await set(page, { rows: moved(NAMES, 6, 0) });
  const seen = new Set<string>();
  for (let time = 0; time <= TAKES + 32; time += 16) {
    await page.clock.runFor(16);
    const [below, focused] = await page.evaluate(
      ([x, y]) => [
        document.elementFromPoint(x, y)?.closest(".r")?.querySelector("span")?.textContent ?? "",
        document.activeElement?.getBoundingClientRect().top,
      ],
      at,
    );
    // The engine draws the row below the mouse in red, and it's the one that the browser finds there. In between are gaps.
    const isRed = async (): Promise<boolean> =>
      (await colorsAt(page, await page.screenshot(), [at]))[0] === "#ff0000";
    await expect.poll(isRed, `${below} at ${time}`).toBe(below !== "");
    seen.add(below);
    expect(focused).toBe(await topOf(page, "Gia"));
  }
  // Dan was there, then Gia went by, and Cleo stays.
  expect([...seen].filter((one) => one !== "")).toEqual(["Dan", "Gia", "Cleo"]);
  // Whoever marks words in a row has pressed there, so it has the focus as well.
  await rowOf(page, "Dan").focus();
  await page.getByText("Dan", { exact: true }).evaluate((words) => {
    getSelection()?.selectAllChildren(words);
  });
  const from = await topOf(page, "Dan");
  await set(page, { rows: NAMES });
  for (let time = 0; time <= TAKES; time += 80) {
    await page.clock.runFor(80);
    const [words, y] = await page.evaluate(() => {
      const range = getSelection()?.getRangeAt(0);
      return [String(range), range?.getBoundingClientRect().top] as const;
    });
    expect(words).toBe("Dan");
    const now = await topOf(page, "Dan");
    expect(now).toBeLessThan(from);
    expect(y).toBeGreaterThan(now);
    expect(y).toBeLessThan(now + 50);
  }
});

test("one that comes fades in, and one that goes fades out, and nobody finds it any more", async ({
  page,
}) => {
  await open(page, { rows: NAMES });
  const top = await topOf(page, "Ada");
  const others = NAMES.filter((name) => name !== "Dan");
  await set(page, { rows: [...others.slice(0, 6), "Zoe", ...others.slice(6)] });
  // For whoever listens or uses the keyboard, it's gone at once.
  await expect(page.getByText("Dan")).toHaveCount(0);
  await expect(page.getByText("Zoe")).toHaveCount(1);
  await page.clock.runFor(1000);
  const all = await pictures(page);
  expect(all.length).toBe(Math.ceil(TAKES / 16) + 1);
  for (const picture of all) {
    const part = partOf(picture, all);
    const muchAt = (rows: Picture["drawn"], place: number): number =>
      Math.min(...rows.filter(({ y }) => y === top + place * PITCH).map(({ much }) => much));
    const gone = goneIn(picture);
    expect(gone.length).toBe(part < 1 ? 1 : 0);
    if (gone.length > 0) {
      // It stays at its own place, below all others.
      expect(muchAt(gone, 3)).toBeCloseTo(1 - part, 2);
      expect(picture.drawn[0]).toEqual(gone[0]);
    }
    expect(yOf(picture, "Zoe")).toBe(top + 6 * PITCH);
    expect(muchAt(picture.drawn, 6)).toBeCloseTo(part, 2);
    // One sees all of the others all the time.
    expect(picture.drawn.filter(({ much }) => much < 1).length).toBeLessThanOrEqual(2);
  }
});

test("nothing glides that somebody moves themselves", async ({ page }) => {
  await open(page, { rows: NAMES });
  const isStill = async (what: () => Promise<unknown>, most: number): Promise<void> => {
    await pictures(page);
    await what();
    // A browser says a bit later that something is scrolled or has another size, and it has a clock of its own for that.
    const isThere = async (): Promise<boolean> => {
      await page.clock.runFor(16);
      return page.evaluate(() => (window as unknown as Hatch).app.pictures.length > 0);
    };
    await expect.poll(isThere).toBe(true);
    await page.waitForTimeout(50);
    await page.clock.runFor(1000);
    const all = await pictures(page);
    expect(all.length).toBeLessThanOrEqual(most);
    for (const picture of all) {
      expectAgreed(picture);
      expect(picture.drawn).toEqual(all.at(-1)?.drawn);
    }
  };
  const view = page.locator(".v");
  const sizeOf = (style: string): Promise<void> =>
    page.locator("#app").evaluate((app, next) => {
      app.style.cssText = next;
    }, style);
  const scroll = (to: number): Promise<void> => view.evaluate((one, by) => one.scrollTo(0, by), to);
  await isStill(() => scroll(230), 1);
  await sizeOf("width:100vw;height:100vh");
  await isStill(() => page.setViewportSize({ width: 340, height: 500 }), 2);
  // It's also another size when a page around this one says so, and together with other rows.
  await isStill(() => sizeOf("width:300px;height:420px"), 2);
  await isStill(async () => {
    await page.evaluate(
      (rows) => {
        (document.getElementById("app") as HTMLElement).style.cssText = "width:320px;height:440px";
        (window as unknown as Hatch).app.set({ rows });
      },
      moved(NAMES, 7, 5),
    );
  }, 2);
  await set(page, { rows: NAMES });
  await page.clock.runFor(1000);
  // Others come above, and nobody gets pushed. So nobody has to go anywhere.
  await isStill(() => set(page, { rows: ["Xaver", "Yann", "Zoe", ...NAMES] }), 1);
  expect(await view.evaluate(({ scrollTop }) => scrollTop)).toBe(230 + 3 * PITCH);
  await isStill(() => set(page, { rows: NAMES }), 1);
  // Something above the list comes, and pushes it down as a whole. No row is anywhere else in it.
  await scroll(0);
  await isStill(() => set(page, { notice: "Closed today" }), 1);
});

test("nothing glides at the beginning, nor when somebody comes back", async ({ page }) => {
  await open(page, { rows: [], isLoading: true });
  const isAtOnce = async (what: () => Promise<unknown>): Promise<void> => {
    await what();
    await page.clock.runFor(1000);
    const all = await pictures(page);
    expect(all.length).toBeGreaterThan(0);
    for (const { drawn, twin } of all) {
      expect(drawn).toEqual(all.at(-1)?.drawn);
      expect(twin).toEqual(all.at(-1)?.twin);
      expect(drawn.every(({ much }) => much === 1)).toBe(true);
    }
  };
  // The first rows take the place of gray ones, be it another list or the same one.
  await isAtOnce(() => set(page, { rows: NAMES, isLoading: false }));
  await isAtOnce(() => set(page, { rows: ["Gray 1", "Gray 2", "Gray 3"] }));
  await isAtOnce(() => set(page, { rows: NAMES }));
  await page.locator(".v").evaluate((view) => view.scrollTo(0, 333));
  await page.clock.runFor(100);
  const place = await page.evaluate(() => (window as unknown as Hatch).app.place());
  await pictures(page);
  // The rows come a bit later, and others have come meanwhile.
  const back = (rows: readonly string[]): Promise<void> =>
    page.evaluate(
      ([at, all]) => (window as unknown as Hatch).app.set({ page: "List", rows: all }, { at }),
      [place, rows] as const,
    );
  await set(page, { page: "Tabs" });
  await page.clock.runFor(100);
  await pictures(page);
  await back(NAMES.slice(0, 2));
  await page.clock.runFor(300);
  await pictures(page);
  await isAtOnce(() => set(page, { rows: ["Zoe", ...NAMES] }));
  expect(await page.locator(".v").evaluate(({ scrollTop }) => scrollTop)).toBe(333 + PITCH);
  // From the next change on, they glide again, once that is over.
  await page.clock.runFor(3000);
  await page.locator(".v").evaluate((view) => view.scrollTo(0, 0));
  await page.clock.runFor(100);
  await pictures(page);
  await set(page, { rows: NAMES });
  await page.clock.runFor(1000);
  expect((await pictures(page)).length).toBeGreaterThan(10);
});

test("of 10,000 rows, only those move that one sees", async ({ page }) => {
  const rows = Array.from({ length: 10_000 }, (_, k) => `Row ${k}`);
  await open(page, { rows });
  await page.clock.runFor(3000);
  await pictures(page);
  await page.evaluate(() => {
    const touched = new Set<string>();
    Object.assign(window, { touched });
    new MutationObserver((all) => {
      for (const { target } of all) {
        if ((target as HTMLElement).style.transform !== "") {
          touched.add((target as HTMLElement).querySelector("span")?.textContent ?? "");
        }
      }
    }).observe(document.querySelector(".v") as Element, {
      ...{ subtree: true, attributes: true, attributeFilter: ["style"] },
    });
  });
  const touched = (): Promise<readonly string[]> =>
    page.evaluate(() => [...(window as unknown as { touched: Set<string> }).touched].sort());
  const top = await topOf(page, "Row 0");
  await set(page, { rows: moved(rows, 9000, 2) });
  // It's there already, and stands right below what one sees.
  const { bottom } = await page.locator(".v").evaluate((view) => view.getBoundingClientRect());
  expect(await topOf(page, "Row 9000")).toBe(bottom);
  await page.clock.runFor(1000);
  const seen = [...rows.slice(2, SEEN), "Row 9000"];
  expect(await touched()).toEqual(seen);
  for (const picture of await pictures(page)) {
    expectAgreed(picture);
  }
  expect(await topOf(page, "Row 9000")).toBe(top + 2 * PITCH);
  // It goes back, and a press still finds it for as long as one sees it. There are never more than 200 of them.
  await set(page, { rows });
  await page.clock.runFor(100);
  await page.mouse.click(200, (await topOf(page, "Row 9000")) + 25);
  expect(await pressed(page)).toEqual(["Row 9000"]);
  expect(await page.locator(".r").count()).toBeLessThanOrEqual(200);
  await page.clock.runFor(1000);
  expect(await touched()).toEqual(seen);
  expect(await topOf(page, "Row 2")).toBe(top + 2 * PITCH);
});

test("a look says how long it takes, and with 0 it's at once", async ({ page }) => {
  await open(page, { rows: NAMES });
  for (const [skin, takes] of [
    ["quick", 100],
    ["atOnce", 0],
    ["blue", 500],
    ["bones", 240],
  ] as const) {
    await page.evaluate((next) => (window as unknown as Hatch).app.wear(next), skin);
    await page.clock.runFor(1000);
    await pictures(page);
    for (const rows of [moved(NAMES, 6, 2), NAMES]) {
      await set(page, { rows });
      await page.clock.runFor(2000);
      const all = await pictures(page);
      expect(all.length, skin).toBe(takes === 0 ? 1 : Math.ceil(takes / 16) + 1);
    }
  }
});

test("another look can come while rows are on their way, and the other way round", async ({
  page,
}) => {
  await open(page, { rows: NAMES });
  const wear = (skin: "red" | "blue"): Promise<void> =>
    page.evaluate((next) => (window as unknown as Hatch).app.wear(next), skin);
  await wear("red");
  await page.clock.runFor(1000);
  await pictures(page);
  await set(page, { rows: moved(NAMES, 6, 2) });
  await page.clock.runFor(100);
  await wear("blue");
  await page.clock.runFor(100);
  await set(page, { rows: NAMES.slice(1) });
  await page.clock.runFor(1500);
  const all = await pictures(page);
  // No row is far away from where one stood in the picture before, and that's less than half of the way to the next one.
  for (const [k, { drawn }] of all.entries()) {
    const last = all[k - 1]?.drawn ?? drawn;
    for (const { y } of drawn.filter((one) => one.y < 576)) {
      expect(Math.min(...last.map((one) => Math.abs(one.y - y)))).toBeLessThan(PITCH / 2);
    }
  }
  expectAgreed(all.at(-1) as Picture);
});

test("an open menu goes along with the button that it stands at", async ({ page }) => {
  await open(page, { rows: NAMES });
  await rowOf(page, "Gia").getByRole("button", { name: "More" }).click();
  await page.clock.runFor(100);
  const menu = page.locator("[id^=qd-]:visible");
  const button = rowOf(page, "Gia").getByRole("button", { name: "More" });
  const boxes = async (): Promise<readonly { x: number; y: number }[]> => [
    (await menu.boundingBox()) ?? { x: 0, y: 0 },
    (await button.boundingBox()) ?? { x: 0, y: 0 },
  ];
  /** Its corners are round, and there one sees the rows behind it. */
  const pictureOf = async (): Promise<Buffer> => {
    const { x, y, width, height } = (await menu.boundingBox()) ?? {
      ...{ x: 0, y: 0, width: 20, height: 20 },
    };
    const clip = { x: x + 8, y: y + 8, width: width - 16, height: height - 16 };
    return page.screenshot({ clip });
  };
  await page.mouse.move(5, 5);
  const [[own, at] = [], before] = [await boxes(), await pictureOf()];
  await set(page, { rows: moved(NAMES, 6, 1) });
  for (let time = 0; time < TAKES; time += 48) {
    await page.clock.runFor(48);
    const [ownNow, atNow] = await boxes();
    expect((ownNow?.y ?? 0) - (atNow?.y ?? 0)).toBeCloseTo((own?.y ?? 0) - (at?.y ?? 0), 1);
    // The engine draws it there as well.
    expect((await pictureOf()).equals(before)).toBe(true);
  }
});

test("a row takes along the rows in it, and each of those goes only as far as it goes there", async ({
  page,
}) => {
  const rows = ["A:Ada", "A:Ben", "A:Cleo", "B:Dan", "B:Ella", "B:Finn"];
  await open(page, { page: "Groups", rows });
  const lists = [
    ["B:Dan", "B:Ella", "B:Finn", "A:Ada", "A:Ben", "A:Cleo"],
    ["B:Dan", "B:Finn", "A:Ada", "A:Zoe", "A:Ben", "A:Cleo"],
    rows,
  ];
  for (const next of lists) {
    await set(page, { rows: next });
    await page.clock.runFor(130);
  }
  await page.clock.runFor(1000);
  const all = await pictures(page);
  expect(all.length).toBeGreaterThan(20);
  for (const picture of all) {
    // Ella goes, and later Zoe.
    expect(goneIn(picture).length).toBeLessThanOrEqual(2);
  }
  expectAgreed(all.at(-1) as Picture);
});

test("a list that goes sideways moves its rows sideways", async ({ page }) => {
  await open(page, { page: "Tabs", rows: NAMES });
  await set(page, { rows: moved(NAMES, 3, 0) });
  await page.clock.runFor(1000);
  const all = await pictures(page);
  expect(all.length).toBe(Math.ceil(TAKES / 16) + 1);
  const lefts = all.map(({ twin }) => twin.Dan?.[0] ?? 0);
  expect(lefts).toEqual([...lefts].sort((one, other) => other - one));
  expect(new Set(lefts).size).toBeGreaterThan(10);
  for (const picture of all) {
    expectAgreed(picture);
  }
});

test("whoever wants less motion gets everything at once, and so does paper", async ({ page }) => {
  await open(page, { rows: NAMES });
  await set(page, { rows: moved(NAMES, 6, 2) });
  await page.clock.runFor(100);
  const onTheirWay = page.locator('.r>[style*="translate"]');
  expect(await onTheirWay.count()).toBeGreaterThan(0);
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  expect(await onTheirWay.count()).toBe(0);
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await page.clock.runFor(1000);
  // Whoever has asked for it before hears of it a bit later, and so does this app.
  const calm = await page.evaluateHandle(() => matchMedia("(prefers-reduced-motion: reduce)"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => calm.evaluate(({ matches }) => matches)).toBe(true);
  await pictures(page);
  await set(page, { rows: NAMES.slice(2) });
  await page.clock.runFor(1000);
  expect(await pictures(page)).toHaveLength(1);
});

test("where the browser draws, nothing is ever on its way", async ({ page }) => {
  await open(page, { rows: NAMES }, true);
  const top = await topOf(page, "Ada");
  await set(page, { rows: moved(NAMES, 6, 2) });
  expect(await topOf(page, "Gia")).toBe(top + 2 * PITCH);
  // The same when it takes over in the middle of it.
  await page.evaluate(() => (window as unknown as Hatch).app.plain(false));
  await page.clock.runFor(1000);
  await expect(page.locator("canvas")).toBeVisible();
  await set(page, { rows: NAMES });
  await page.clock.runFor(100);
  expect(await topOf(page, "Gia")).not.toBe(top + 6 * PITCH);
  await page.evaluate(() => (window as unknown as Hatch).app.plain(true));
  expect(await topOf(page, "Gia")).toBe(top + 6 * PITCH);
});
