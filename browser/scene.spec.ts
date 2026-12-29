// A scene behind a page: what one sees is what one points at and presses, a hand pulls it around, the keys go from one thing to
// the next, and when nobody does anything, nothing runs.
import { expect, type Locator, type Page, test } from "playwright/test";
import { costs, now, rests } from "./counts";
import {
  city,
  expectPointed,
  go,
  kindsSeen,
  nameOf,
  openScene,
  pointed,
  pressed,
  set,
  type Shown,
  SIZE,
  standOf,
} from "./scene";
import { drawn } from "./talk";
import { nothingFor, PATIENT } from "./waits";

test.use({ viewport: SIZE, colorScheme: "dark" });
/** The part of the page that belongs to the scene. */
const STAGE = { left: 30, top: 80, right: 860, bottom: 680 };
const KINDS: Readonly<Record<string, string>> = {
  ...{ "Crane 4": "words", "Crane 1": "words", Ferry: "photos", "Night boat": "photos" },
  ...{ "Fish market": "calls", Pumps: "rest", Lights: "rest", "The gate": "rest" },
};

const rectOf = (one: Locator): Promise<DOMRect> =>
  one.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
/** The scene leans toward a hand on its way there, so the name isn't where it was. Whoever comes to it goes along with that. */
async function comeTo(page: Page, name: string): Promise<void> {
  await expect(async () => {
    await nameOf(page, name).hover({ timeout: 10_000 });
    await rests(page);
    expect(await nameOf(page, name).evaluate((one) => one.matches(":hover"))).toBe(true);
  }).toPass(PATIENT);
}

test("what one sees is what one points at, from every side", async ({ page }) => {
  // Then nothing leans, and one photo is right for all places.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openScene(page, { hasNames: false });
  for (const stand of [
    { around: 0, above: 90 },
    { around: -34, above: 37 },
    { around: 140, above: 24 },
    { around: 80, above: 60 },
  ]) {
    await go(page, {}, { views: [], behind: stand });
    await page.mouse.move(2, 2);
    await rests(page);
    const seen = await kindsSeen(page, STAGE);
    expect(seen.length, `from ${stand.around}`).toBeGreaterThan(40);
    expect(new Set(seen.map(([, kind]) => kind)).size).toBe(3);
    const wrong: string[] = [];
    // All over it, and not only the first ones.
    const every = Math.ceil(seen.length / 40);
    for (const [[x, y], kind] of seen.filter((_, k) => k % every === 0)) {
      await page.mouse.move(x, y);
      const id = (await pointed(page)) ?? "nothing";
      if (KINDS[id] !== kind) {
        wrong.push(`${x},${y}: ${kind} is ${id}`);
      }
    }
    expect(wrong, `from ${stand.around}`).toEqual([]);
  }
});

test("it leans toward the mouse, and what is below that is still what one presses", async ({
  page,
}) => {
  await openScene(page);
  const [first] = [await standOf(page)];
  for (const [x, y] of [
    [330, 300],
    [470, 260],
    [600, 330],
  ] as const) {
    await page.mouse.move(x, y, { steps: 4 });
    await rests(page);
    const near = { left: x, top: y, right: x + 1, bottom: y + 1 };
    const [kind] = (await kindsSeen(page, near)).map(([, one]) => one);
    const id = await pointed(page);
    if (kind !== undefined) {
      expect(KINDS[id ?? ""], `at ${x}`).toBe(kind);
    }
    await page.mouse.click(x, y);
    expect(await pressed(page)).toEqual(id === undefined ? [] : [id]);
  }
  // That's only how one looks at it. Nobody has gone anywhere.
  expect([first, await standOf(page)]).toEqual([undefined, undefined]);
});

test("whatever lies over it has the mouse for itself, and a name belongs to its tower", async ({
  page,
}) => {
  await openScene(page);
  await comeTo(page, "Crane 4");
  await expectPointed(page, "Crane 4");
  await nameOf(page, "More").hover();
  await expectPointed(page, undefined);
  await nameOf(page, "More").click();
  expect(await pressed(page)).toEqual(["More"]);
  // Straight from there onto a name, without any of the scene in between.
  await comeTo(page, "Ferry");
  await expectPointed(page, "Ferry");
  await nameOf(page, "Ferry").click();
  expect(await pressed(page)).toEqual(["Ferry"]);
});

