// All that draws a page comes with a script of its own, behind the HTML. That one can be late, and it can stay away. Whoever uses the
// page until then misses nothing but what glides, and when it comes, nobody sees that. What somebody does in that very moment, says
// later-moment.spec.ts.
import { expect, type Page, test } from "playwright/test";
import { place } from "./aloud";
import { costs, countIn, NOTHING, rests } from "./counts";
import { farthest, Later, NEVER } from "./later";
import { drawnNow, expectSoon } from "./looks";
import { expectSame, photoOf } from "./pictures";
import { focus, nothingFor, quiet, stops } from "./waits";

/** Uses all that is on the page once, and nothing of that needs somebody who draws. */
async function useAll(app: Later): Promise<void> {
  const { page, dishes, field } = app;
  // A press counts at once, and the row goes to its place.
  await app.meToo("Bread").click();
  await app.meToo("Bread").click();
  await expect(dishes.first()).toContainText("Bread10");
  // So does what somebody types, and the field is ready for the next one.
  await focus(field);
  await page.keyboard.type("Pie");
  await page.keyboard.press("Enter");
  await expect(dishes).toHaveCount(7);
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  // A menu stands at its button.
  const more = app.button("Options for Bread");
  await more.click();
  const remove = app.button("Remove");
  await expect(remove).toBeVisible();
  const [at, menu] = await Promise.all([more.boundingBox(), remove.boundingBox()]);
  expect(Math.abs((menu?.y ?? 0) - ((at?.y ?? 0) + (at?.height ?? 0)))).toBeLessThan(40);
  // A dialog takes the focus.
  await remove.click();
  await expect(page.getByRole("dialog", { name: "Really?" })).toBeVisible();
  await expect(app.button("Yes")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Whoever can't see a note hears it.
  await app.set({ note: "Saved" });
  await expect(place(page)).toHaveText("Saved");
  await app.set({ note: null });
  // The chart is there with its names, and one can choose a lane by them.
  await expect(page.locator("#app .qd-sketch svg").first()).toBeVisible();
  await app.button("Oven").click();
  expect((await app.now()).view.chosen).toBe("Oven");
}

test("whoever uses a page before that script has come misses nothing", async ({ page }) => {
  const app = await Later.open(page);
  await app.play();
  await useAll(app);
  await expect(app.canvas).toBeHidden();
  expect(await app.drawn()).toEqual([]);
  const { dishes } = await app.now();
  app.come();
  await app.takesOver();
  expect(await app.drawn()).toEqual(["engine"]);
  expect((await app.now()).dishes).toEqual(dishes);
  // It has been asked for once, right in the beginning.
  expect(app.asked).toBe(1);
  // And with it, all of that is as before.
  await app.set({ view: {} });
  await app.meToo("Pie").click();
  await expect(app.dish("Pie")).toContainText("Pie1");
  expect(await app.failed()).toEqual([]);
});

/** Every look of the garden, on each side that it has. */
const SIDES = [
  ["bones", "light"],
  ["bones", "dark"],
  ["office", "light"],
  ["office", "dark"],
  ["quickdraw", "dark"],
  ["night", "dark"],
] as const;
for (const [look, colorScheme] of SIDES) {
  test(`nobody sees when that script comes (${look}, ${colorScheme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    const app = await Later.open(page);
    await app.play({ look });
    // As much as possible is on the page, and somewhere in the middle of something.
    await app.set({ note: "Saved", open: 2 });
    await app.list.evaluate((view) => (view.scrollTop = 50));
    await stops(app.list);
    await quiet(page);
    const [stood, html] = [await app.places(), await drawnNow(page, () => photoOf(page))];
    app.come();
    await app.takesOver();
    expect(farthest(stood, await app.places())).toBe(0);
    await expectSoon(page, info, html, () => photoOf(page));
  });
}

/** What the page has asked for by now, without any more to come. */
async function askedFor(app: Later): Promise<number> {
  await costs(app.page, () => nothingFor(app.page, 1200), NOTHING);
  return app.asked;
}
/** Somebody comes back to the tab, or the line is back. That's what a browser says then. */
const say = (page: Page, event: "online" | "visibilitychange"): Promise<void> =>
  page.evaluate((name) => {
    (name === "online" ? window : document).dispatchEvent(new Event(name));
  }, event);
const REASONS = [
  ["there is no line", false],
  ["its address is wrong by now", true],
] as const;
for (const [why, isWrong] of REASONS) {
  test(`a page goes on as HTML when that script never comes, because ${why}`, async ({ page }) => {
    await countIn(page);
    const app = await Later.open(page, { gone: NEVER, isWrong });
    await app.play();
    // It asks a few times more, and then it says so once.
    await expect.poll(() => app.said).toHaveLength(1);
    expect(app.said[0]).toMatch(/script.*hasn't come.*online.*comes back.*Error/);
    await useAll(app);
    await rests(page);
    const asked = await askedFor(app);
    expect(asked).toBeGreaterThanOrEqual(5);
    expect(asked).toBeLessThanOrEqual(6);
    expect(await app.drawn()).toEqual([]);
    // That's one more chance, and nobody hears of it when that fails as well.
    await say(page, "visibilitychange");
    await expect.poll(() => app.asked).toBe(asked + 1);
    expect(await askedFor(app)).toBe(asked + 1);
    expect(app.said).toHaveLength(1);
    expect(await app.failed()).toEqual([]);
    app.come();
    await say(page, "online");
    await app.takesOver();
    expect(await app.drawn()).toEqual(["engine"]);
    // From here on, there's nothing to ask for.
    await say(page, "online");
    await say(page, "visibilitychange");
    expect(await askedFor(app)).toBe(asked + 2);
  });
}

test("so it is when the app keeps to itself that the script hasn't come", async ({ page }) => {
  const app = await Later.open(page, { gone: NEVER, isKept: true });
  await app.play();
  await expect.poll(() => app.said).toHaveLength(1);
  await useAll(app);
  expect(app.asked).toBeLessThanOrEqual(6);
  expect(await app.failed()).toEqual([]);
  app.come();
  await say(page, "online");
  await app.takesOver();
  expect(await app.drawn()).toEqual(["engine"]);
});

test("a line that is gone for a moment does no harm", async ({ page }) => {
  const app = await Later.open(page, { gone: 2 });
  await app.play();
  await expect.poll(() => app.asked).toBe(3);
  app.come();
  await app.takesOver();
  expect(app.asked).toBe(3);
  expect(await app.drawn()).toEqual(["engine"]);
  expect(await app.failed()).toEqual([]);
  expect(app.said).toEqual([]);
});

test("with a policy that only lets the app's own scripts run, it comes all the same", async ({
  page,
}) => {
  const app = await Later.open(page);
  app.come();
  // Every page in this file has that policy, and it holds.
  const hasRun = await page.evaluate(() => {
    const other = document.createElement("script");
    other.textContent = "window.other = true";
    document.head.append(other);
    return "other" in window;
  });
  expect(hasRun).toBe(false);
  await app.play();
  await app.takesOver();
  expect(await app.drawn()).toEqual(["engine"]);
});

test("whoever wants the browser to draw loads nothing for that", async ({ page }) => {
  const app = await Later.open(page);
  app.come();
  await app.play({ isPlain: true });
  await nothingFor(page, 500);
  await say(page, "online");
  await say(page, "visibilitychange");
  await nothingFor(page, 200);
  expect(app.asked).toBe(0);
  await app.setPlain(false);
  await app.takesOver();
  expect(app.asked).toBe(1);
});

test("in somebody's own colors, a page loads it once they want ours again", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const app = await Later.open(page);
  app.come();
  await app.play();
  await nothingFor(page, 500);
  expect(app.asked).toBe(0);
  await page.emulateMedia({ forcedColors: "none" });
  await app.takesOver();
  expect(app.asked).toBe(1);
  await page.emulateMedia({ forcedColors: "active" });
  await expect(app.canvas).toBeHidden();
  expect(await app.drawn()).toEqual(["engine", "browser"]);
});

test("a look that somebody has put on until then is the one that gets drawn", async ({
  page,
}, info) => {
  const app = await Later.open(page);
  await app.play();
  await app.wear("night");
  await quiet(page);
  const html = await photoOf(page);
  app.come();
  await app.takesOver();
  await expectSame(page, info, { html, engine: await photoOf(page) }, { allow: 0.002 });
});

test("the next page has it at once", async ({ page }) => {
  const app = await Later.open(page);
  await app.play();
  app.come();
  await app.takesOver();
  await app.close();
  await expect(app.canvas).toHaveCount(0);
  await app.play();
  await app.takesOver();
  expect(app.asked).toBe(1);
  expect(await app.failed()).toEqual([]);
});

test("a page that is over by then begins nothing any more", async ({ page }) => {
  const app = await Later.open(page);
  await app.play();
  await expect.poll(() => app.asked).toBe(1);
  await app.close();
  const came = page.waitForResponse((response) => response.url().includes("engine-"));
  app.come();
  await came;
  await nothingFor(page, 300);
  expect(await app.drawn()).toEqual([]);
  await expect(app.canvas).toHaveCount(0);
  await expect(app.dishes).toHaveCount(6);
  expect(await app.failed()).toEqual([]);
});
