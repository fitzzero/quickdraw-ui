// What fingers do with a slider: they pull it, tap on it, scroll the page across it, and two of them pull two at once.
import { expect, type Locator, test } from "playwright/test";
import { runApp } from "./run-app";
import { knobOf, placeOn, type Point, slider } from "./slider";
import { always, button, expectKnob, heard, LOUD, says, set, type Shown } from "./slider-room";
import { nothingFor, quiet } from "./waits";

test.use({ viewport: { width: 400, height: 600 }, hasTouch: true });

type Finger = (does: "cancel" | "down" | "move" | "up", where: Point) => Promise<void>;
/** No test can move a finger in every browser. So these are the events of one, and the first finger of a hand has another number than all others. */
const fingerOn =
  (what: Locator, pointerId = 7): Finger =>
  (does, { x, y }) =>
    what.evaluate(
      (one, [type, more]) => {
        // No browser knows a hand that only a script has.
        one.setPointerCapture = (): void => undefined;
        one.dispatchEvent(new PointerEvent(type, { ...more, pointerType: "touch", bubbles: true }));
      },
      [
        `pointer${does}`,
        { pointerId, isPrimary: pointerId === 7, clientX: x, clientY: y },
      ] as const,
    );
/** A browser can move the knob below a finger as well, and then it says so. */
const browserMoves = (what: Locator, value: string): Promise<void> =>
  what.evaluate((one: HTMLInputElement, to) => {
    one.value = to;
    one.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }, value);

always("a finger pulls to the side, and one that taps is enough", async (page) => {
  const loud = slider(page, LOUD);
  const { x, y } = await placeOn(loud, 0.8);
  await page.touchscreen.tap(x, y);
  await expect.poll(() => heard(page)).toEqual(["moved 80", "loud 80", "over at 80"]);
  await expectKnob(loud, "0.8", "80");
  const speed = slider(page, "Speed");
  const middle = await placeOn(speed, 0.5);
  await page.touchscreen.tap(middle.x, middle.y);
  await expect.poll(() => heard(page)).toEqual(["speed at 50", "speed 50", "speed over at 50"]);
  await expectKnob(speed, "0.5", "50");
});

always(
  "a finger can still begin to scroll, so nothing moves below it before that is clear",
  async (page) => {
    const loud = slider(page, LOUD);
    const [start, end] = [await placeOn(loud, 0.8), await placeOn(loud, 0.9)];
    const finger = fingerOn(loud);
    await finger("down", start);
    await finger("move", { x: start.x + 2, y: start.y - 9 });
    await expectKnob(loud, "0.3", "30");
    // The browser scrolls the page with it from here on.
    await finger("cancel", start);
    expect(await heard(page)).toEqual([]);
    await expectKnob(loud, "0.3", "30");
    // It belongs to nobody any more, so one sees what code says.
    await set(page, { loud: 55 });
    await expectKnob(loud, "0.55", "55");
    // One that trembles a bit has only tapped there.
    await finger("down", start);
    await finger("move", { x: start.x + 1, y: start.y + 2 });
    await finger("up", { x: start.x + 1, y: start.y + 2 });
    expect(await heard(page)).toEqual(["moved 80", "loud 80", "over at 80"]);
    // And one that goes to the side pulls, wherever it goes after that.
    await finger("down", start);
    await finger("move", { x: end.x, y: end.y + 3 });
    await finger("move", { x: end.x, y: end.y + 80 });
    expect(await heard(page)).toEqual(["moved 90"]);
    await finger("up", { x: end.x, y: end.y + 80 });
    expect(await heard(page)).toEqual(["loud 90", "over at 90"]);
    // It can also go a bit to the side, and then the browser scrolls the page with it all the same.
    const speed = slider(page, "Speed");
    const other = fingerOn(speed);
    await other("down", await placeOn(speed, 0.5));
    await other("move", await placeOn(speed, 0.6));
    await says(page, "60 km/h");
    await other("cancel", await placeOn(speed, 0.6));
    expect(await heard(page)).toEqual(["speed at 60", "speed over at null"]);
    await expect.poll(() => knobOf(speed)).toBe("none");
    await says(page, "no km/h");
  },
);

always("two fingers pull two knobs at once, and each of them chooses once", async (page) => {
  const [loud, speed] = [slider(page, LOUD), slider(page, "Speed")];
  const [one, other] = [fingerOn(loud), fingerOn(speed, 8)];
  await one("down", await placeOn(loud, 0.3));
  await other("down", await placeOn(speed, 0.2));
  await one("move", await placeOn(loud, 0.4));
  await other("move", await placeOn(speed, 0.3));
  await browserMoves(speed, "31");
  await other("move", await placeOn(speed, 0.6));
  await expectKnob(loud, "0.4", "40");
  await expectKnob(speed, "0.6", "60");
  expect(await heard(page)).toEqual(["moved 40", "speed at 30", "speed at 60"]);
  // Both stay in their hands, whatever comes in.
  await set(page, { loud: 10, speed: 10 });
  await expectKnob(loud, "0.4", "40");
  await expectKnob(speed, "0.6", "60");
  await other("up", await placeOn(speed, 0.6));
  expect(await heard(page)).toEqual(["speed 60", "speed over at 60"]);
  await one("move", await placeOn(loud, 0.5));
  // One more finger on the same slider does nothing, whatever a browser makes of it.
  const third = fingerOn(loud, 9);
  await third("down", await placeOn(loud, 0.9));
  await browserMoves(loud, "90");
  await third("move", await placeOn(loud, 1));
  await third("up", await placeOn(loud, 1));
  await expectKnob(loud, "0.5", "50");
  await one("up", await placeOn(loud, 0.5));
  expect(await heard(page)).toEqual(["moved 50", "loud 50", "over at 50"]);
  await expectKnob(loud, "0.5", "50");
  await expectKnob(speed, "0.6", "60");
});