test("a hand pulls it around, and new numbers leave it there", async ({ page }) => {
  await openScene(page);
  await page.mouse.move(700, 620);
  await page.mouse.down();
  await page.mouse.move(600, 600, { steps: 5 });
  await page.mouse.up();
  await rests(page);
  const stand = { around: expect.closeTo(-2, 0), above: expect.closeTo(32.6, 0) };
  expect(await standOf(page)).toEqual(stand);
  expect(await pressed(page)).toEqual([]);
  const things = [{ id: "New", name: "New", on: "hall", floor: 2, high: 4 }];
  await set(page, { things });
  await expect(nameOf(page, "New")).toBeVisible();
  expect(await standOf(page)).toEqual(stand);
  // Whoever has the focus in it turns it with the keys as well: to its front, and back into its depth.
  await page.keyboard.press("f");
  await rests(page);
  expect(await standOf(page)).toEqual({ around: 0, above: 90 });
  await page.keyboard.press("f");
  await rests(page);
  expect(await standOf(page)).toBeUndefined();
  // The name of a plot lies on the floor, and its look gives it a fill. A hand gets through that, and can begin there as well.
  const name = await page.getByText("Pier", { exact: true }).last().boundingBox();
  const { x = 0, y = 0, width = 0, height = 0 } = name ?? {};
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 - 80, y + height / 2, { steps: 5 });
  await page.mouse.up();
  await rests(page);
  expect(await standOf(page)).toBeDefined();
});

test("a finger presses what it's on, and pulls it around to the side", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test have fingers");
  await openScene(page);
  const chrome = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...at: [number, number][]) =>
    chrome.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at.map(([x, y], id) => ({ x, y, id })),
    });
  const [x, y] = await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    // A finger can be anywhere on a tower. This one comes right below the name of the highest one.
    const name = [...document.querySelectorAll("button")].find(
      ({ innerText }) => innerText === "Crane 4",
    );
    const { left = 0, bottom = 0 } = name?.getBoundingClientRect() ?? {};
    app.pressed.splice(0);
    return [left, bottom + 24] as const;
  });
  await touch("touchStart", [x, y]);
  await touch("touchEnd");
  await expect.poll(() => pressed(page)).toEqual(["Crane 4"]);
  // It doesn't lean toward a finger, and once that's gone, somebody is at nothing.
  await expectPointed(page, undefined);
  await touch("touchStart", [x, y]);
  for (let step = 1; step <= 5; step++) {
    await touch("touchMove", [x + step * 20, y + step]);
  }
  await touch("touchEnd");
  await rests(page);
  expect(await standOf(page)).toMatchObject({ around: expect.closeTo(-66, -1) });
  expect(await pressed(page)).toEqual([]);
});

test("the keys go from one thing to the next, and one hears each of them", async ({ page }) => {
  await openScene(page);
  await nameOf(page, "More").focus();
  await expect(async () => {
    await page.keyboard.press("Tab");
    await drawn(page);
    expect(await city(page).evaluate((one) => one === document.activeElement)).toBe(true);
  }).toPass(PATIENT);
  const seen: (string | undefined)[] = [];
  for (const key of ["ArrowRight", "ArrowRight", "ArrowUp", "ArrowLeft"]) {
    await page.keyboard.press(key);
    const id = await pointed(page);
    seen.push(id);
    await expect(page.locator(":focus")).toHaveText(new RegExp(`^${id}, [\\d.]+ kilowatts$`));
  }
  expect(seen).not.toContain(undefined);
  expect(new Set(seen).size).toBeGreaterThan(2);
  await page.keyboard.press("Enter");
  expect(await pressed(page)).toEqual([seen.at(-1)]);
  await page.keyboard.press("Escape");
  await expectPointed(page, undefined);
  await expect(city(page)).toBeFocused();
});

test("a screen reader has the same things as a list, with or without the engine", async ({
  page,
}) => {
  for (const isPlain of [false, true]) {
    await openScene(page, {}, { isPlain });
    const lists = city(page).getByRole("list");
    await expect(lists).toHaveCount(3);
    const [pier] = await lists.all();
    expect(await pier?.getAttribute("aria-label")).toBe("Pier");
    await expect(pier?.getByRole("button") ?? lists).toHaveCount(5);
    // It's there for whoever can't see it, and lies over nothing that others can press.
    const boat = city(page).getByRole("button", { name: "Night boat, 0.9 kilowatts" });
    await boat.dispatchEvent("click");
    expect(await pressed(page)).toEqual(["Night boat"]);
    await boat.focus();
    await expectPointed(page, "Night boat");
    await nameOf(page, "More").focus();
    await expectPointed(page, undefined);
  }
});

