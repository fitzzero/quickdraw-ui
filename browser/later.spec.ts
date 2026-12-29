// All that draws a page comes with a script of its own, behind the HTML. That one can be late, and it can stay away. Whoever uses the
// page until then misses nothing but what glides, and when it comes, nobody sees that.
import { basename } from "node:path";
import { build } from "esbuild";
import { expect, type Locator, type Page, test } from "playwright/test";
import { openTrees, place } from "./aloud";
import { costs, countIn, NOTHING, rests } from "./counts";
import type { App, State } from "./later-app";
import { expectSame, photoOf } from "./pictures";
import { focus, nothingFor, quiet, stops } from "./waits";

type Shown = Window & { app: App };
type How = Parameters<App["play"]>[0];

/** The scripts of the app by their names, as a bundler makes them that splits. */
let scripts: ReadonlyMap<string, string> = new Map();
test.beforeAll(async () => {
  const { outputFiles } = await build({
    ...{ bundle: true, splitting: true, format: "esm", target: "es2022", write: false },
    ...{ entryPoints: ["browser/later-app.ts"], outdir: "later" },
  });
  scripts = new Map(outputFiles.map(({ path, text }) => [basename(path), text]));
});
test.use({ viewport: { width: 390, height: 600 } });

/** The line on which the script comes that draws. */
interface Line {
  /** So often a page has asked for it. */
  readonly asked: () => number;
  /** From here on it comes, also for whoever waits already. */
  readonly letCome: () => void;
  /** It was gone, and now it's there again. A browser says so. */
  readonly comeBack: () => Promise<void>;
}
interface Bad {
  /** So many times, nothing comes when a page asks for that script. */
  readonly gone?: number;
  /** The app keeps to itself that it hasn't come. Vite lets it do so, and then `import()` gives nothing, and no error. */
  readonly isKept?: boolean;
}
const HTML = `<!doctype html><html lang="en"><title>Dinner</title><style>body{margin:0}</style>
<div id="app" style="width:390px;height:600px"></div><script type="module" src="later-app.js"></script>`;
/** Opens the app, and it doesn't play yet. The script that draws is late. */
async function open(page: Page, { gone = 0, isKept = false }: Bad = {}): Promise<Line> {
  let [asked, left] = [0, gone];
  let letCome = (): void => undefined;
  const isHere = new Promise<void>((then) => {
    letCome = then;
  });
  await openTrees(page);
  await page.route("**/later/*", async (route) => {
    const name = basename(new URL(route.request().url()).pathname);
    if (name.startsWith("engine-")) {
      asked += 1;
      if (left > 0) {
        left -= 1;
        await route.abort("connectionfailed");
        return;
      }
      await isHere;
    }
    const script = scripts.get(name)?.replace(/import\("\.\/engine-[^)]+\)/, (all) => {
      return isKept ? `${all}.catch(() => undefined)` : all;
    });
    const [body, contentType] =
      name === "index.html" ? [HTML, "text/html"] : [script, "text/javascript"];
    // A test can be over before the last one has come.
    await route.fulfill({ body: body ?? "", contentType }).catch(() => undefined);
  });
  await page.goto("/later/index.html");
  await page.waitForFunction(() => "app" in window);
  const comeBack = async (): Promise<void> => {
    left = 0;
    letCome();
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
  };
  return { asked: () => asked, letCome, comeBack };
}
const play = (page: Page, how: How = {}): Promise<void> =>
  page.evaluate((all) => (window as unknown as Shown).app.play(all), how);
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
const now = (page: Page): Promise<State> =>
  page.evaluate(() => (window as unknown as Shown).app.now());
const drawn = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.drawn);
const failed = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.failed);

const canvas = (page: Page): Locator => page.locator("#app canvas");
/** The chart tells its lanes as a list, too. */
const dishes = (page: Page): Locator =>
  page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Me too" }) });
const dish = (page: Page, name: string): Locator => dishes(page).filter({ hasText: name });
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page): Locator => page.getByRole("textbox", { name: "Something else?" });
const names = async (page: Page): Promise<readonly string[]> =>
  (await now(page)).dishes.map(({ name }) => name);
/** Where each box stands: its left, its top, and how wide and high it is. */
const places = (page: Page): Promise<readonly (readonly number[])[]> =>
  page.locator("#app [class^=b]").evaluateAll((all) =>
    all.map((one) => {
      const { x, y, width, height } = one.getBoundingClientRect();
      return [x, y, width, height];
    }),
  );
