// What code draws by itself has words around it that stand in the drawing. With larger letters, they need more room, and in a
// contrast theme and for a screen reader, they are words like all others.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, type Locator, type Page, test } from "playwright/test";
import { setLetters, USUAL } from "./letter-size";
import { quiet } from "./waits";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
interface Box {
  readonly says: string;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
const CHARTS = "/charts/index.html";
const HARBOUR = "/harbour/index.html?still";

async function open(
  page: Page,
  path: string,
  [width, height]: readonly [number, number],
): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(path);
  await expect(page.locator("#app canvas")).toBeVisible();
}
async function openLarge(...how: Parameters<typeof open>): Promise<void> {
  const [page] = how;
  await open(...how);
  await setLetters(page, USUAL * 2);
  await quiet(page);
}
const chart = (page: Page): Locator => page.getByRole("group", { name: "Messages of a day" });
/** The words that code has put somewhere, each with its place. */
const wordsIn = (lists: Locator): Promise<readonly Box[]> =>
  lists.locator(".r>*").evaluateAll((all) =>
    all.flatMap((one): readonly Box[] => {
      const { left, top, right, bottom } = one.getBoundingClientRect();
      const isThere = one.checkVisibility({ visibilityProperty: true });
      return isThere ? [{ says: one.textContent ?? "", left, top, right, bottom }] : [];
    }),
  );
/** Which of them lie on each other. */
const clashes = (all: readonly Box[]): readonly string[] =>
  all.flatMap((one, k) =>
    all
      .slice(k + 1)
      .filter(
        (two) =>
          one.left < two.right - 1 &&
          two.left < one.right - 1 &&
          one.top < two.bottom - 1 &&
          two.top < one.bottom - 1,
      )
      .map((two) => `${one.says} lies on ${two.says}`),
  );

for (const [where, size] of [
  ["a phone", [390, 844]],
  ["a desk", [1200, 760]],
] as const) {
  test(`with letters twice as large, a chart on ${where} keeps its room, and its words lie on nothing`, async ({
    page,
  }) => {
    await openLarge(page, CHARTS, size);
    const own = await chart(page).boundingBox();
    expect(own?.height).toBeGreaterThan(150);
    const words = await wordsIn(page.getByRole("list", { name: /^(Lane|Mark)/ }));
    // Four names, and something of the scale and of the times.
    expect(words.length).toBeGreaterThan(5);
    expect(clashes(words)).toEqual([]);
    const [{ x = 0, y = 0, width = 0, height = 0 }] = [own ?? {}];
    const outside = words.filter(
      ({ left, top, right, bottom }) =>
        left < x - 1 || right > x + width + 1 || top < y - 1 || bottom > y + height + 1,
    );
    expect(outside).toEqual([]);
  });
}

test("with letters twice as large, nothing lies over a scene but its names, and all parts beside it can be reached", async ({
  page,
}) => {
  await openLarge(page, HARBOUR, [1440, 900]);
  const plots = await wordsIn(page.getByRole("list", { name: "Plot" }));
  expect(plots.length).toBeGreaterThan(1);
  const caption = await page.getByText("Floor is weight").boundingBox();
  expect(Math.max(...plots.map(({ bottom }) => bottom))).toBeLessThanOrEqual((caption?.y ?? 0) + 1);
  // The tiles are higher than their column by now, and that never lies on what comes below it.
  const last = page.getByRole("button", { name: "Wind, 12 m/s" });
  const foot = await page.getByText("Pilot boat").boundingBox();
  await last.scrollIntoViewIfNeeded();
  await quiet(page);
  const tile = await last.boundingBox();
  expect((tile?.y ?? 0) + (tile?.height ?? 0)).toBeLessThanOrEqual((foot?.y ?? 0) + 1);
});

test("a screen reader only counts the names of a scene that one sees", async ({ page }) => {
  await open(page, HARBOUR, [1440, 900]);
  const names = page.getByRole("list", { name: "Thing" });
  const seen = await names.getByRole("button").count();
  expect(seen).toBeGreaterThan(2);
  await expect(names.getByRole("listitem")).toHaveCount(seen);
  await expect(names.locator(".r")).not.toHaveCount(seen);
});

test("in a contrast theme, one sees a chart, and an edge around what one can press in it", async ({
  page,
}) => {
  await open(page, CHARTS, [1200, 760]);
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await expect(page.locator("#app canvas")).toBeHidden();
  await expect(chart(page).locator("svg").first()).toBeVisible();
  const edgeOf = (one: Locator): Promise<string> =>
    one.evaluate((element) => getComputedStyle(element).outlineStyle);
  const words = page.getByRole("list", { name: "Mark" }).locator(".r>*");
  expect(await edgeOf(page.getByRole("button", { name: "Files" }))).toBe("solid");
  expect(await edgeOf(words.first())).toBe("none");
});

for (const [name, path] of [
  ["a chart", CHARTS],
  ["a list with a meter in each row", "/meters/index.html"],
] as const) {
  test(`nothing is wrong with ${name} for whoever can't see it`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the same HTML in each of them");
    await open(page, path, [1200, 760]);
    await page.addScriptTag({ content: AXE });
    const wrong = await page.evaluate(async () => {
      const { axe } = window as unknown as {
        readonly axe: {
          readonly run: (
            root: string,
            how: object,
          ) => Promise<{ readonly violations: readonly { readonly help: string }[] }>;
        };
      };
      const { violations } = await axe.run("#app", { rules: { region: { enabled: false } } });
      return violations.map(({ help }) => help);
    });
    expect(wrong).toEqual([]);
  });
}
