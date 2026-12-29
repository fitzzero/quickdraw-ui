// A panel at an angle is a panel like any other: whatever one sees is what one presses, and it lies flat for whoever can't use
// it like that.
import { expect, type Locator, type Page, test } from "playwright/test";
import { expectBoth } from "./looks";
import { findColor, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { drawn } from "./talk";
import type { App, Scan, State } from "./turned-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const SIZE = { width: 1100, height: 640 };
test.use({ viewport: SIZE });

async function open(page: Page, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.mouse.move(SIZE.width - 1, SIZE.height - 1);
  const { width, height } = page.viewportSize() ?? SIZE;
  await runApp(page, "turned-app.ts", [width, height], isPlain);
  await drawn(page);
}
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Shown).app.set(() => next), change);
const pressed = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.pressed.splice(0));
/** The panel that has these words. */
const panel = (page: Page, says: string): Locator =>
  page.getByText(says, { exact: true }).locator("xpath=..");
/** Where one sees each corner of an element, from its upper left one on. */
const cornersOf = (box: Locator): Promise<readonly (readonly [x: number, y: number])[]> =>
  box.evaluate((element) => {
    const { offsetWidth: wide, offsetHeight: high, style } = element as HTMLElement;
    // Each mark counts from its corner then.
    style.position ||= getComputedStyle(element).position === "static" ? "relative" : "";
    const all = [
      [0, 0],
      [wide - 2, 0],
      [wide - 2, high - 2],
      [0, high - 2],
    ] as const;
    return all.map(([left, top]) => {
      const mark = document.createElement("i");
      mark.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:2px;height:2px`;
      element.append(mark);
      const { x, y, width, height } = mark.getBoundingClientRect();
      mark.remove();
      return [Math.round(x + width / 2), Math.round(y + height / 2)] as const;
    });
  });
/** The same row of numbers each time. */
function numbers(seed: number): () => number {
  let last = seed;
  return () => (last = (last * 48_271) % 2_147_483_647) / 2_147_483_647;
}
async function scan(page: Page, count: number, seed = 7): Promise<Scan> {
  const next = numbers(seed);
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
  } = (await panel(page, "On the left").boundingBox()) ?? {};
  const points = Array.from(
    { length: count },
    () => [Math.round(x + next() * width) + 0.5, Math.round(y + next() * height) + 0.5] as const,
  );
  const photo = (await photoOf(page)).toString("base64");
  return page.evaluate(([png, all]) => (window as unknown as Shown).app.scan(png, all), [
    photo,
    points,
  ] as const);
}

test("the row below the mouse is the one that one sees there", async ({ page }) => {
  await open(page);
  const { wrong, found } = await scan(page, 500);
  expect(wrong).toEqual([]);
  expect(found).toBeGreaterThan(60);
  // The nearer side of a panel is higher than the other one.
  const [first, second, third, last] = await cornersOf(panel(page, "On the left"));
  expect((last?.[1] ?? 0) - (first?.[1] ?? 0)).toBeGreaterThan(
    (third?.[1] ?? 0) - (second?.[1] ?? 0) + 12,
  );
  const [left, , , below] = await cornersOf(panel(page, "On the right"));
  expect((below?.[1] ?? 0) - (left?.[1] ?? 0)).toBeLessThan(560);
});

test("a list on it scrolls, and nothing of it sticks out where it ends", async ({ page }) => {
  await open(page);
  const list = page.locator(".v").first();
  for (const top of [17, 333, 5000]) {
    await list.evaluate((view, to) => {
      view.scrollTop = to;
    }, top);
    await drawn(page);
    const { wrong, found } = await scan(page, 200, top);
    expect(wrong, `scrolled by ${top}`).toEqual([]);
    expect(found).toBeGreaterThan(20);
  }
});

test("a row on it comes toward the hand all the same, and hears a press", async ({ page }) => {
  await open(page);
  const row = page.locator("[data-press]").nth(3);
  const before = await cornersOf(row);
  const [[x, y] = [0, 0], , [right, bottom] = [0, 0]] = before;
  await page.mouse.move((x + right) / 2, (y + bottom) / 2);
  await expect.poll(() => cornersOf(row)).not.toEqual(before);
  // And by now it's there.
  await quiet(page);
  const { wrong, found } = await scan(page, 300);
  expect(wrong).toEqual([]);
  expect(found).toBeGreaterThan(35);
  await page.mouse.down();
  await page.mouse.up();
  expect(await pressed(page)).toEqual(["Item 3"]);
});

/** Opens the page, and from then on, time only passes when a test says so. */
async function openStill(page: Page): Promise<void> {
  await page.clock.install();
  await open(page);
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
}
test("its rows glide on it, also while somebody scrolls them", async ({ page }) => {
  await openStill(page);
  const others = Array.from({ length: 30 }, (_, id) => id).filter((id) => id !== 6);
  await set(page, { items: [others[0] ?? 0, 6, ...others.slice(1)] });
  const list = page.locator(".v").first();
  for (const top of [0, 0, 31, 74]) {
    await list.evaluate((view, to) => {
      view.scrollTop = to;
    }, top);
    await page.clock.runFor(48);
    const { wrong, found } = await scan(page, 240, top + 1);
    expect(wrong, `scrolled by ${top}`).toEqual([]);
    expect(found).toBeGreaterThan(24);
  }
});

test("its angle glides along when the page puts on another look", async ({ page }) => {
  await openStill(page);
  /** How high one sees the panel: its nearer side is higher than it is at rest. */
  const highOf = async (): Promise<number> =>
    (await findColor(page, await photoOf(page), "#dfe8f7")).high;
  const all = [await highOf()];
  await page.evaluate(() => (window as unknown as Shown).app.turn({ right: 1 }, { left: 1 }));
  // Each height lasts for three pictures or more, so with two of them for each step, none is left out.
  for (let step = 0; step < 10; step++) {
    await page.clock.runFor(step === 0 ? 17 : 30);
    all.push(await highOf());
    if (step % 2 === 0) {
      expect((await scan(page, 120, step + 1)).wrong, `after step ${step}`).toEqual([]);
    }
  }
  await page.clock.runFor(200);
  all.push(await highOf());
  // It begins where it was, and gets to the other angle step by step.
  const [first = 0, second = 0, last = 0] = [all[0], all[1], all.at(-1)];
  expect(first - last, all.join()).toBeGreaterThan(5);
  expect(first - second, all.join()).toBeLessThan(2);
  expect(all).toEqual([...all].sort((one, other) => other - one));
  expect(new Set(all).size, all.join()).toBeGreaterThan(3);
});

test("a field, a switch and a menu work where one sees them", async ({ page }) => {
  await open(page);
  await page.getByRole("textbox").click();
  await page.keyboard.type("quay");
  await expect(page.getByRole("textbox")).toHaveValue("quay");
  await page.getByRole("switch", { name: "Mute" }).click();
  await expect(page.getByRole("switch", { name: "Mute" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "More" }).click();
  const one = page.getByRole("button", { name: "One" });
  await expect(one).toBeVisible();
  // It lies on the panel as well, right below its button.
  const [button, menu] = [
    await cornersOf(page.getByRole("button", { name: "More" })),
    await cornersOf(one),
  ];
  const [, , , [left, bottom] = [0, 0]] = button;
  const [[across, top] = [0, 0]] = menu;
  expect(Math.abs(across - left)).toBeLessThan(16);
  expect(top - bottom).toBeGreaterThan(0);
  expect(top - bottom).toBeLessThan(32);
  await one.click();
  expect(await pressed(page)).toEqual(["One"]);
});

test("what lies on top of a page is flat", async ({ page }) => {
  await open(page);
  await set(page, { isAsked: true });
  await drawn(page);
  const [first, second, third, last] = await cornersOf(
    page.getByText("This one is flat").locator("xpath=.."),
  );
  expect([second?.[1], third?.[0], last?.[0]]).toEqual([first?.[1], second?.[0], first?.[0]]);
});

test("it lies flat for whoever wants less motion, on a phone, on paper, and when code says so", async ({
  page,
}) => {
  await open(page);
  const left = panel(page, "On the left");
  const isFlat = async (): Promise<boolean> => {
    const [first, second] = await cornersOf(left);
    return first?.[1] === second?.[1];
  };
  expect(await isFlat()).toBe(false);
  await page.evaluate(() => (window as unknown as Shown).app.playing.setFlat(true));
  expect(await isFlat()).toBe(true);
  expect((await scan(page, 100)).wrong).toEqual([]);
  await page.evaluate(() => (window as unknown as Shown).app.playing.setFlat(false));
  expect(await isFlat()).toBe(false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(isFlat).toBe(true);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(isFlat).toBe(false);
  // A browser says that it prints before it lays the page out for paper, and nobody gets a frame in between. So once the event
  // is over, nothing of ours holds the panel at its angle any more.
  const held = await left.evaluate((element: HTMLElement) => {
    window.dispatchEvent(new Event("beforeprint"));
    return element.style.transform;
  });
  expect(held).toBe("");
  await page.emulateMedia({ media: "print" });
  expect(await isFlat()).toBe(true);
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  expect(await isFlat()).toBe(false);
  // An element that is as narrow as a phone, in a window with room for more.
  await page.evaluate(() => {
    (document.getElementById("app") as HTMLElement).style.width = "590px";
  });
  await expect.poll(isFlat).toBe(true);
});

test("nobody sees who draws it, and it stands like that before the engine is there", async ({
  page,
  browserName,
}, info) => {
  await open(page, true);
  const corners = await cornersOf(panel(page, "On the left"));
  expect(corners[0]?.[1]).toBeLessThan(corners[1]?.[1] ?? 0);
  await page.evaluate(() => (window as unknown as Shown).app.playing.setPlain(false));
  await expect(page.locator("canvas")).toBeVisible();
  await drawn(page);
  expect(await cornersOf(panel(page, "On the left"))).toEqual(corners);
  if (browserName !== "webkit") {
    // Without a graphics card, Safari's engine paints an element without its perspective.
    // Its words are drawn for the angle, and a browser only stretches those that it has.
    const words = { left: 812, top: 170, right: 1088, bottom: 240 };
    await expectBoth(page, info, undefined, { stretched: [words] });
  }
});