test("a scene in a box of its own is the same, for a hand and for the keys", async ({ page }) => {
  for (const isPlain of [false, true]) {
    await openScene(page, { page: "Box" }, { isPlain });
    await expect(nameOf(page, "Crane 4")).toBeVisible();
    const box = await rectOf(city(page));
    expect(box.height).toBe(420);
    const own = await rectOf(nameOf(page, "Crane 4"));
    expect(own.y).toBeGreaterThan(box.y);
    expect(own.y).toBeLessThan(box.y + 200);
    await nameOf(page, "Next").focus();
    await page.keyboard.press("Tab");
    await expect(city(page)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    const id = await pointed(page);
    await expect(page.locator(":focus")).toHaveText(new RegExp(`^${id}, `));
    await page.keyboard.press("Enter");
    expect(await pressed(page)).toEqual([id]);
    await page.keyboard.press("Escape");
    // The page still scrolls, also when somebody turns the wheel over the scene.
    await page.mouse.move(box.x + 60, box.y + 380);
    await page.mouse.wheel(0, 160);
    await expect.poll(async () => (await rectOf(city(page))).y).toBeLessThan(box.y - 100);
  }
});

test("names never lie over each other, and stay in their part of the page", async ({ page }) => {
  await openScene(page);
  for (const around of [-34, 20, 100, 200]) {
    await go(page, { stand: { around, above: 34 } });
    await rests(page);
    const all = await page.evaluate(() =>
      [...document.querySelectorAll("button")]
        .filter((one) => /^(Crane|Ferry|Night|Pumps|Fish|The gate)[^,]*$/.test(one.innerText))
        .map((one) => one.getBoundingClientRect().toJSON() as DOMRect),
    );
    const there = all.filter(({ width }) => width > 0);
    expect(there.length).toBeGreaterThan(3);
    for (const [k, one] of there.entries()) {
      expect(one.left).toBeGreaterThanOrEqual(0);
      expect(one.right).toBeLessThan(880);
      for (const other of there.slice(k + 1)) {
        const isApart =
          one.right <= other.left ||
          other.right <= one.left ||
          one.bottom <= other.top ||
          other.bottom <= one.top;
        expect(isApart, `from ${around}`).toBe(true);
      }
    }
  }
});

test("for whoever wants less motion, it's flat, and all of it is there with one picture", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openScene(page);
  // Each of these is one picture: a hand on a tower, somewhere else on it, and other things. Nothing is on its way after that.
  for (const does of [
    () => page.mouse.move(400, 300),
    () => page.mouse.move(404, 303),
    () => set(page, { things: [] }),
  ]) {
    await costs(page, does, { pictures: 1, frames: 1 });
  }
  expect(await standOf(page)).toBeUndefined();
  await city(page).focus();
  await page.keyboard.press("f");
  await rests(page);
  expect(await standOf(page)).toEqual({ around: -34, above: 37 });
});

test("things come, grow and go, and then it's quiet again", async ({ page }) => {
  await openScene(page);
  const kite = { id: "Kite", name: "Kite", says: "Kite, 7 kilowatts" };
  const tower = { ...kite, on: "hall", floor: 1, high: 7, kind: "words" };
  await page.evaluate((next) => {
    const { app } = window as unknown as { app: { set: (change: unknown) => void } };
    app.set(({ things }: { things: readonly unknown[] }) => ({ things: [...things, next] }));
  }, tower);
  await expect(nameOf(page, "Kite")).toBeVisible();
  await rests(page);
  await page.evaluate(() => {
    const { app } = window as unknown as { app: { set: (change: unknown) => void } };
    app.set(({ things }: { things: readonly unknown[] }) => ({ things: things.slice(0, -1) }));
  });
  await expect(nameOf(page, "Kite")).toHaveCount(0);
  // Its outline goes bit by bit, in a minute. Between two of those pictures, nothing runs.
  await expect
    .poll(async () => {
      const [first] = [await now(page)];
      await nothingFor(page, 900);
      return (await now(page)).pictures - first.pictures;
    }, PATIENT)
    .toBeLessThanOrEqual(1);
});