/** A thing that somebody holds down gives way a little, and only the engine shows that. So half a pixel is no other place. */
const farthest = (
  before: Awaited<ReturnType<typeof places>>,
  after: Awaited<ReturnType<typeof places>>,
): number =>
  Math.max(...before.flat().map((one, k) => Math.abs(one - (after.flat()[k] ?? Number.NaN))));
/** The engine draws the page, and nothing is on its way any more. */
async function takenOver(page: Page): Promise<void> {
  await expect(canvas(page)).toBeVisible();
  await quiet(page);
}

/** Uses all that is on the page once, and nothing of that needs somebody who draws. */
async function useAll(page: Page): Promise<void> {
  // A press counts at once, and the row goes to its place.
  await dish(page, "Bread").getByRole("button", { name: "Me too" }).click();
  await dish(page, "Bread").getByRole("button", { name: "Me too" }).click();
  await expect(dishes(page).first()).toContainText("Bread10");
  // So does what somebody types, and the field is ready for the next one.
  await focus(field(page));
  await page.keyboard.type("Pie");
  await page.keyboard.press("Enter");
  await expect(dishes(page)).toHaveCount(7);
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
  // A menu stands at its button.
  const more = button(page, "Options for Bread");
  await more.click();
  const remove = button(page, "Remove");
  await expect(remove).toBeVisible();
  const [at, menu] = await Promise.all([more.boundingBox(), remove.boundingBox()]);
  expect(Math.abs((menu?.y ?? 0) - ((at?.y ?? 0) + (at?.height ?? 0)))).toBeLessThan(40);
  // A dialog takes the focus.
  await remove.click();
  await expect(page.getByRole("dialog", { name: "Really?" })).toBeVisible();
  await expect(button(page, "Yes")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Whoever can't see a note hears it.
  await set(page, { note: "Saved" });
  await expect(place(page)).toHaveText("Saved");
  await set(page, { note: null });
  // The chart is there with its names, and one can choose a lane by them.
  await expect(page.locator("#app .qd-sketch svg").first()).toBeVisible();
  await button(page, "Oven").click();
  expect((await now(page)).view.chosen).toBe("Oven");
}

test("whoever uses a page before that script has come misses nothing", async ({ page }) => {
  const line = await open(page);
  await play(page);
  await useAll(page);
  await expect(canvas(page)).toBeHidden();
  expect(await drawn(page)).toEqual([]);
  const before = await names(page);
  line.letCome();
  await takenOver(page);
  expect(await drawn(page)).toEqual(["engine"]);
  expect(await names(page)).toEqual(before);
  // It has been asked for once, right in the beginning.
  expect(line.asked()).toBe(1);
  // And with it, all of that is as before.
  await set(page, { view: {} });
  await dish(page, "Pie").getByRole("button", { name: "Me too" }).click();
  await expect(dish(page, "Pie")).toContainText("Pie1");
  expect(await failed(page)).toEqual([]);
});

for (const look of ["bones", "night"] as const) {
  test(`nobody sees when that script comes, and everybody goes on (${look})`, async ({
    page,
  }, info) => {
    const line = await open(page);
    await play(page, { look });
    const list = page.locator("#app .v").first();
    await set(page, { note: "Saved" });
    await list.evaluate((view) => (view.scrollTop = 50));
    await stops(list);
    await focus(field(page));
    await page.keyboard.type("Pie");
    await page.keyboard.press("ArrowLeft");
    // Somebody holds a button down in that moment.
    const me = dish(page, "Cake").getByRole("button", { name: "Me too" });
    await me.hover();
    await page.mouse.down();
    const goesOn = async (): Promise<unknown> => ({
      scrolled: await list.evaluate((view) => view.scrollTop),
      caret: await field(page).evaluate((one) => (one as HTMLInputElement).selectionStart),
      typed: await field(page).inputValue(),
    });
    await quiet(page);
    const [before, stood, html] = [await goesOn(), await places(page), await photoOf(page)];
    line.letCome();
    await takenOver(page);
    expect(await goesOn()).toEqual(before);
    expect(farthest(stood, await places(page))).toBeLessThanOrEqual(0.5);
    await expectSame(page, info, { html, engine: await photoOf(page) }, { allow: 0.002 });
    // That was one press, whoever drew the page when it began.
    await page.mouse.up();
    await expect(dish(page, "Cake")).toContainText("Cake8");
    expect(await failed(page)).toEqual([]);
  });
}

const NEVER: Bad = { gone: Number.POSITIVE_INFINITY };
test("a page goes on as HTML when that script never comes, and nothing runs for it any more", async ({
  page,
}) => {
  await countIn(page);
  const line = await open(page, NEVER);
  await play(page);
  // It asks a few times more, and then an app hears of it, once.
  await expect.poll(() => failed(page)).toHaveLength(1);
  const asked = line.asked();
  expect(asked).toBeGreaterThanOrEqual(5);
  expect(asked).toBeLessThanOrEqual(6);
  await useAll(page);
  await rests(page);
  await costs(page, () => nothingFor(page, 1200), NOTHING);
  expect(line.asked()).toBe(asked);
  expect(await failed(page)).toHaveLength(1);
  expect(await drawn(page)).toEqual([]);
  // Something else has begun. So it's worth another try.
  await page.evaluate(() => (window as unknown as Shown).app.setPlain(false));
  await expect.poll(line.asked).toBeGreaterThan(asked);
});

test("when the line was gone for longer, the engine draws the page as soon as it's back", async ({
  page,
}) => {
  const line = await open(page, NEVER);
  await play(page);
  await expect.poll(() => failed(page)).toHaveLength(1);
  await dish(page, "Bread").getByRole("button", { name: "Me too" }).click();
  await line.comeBack();
  await takenOver(page);
  expect(await drawn(page)).toEqual(["engine"]);
  await expect(dish(page, "Bread")).toContainText("Bread9");
  expect(await failed(page)).toHaveLength(1);
});

test("so it is when an app keeps to itself that the script hasn't come", async ({ page }) => {
  const line = await open(page, { ...NEVER, isKept: true });
  await play(page);
  await expect.poll(line.asked).toBeGreaterThanOrEqual(5);
  await useAll(page);
  expect(line.asked()).toBeLessThanOrEqual(6);
  expect(await failed(page)).toEqual([]);
  await line.comeBack();
  await takenOver(page);
  expect(await drawn(page)).toEqual(["engine"]);
});

test("a line that is gone for a moment does no harm", async ({ page }) => {
  const line = await open(page, { gone: 2 });
  line.letCome();
  await play(page);
  await takenOver(page);
  expect(line.asked()).toBe(3);
  expect(await drawn(page)).toEqual(["engine"]);
  expect(await failed(page)).toEqual([]);
});

test("whoever wants the browser to draw loads nothing for that", async ({ page }) => {
  const line = await open(page);
  line.letCome();
  await play(page, { isPlain: true });
  await nothingFor(page, 500);
  expect(line.asked()).toBe(0);
  await page.evaluate(() => (window as unknown as Shown).app.setPlain(false));
  await takenOver(page);
  expect(line.asked()).toBe(1);
});

test("in somebody's own colors, a page loads it once they want ours again", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const line = await open(page);
  line.letCome();
  await play(page);
  await nothingFor(page, 500);
  expect(line.asked()).toBe(0);
  await page.emulateMedia({ forcedColors: "none" });
  await takenOver(page);
  expect(line.asked()).toBe(1);
  await page.emulateMedia({ forcedColors: "active" });
  await expect(canvas(page)).toBeHidden();
  expect(await drawn(page)).toEqual(["engine", "browser"]);
});

