// One of many goes to its new place: in each picture, the engine has drawn every row where the browser has its element, and
// both are where they should be at that time.
import { expect, test } from "playwright/test";
import type { Picture } from "./glide-app";
import {
  expectAgreed,
  goneIn,
  type Hatch,
  moved,
  NAMES,
  open,
  pictures,
  PITCH,
  pressed,
  set,
  TAKES,
  topOf,
  WINDOW,
} from "./glide";

test.use({ viewport: WINDOW });

/** So many of them one sees at least in part. */
const SEEN = 10;
/** Slow at both ends. */
const ease = (part: number): number => part * part * (3 - 2 * part);
/** How much of its way is behind a row, when it began with the first of these pictures. */
const partOf = ({ time }: Picture, [first]: readonly Picture[]): number =>
  ease(Math.min(1, (time - (first?.time ?? 0)) / TAKES));
const yOf = ({ twin }: Picture, name: string): number | undefined => twin[name]?.[1];
const isInSight = ({ twin }: Picture, name: string): boolean => twin[name]?.[2] === true;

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
  expect(await page.locator('.r[style*="z-index"],.r>[style*="translate"]').count()).toBe(0);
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
        (isInSight(picture, name) || isInSight(last, name))
      ) {
        expect(Math.abs(y - before)).toBeLessThanOrEqual(most * (picture.time - last.time) + 1);
      }
    }
  }
  expectAgreed(all.at(-1) as Picture);
  expect(await topOf(page, "Iris")).toBe((await topOf(page, "Ada")) - PITCH);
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
        if ((target as HTMLElement).style.translate !== "") {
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
  // Whoever has asked for it before hears of it a bit later. So does this app, and draws once more then.
  const calm = await page.evaluateHandle(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const heard = new Promise<boolean>((done) => {
      query.addEventListener("change", ({ matches }) => done(matches), { once: true });
    });
    return { heard };
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await calm.evaluate(({ heard }) => heard)).toBe(true);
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
