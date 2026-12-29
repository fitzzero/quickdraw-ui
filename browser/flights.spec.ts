// From one page to the next: what lies behind the first one sinks, the camera goes over, and what lies behind the second one rises.
// The next page is there at once for a press, for the keys and for a screen reader. And the way back ends where one was.
import { expect, type Page, test } from "playwright/test";
import { now, rests } from "./counts";
import { colorsAt, photoOf } from "./pictures";
import {
  city,
  go,
  nameOf,
  openScene,
  placeOf,
  pointed,
  pressed,
  set,
  type Shown,
  SIZE,
  standOf,
} from "./scene";
import { nothingFor, PATIENT } from "./waits";

test.use({ viewport: SIZE, colorScheme: "dark" });
const chart = (page: Page) => page.getByRole("group", { name: "Power of a day" });

/** So many points of a photo have a color. The sky and the floor have hardly any. */
async function colorIn(page: Page): Promise<number> {
  const places = Array.from({ length: 40 }, (_, k) => k).flatMap((x) =>
    Array.from({ length: 29 }, (_, y) => [40 + x * 20, 90 + y * 20] as const),
  );
  const colors = await colorsAt(page, await photoOf(page), places);
  return colors.filter((color) => {
    const parts = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
    return Math.max(...parts) - Math.min(...parts) > 40;
  }).length;
}

test("the next page is there at once for a hand and for the keys, while one still flies", async ({
  page,
}) => {
  await openScene(page);
  // All of this happens before the next picture.
  const seen = await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    app.go({ page: "Power" });
    const back = [...document.querySelectorAll("button")].find(
      ({ innerText }) => innerText === "Back",
    );
    back?.click();
    return { title: document.activeElement?.textContent, pressed: app.pressed.splice(0) };
  });
  expect(seen).toEqual({ title: "Power", pressed: ["Back"] });
  await expect(chart(page)).toBeVisible();
  await expect(city(page)).toHaveCount(0);
  await rests(page);
  await expect(nameOf(page, "Cranes")).toBeVisible();
});

test("the first scene is gone before one sees the second one", async ({ page }) => {
  // Each photo is one step of a flight that a hand would see in a second.
  test.slow();
  await openScene(page, { hasNames: false });
  await page.mouse.move(2, 2);
  await rests(page);
  const all = await colorIn(page);
  expect(all).toBeGreaterThan(50);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 5000));
  await go(page, { page: "Power" });
  const seen: number[] = [];
  for (let step = 0; step < 10; step++) {
    await page.clock.runFor(110);
    seen.push(await colorIn(page));
  }
  const least = Math.min(...seen);
  const at = seen.indexOf(least);
  // It goes bit by bit, there's hardly anything for a moment, and then the chart comes.
  expect(least, seen.join(" ")).toBeLessThan(all / 4);
  expect(at, seen.join(" ")).toBeGreaterThan(0);
  expect(seen.at(-1), seen.join(" ")).toBeGreaterThan(15);
  expect(seen[0], seen.join(" ")).toBeGreaterThan(all / 2);
});

test("whoever goes back stands where they were, at the same thing", async ({ page }) => {
  await openScene(page);
  await page.mouse.move(2, 2);
  await city(page).focus();
  for (const key of ["Shift+ArrowLeft", "Shift+ArrowLeft", "Alt+ArrowUp", "ArrowRight"]) {
    await page.keyboard.press(key);
  }
  await rests(page);
  const [place, stand, id] = [await placeOf(page), await standOf(page), await pointed(page)];
  expect(stand).toEqual({ around: expect.any(Number), above: expect.any(Number), at: id });
  const before = await photoOf(page);
  await go(page, { page: "Power" });
  await expect(page.locator(":focus")).toHaveText("Power");
  await rests(page);
  await go(page, { page: "Home" }, place);
  await expect(page.locator(":focus")).toHaveText(new RegExp(`^${id}, `));
  await rests(page);
  expect(await standOf(page)).toEqual(stand);
  expect((await photoOf(page)).equals(before)).toBe(true);
  // From there, the keys go on.
  await page.keyboard.press("Escape");
  await expect(city(page)).toBeFocused();
});

test("somebody turns around halfway, three times, and ends where they want to be", async ({
  page,
}) => {
  await openScene(page);
  await page.mouse.move(2, 2);
  await rests(page);
  const home = await photoOf(page);
  for (const [to, after] of [
    ["Power", 350],
    ["Home", 200],
    ["Power", 500],
    ["Home", 0],
  ] as const) {
    await go(page, { page: to });
    await nothingFor(page, after);
  }
  await rests(page);
  await expect(city(page)).toBeVisible();
  await expect(chart(page)).toHaveCount(0);
  expect((await photoOf(page)).equals(home)).toBe(true);
  // And nothing is left that still runs.
  const { frames } = await now(page);
  await nothingFor(page, 400);
  expect((await now(page)).frames).toBe(frames);
});

test("between two scenes the camera flies, and all things stay the same ones", async ({ page }) => {
  await openScene(page);
  await go(page, { page: "Wall" });
  await rests(page);
  const [first] = [await nameOf(page, "Crane 4").boundingBox()];
  expect(first?.width).toBeGreaterThan(10);
  // All that has come there since is on the first page as well.
  const things = [
    { id: "New", name: "New", on: "hall", floor: 2, high: 4, says: "New, 4 kilowatts" },
  ];
  await set(page, { things });
  await go(page, { page: "Home" });
  await rests(page);
  await expect(nameOf(page, "New")).toBeVisible();
  await nameOf(page, "New").click();
  expect(await pressed(page)).toEqual(["New"]);
});

test("whoever wants less motion is there at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openScene(page);
  const { pictures } = await now(page);
  await go(page, { page: "Power" });
  await expect(nameOf(page, "Cranes")).toBeVisible(PATIENT);
  await rests(page);
  expect((await now(page)).pictures - pictures).toBeLessThanOrEqual(3);
});