test("a look that somebody has put on until then is the one that gets drawn", async ({
  page,
}, info) => {
  const line = await open(page);
  await play(page);
  await page.evaluate(() => (window as unknown as Shown).app.wear("night"));
  await quiet(page);
  const html = await photoOf(page);
  line.letCome();
  await takenOver(page);
  await expectSame(page, info, { html, engine: await photoOf(page) }, { allow: 0.002 });
});

test("the next page has it at once", async ({ page }) => {
  const line = await open(page);
  await play(page);
  line.letCome();
  await takenOver(page);
  await page.evaluate(() => (window as unknown as Shown).app.close());
  await expect(canvas(page)).toHaveCount(0);
  await play(page);
  await takenOver(page);
  expect(line.asked()).toBe(1);
  expect(await failed(page)).toEqual([]);
});

test("a page that is over by then begins nothing any more", async ({ page }) => {
  const line = await open(page);
  await play(page);
  await expect.poll(line.asked).toBe(1);
  await page.evaluate(() => (window as unknown as Shown).app.close());
  const came = page.waitForResponse((response) => response.url().includes("engine-"));
  line.letCome();
  await came;
  await nothingFor(page, 300);
  expect(await drawn(page)).toEqual([]);
  await expect(canvas(page)).toHaveCount(0);
  await expect(dishes(page)).toHaveCount(6);
  expect(await failed(page)).toEqual([]);
});