always("Escape takes both out of two hands, and one that is lost holds nothing", async (page) => {
  await set(page, { speed: 20 });
  const [loud, speed] = [slider(page, LOUD), slider(page, "Speed")];
  const [one, other] = [fingerOn(loud), fingerOn(speed, 8)];
  const pullBoth = async (): Promise<void> => {
    await one("down", await placeOn(loud, 0.3));
    await other("down", await placeOn(speed, 0.2));
    await one("move", await placeOn(loud, 0.8));
    await other("move", await placeOn(speed, 0.9));
    await expectKnob(loud, "0.8", "80");
    await expectKnob(speed, "0.9", "90");
  };
  await pullBoth();
  await page.keyboard.press("Escape");
  await expectKnob(loud, "0.3", "30");
  await expectKnob(speed, "0.2", "20");
  await one("up", await placeOn(loud, 0.8));
  await other("up", await placeOn(speed, 0.9));
  await nothingFor(page, 50);
  const way = ["moved 80", "speed at 90", "over at 30", "speed over at 20"];
  expect(await heard(page)).toEqual(way);
  // No browser says that these are up. But the next one is the first of a hand, so there are no others.
  await pullBoth();
  await fingerOn(button(page, "Ask"))("down", { x: 5, y: 5 });
  await expectKnob(loud, "0.3", "30");
  await expectKnob(speed, "0.2", "20");
  await set(page, { loud: 55, speed: 66 });
  await expectKnob(loud, "0.55", "55");
  await expectKnob(speed, "0.66", "66");
  await one("up", { x: 5, y: 5 });
  expect(await heard(page)).toEqual(way);
});

test("a browser that moves both knobs itself chooses nothing before two fingers are up", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test move a finger");
  await runApp(page, "slider-app.ts", [400, 600], false);
  const [loud, speed] = [slider(page, LOUD), slider(page, "Speed")];
  const hand = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...points: Point[]) =>
    hand.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(({ x, y }, id) => ({ x, y, id })),
    });
  await touch("touchStart", await placeOn(loud, 0.3));
  await touch("touchStart", await placeOn(loud, 0.3), await placeOn(speed, 0.2));
  for (const [first, second] of [
    [0.35, 0.3],
    [0.5, 0.5],
    [0.7, 0.8],
  ] as const) {
    await touch("touchMove", await placeOn(loud, first), await placeOn(speed, second));
  }
  await expectKnob(loud, "0.7", "70");
  await expectKnob(speed, "0.8", "80");
  const isChoice = (what: string): boolean => /^(loud|speed) \d/.test(what);
  expect((await heard(page)).filter(isChoice)).toEqual([]);
  await touch("touchEnd");
  // Nobody knows which of the two is up first.
  const all: string[] = [];
  const hearAll = async (): Promise<readonly string[]> => {
    all.push(...(await heard(page)));
    return [...all].sort();
  };
  await expect.poll(hearAll).toEqual(["loud 70", "over at 70", "speed 80", "speed over at 80"]);
  await expectKnob(loud, "0.7", "70");
  await expectKnob(speed, "0.8", "80");
});

test("a finger that goes up or down scrolls the page, and leaves a slider alone", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test move a finger");
  await runApp(page, "slider-app.ts", [400, 600], false);
  const light = slider(page, "Light of Lamp 3");
  const view = page.locator(".v");
  const hand = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0): Promise<unknown> =>
    hand.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  const { x, y } = await placeOn(light, 0.7);
  await touch("touchStart", x, y);
  for (const down of [5, 20, 40, 80, 120]) {
    await touch("touchMove", x + 2, y - down);
  }
  await touch("touchEnd");
  await expect.poll(() => view.evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(50);
  expect(await heard(page)).toEqual([]);
  await expectKnob(light, "0.2", "20");
  await page.evaluate(() => {
    const { set: change } = (window as unknown as Shown).app;
    change(({ lamps }) => ({ lamps: lamps.map(({ id }) => ({ id, light: 50 })) }));
  });
  await expectKnob(light, "0.5", "50");
  // To the side, it pulls the knob, and nothing scrolls.
  const other = slider(page, "Light of Lamp 6");
  await other.scrollIntoViewIfNeeded();
  await quiet(page);
  const before = await view.evaluate(({ scrollTop }) => scrollTop);
  const from = await placeOn(other, 0.5);
  await touch("touchStart", from.x, from.y);
  for (const share of [0.55, 0.6, 0.7, 0.8]) {
    const next = await placeOn(other, share);
    await touch("touchMove", next.x, next.y + 1);
  }
  await expectKnob(other, "0.8", "80");
  expect(await heard(page)).toEqual([]);
  await touch("touchEnd");
  expect(await heard(page)).toEqual(["Lamp 6 80"]);
  expect(await view.evaluate(({ scrollTop }) => scrollTop)).toBe(before);
});
