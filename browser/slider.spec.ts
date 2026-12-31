// What somebody does with a slider, and what code hears of it: with the mouse, a finger, and the keys.
import { expect, type Locator, type Page, test } from "playwright/test";
import { costs, countIn, rests } from "./counts";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import { knobOf, moveTo, placeOn, pull, slider } from "./slider";
import type { App, State } from "./slider-app";
import { focus, nothingFor, quiet } from "./waits";

type Shown = Window & { readonly app: App };
const LOUD = "Loudness";
test.use({ viewport: { width: 400, height: 600 }, hasTouch: true });

/** Runs a test twice: while the engine draws the page, and while the browser does. */
function always(name: string, run: (page: Page, browserName: string) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
      page,
      browserName,
    }) => {
      page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
      await runApp(page, "slider-app.ts", [400, 600], isPlain);
      await run(page, browserName);
    });
  }
}
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard());
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });

const expectKnob = async (what: Locator, at: string, value: string): Promise<void> => {
  await expect.poll(() => knobOf(what)).toBe(at);
  await expect(what).toHaveValue(value);
};

always("while somebody pulls the knob, code only hears where it is", async (page) => {
  const loud = slider(page, LOUD);
  await expectKnob(loud, "0.3", "30");
  await pull(page, loud, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55);
  expect(await heard(page)).toEqual(["moved 35", "moved 40", "moved 45", "moved 50", "moved 55"]);
  await expectKnob(loud, "0.55", "55");
  await expect(page.getByText("55…")).toBeVisible();
  // Also when the hand is far away from it, and beyond its end.
  await page.mouse.move(399, 590, { steps: 3 });
  expect((await heard(page)).at(-1)).toBe("moved 100");
  await page.mouse.up();
  expect(await heard(page)).toEqual(["loud 100"]);
  await expectKnob(loud, "1", "100");
  await expect(page.getByText("100", { exact: true })).toBeVisible();
  expect(await said(page)).toEqual([]);
});

always("a press on the line is enough, and one on the knob changes nothing", async (page) => {
  const loud = slider(page, LOUD);
  await pull(page, loud, 0.3);
  await page.mouse.up();
  expect(await heard(page)).toEqual([]);
  await pull(page, loud, 0.71);
  await page.mouse.up();
  expect(await heard(page)).toEqual(["moved 70", "loud 70"]);
  await expectKnob(loud, "0.7", "70");
  // Whoever comes back to where they have begun has chosen nothing.
  await pull(page, loud, 0.7, 0.8, 0.7);
  await page.mouse.up();
  expect(await heard(page)).toEqual(["moved 75", "moved 80", "moved 75", "moved 70"]);
  await expectKnob(loud, "0.7", "70");
  // The other buttons of a mouse do nothing, and neither does a press on its label.
  const { x, y } = await placeOn(loud, 0.2);
  await page.mouse.click(x, y, { button: "middle" });
  await page.getByText(LOUD).click();
  expect(await heard(page)).toEqual([]);
  await expect(loud).toBeFocused();
});

always("without a number there's no knob, until a press or a key brings it", async (page) => {
  const speed = slider(page, "Speed");
  await expect.poll(() => knobOf(speed)).toBe("none");
  // For a browser, that's where its own knob stands already. So it would say nothing.
  await pull(page, speed, 0.5);
  await page.mouse.up();
  expect(await heard(page)).toEqual(["speed 50"]);
  await expectKnob(speed, "0.5", "50");
  for (const [key, number] of [
    ["ArrowRight", 51],
    ["ArrowLeft", 49],
    ["Home", 0],
    ["End", 100],
  ] as const) {
    await set(page, { speed: null });
    await expect.poll(() => knobOf(speed)).toBe("none");
    await focus(speed);
    await page.keyboard.press(key);
    await expect.poll(() => heard(page)).toEqual([`speed ${number}`]);
    await expectKnob(speed, `${number / 100}`, `${number}`);
  }
  // Of only two numbers, the browser takes the second one as the middle. So for it, this key changes nothing.
  await set(page, { loud: null, most: 10, step: 10 });
  const loud = slider(page, LOUD);
  await focus(loud);
  await page.keyboard.press("End");
  await expect.poll(() => heard(page)).toEqual(["loud 10"]);
  await expectKnob(loud, "1", "10");
});

always("each key that moves the knob is a choice of its own", async (page) => {
  const loud = slider(page, LOUD);
  await focus(loud);
  for (const [key, number] of [
    ["ArrowRight", 35],
    ["ArrowUp", 40],
    ["ArrowLeft", 35],
    ["ArrowDown", 30],
    ["PageUp", 40],
    ["PageDown", 30],
    ["End", 100],
    ["Home", 0],
  ] as const) {
    await page.keyboard.press(key);
    await expect.poll(() => heard(page)).toEqual([`loud ${number}`]);
    await expectKnob(loud, `${number / 100}`, `${number}`);
    await expect(loud).toBeFocused();
  }
  // It's at its end already.
  await page.keyboard.press("ArrowLeft");
  await nothingFor(page, 100);
  expect(await heard(page)).toEqual([]);
});

always("in a list, neither its keys nor its presses are for the row or the list", async (page) => {
  const light = slider(page, "Light of Lamp 5");
  await light.scrollIntoViewIfNeeded();
  await focus(light);
  const view = page.locator(".v");
  const before = await view.evaluate(({ scrollTop }) => scrollTop);
  for (const [key, number] of [
    ["PageDown", 30],
    ["End", 100],
    ["Home", 0],
    ["ArrowUp", 1],
  ] as const) {
    await page.keyboard.press(key);
    await expect.poll(() => heard(page)).toEqual([`Lamp 5 ${number}`]);
  }
  await pull(page, light, 0.01, 0.5);
  await page.mouse.up();
  expect(await heard(page)).toEqual(["Lamp 5 50"]);
  expect(await view.evaluate(({ scrollTop }) => scrollTop)).toBe(before);
});

always("whoever doesn't take it over goes on showing what code says", async (page) => {
  await set(page, { does: "refuse" });
  const loud = slider(page, LOUD);
  await pull(page, loud, 0.3, 0.6);
  await expectKnob(loud, "0.6", "60");
  await page.mouse.up();
  expect((await heard(page)).at(-1)).toBe("loud 60");
  await expectKnob(loud, "0.3", "30");
  await focus(loud);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => heard(page)).toEqual(["loud 35"]);
  await expectKnob(loud, "0.3", "30");
  const speed = slider(page, "Speed");
  await pull(page, speed, 0.5);
  await page.mouse.up();
  await focus(speed);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => heard(page)).toEqual(["speed 50", "speed 51"]);
  await nothingFor(page, 100);
  expect(await heard(page)).toEqual([]);
  await expect.poll(() => knobOf(speed)).toBe("none");
});

always("what somebody pulls stays in their hand, whatever comes in", async (page) => {
  const loud = slider(page, LOUD);
  await pull(page, loud, 0.3, 0.6);
  await set(page, { loud: 10 });
  await expectKnob(loud, "0.6", "60");
  // Somebody changes the drawing, and even then it's still the same one.
  await set(page, { isChanged: true });
  await expect.poll(async () => (await loud.boundingBox())?.height).toBe(60);
  await moveTo(page, loud, 0.7, 2);
  await expectKnob(loud, "0.7", "70");
  await page.mouse.up();
  expect((await heard(page)).at(-1)).toBe("loud 70");
  await expectKnob(loud, "0.7", "70");
  // By now, this isn't where code has it any more. So it's a choice, although the knob has never moved.
  await pull(page, loud, 0.7);
  await set(page, { loud: 20 });
  await page.mouse.up();
  expect(await heard(page)).toEqual(["loud 70"]);
  await expectKnob(loud, "0.7", "70");
});

always("a row that goes elsewhere takes nothing out of anybody's hand", async (page) => {
  const light = slider(page, "Light of Lamp 3");
  await pull(page, light, 0.2, 0.4);
  const { y } = await placeOn(light, 0.4);
  await page.evaluate(() =>
    (window as unknown as Shown).app.set(({ lamps }) => {
      const [one, two, three, ...others] = lamps;
      return { lamps: [three, one, two, ...others].flatMap((lamp) => lamp ?? []) };
    }),
  );
  await expect(page.getByRole("listitem").first()).toContainText("Lamp 3");
  await expectKnob(light, "0.4", "40");
  // The hand is still where the row was, and there stands another one by now.
  const { x } = await placeOn(light, 0.7);
  await page.mouse.move(x, y, { steps: 4 });
  await expectKnob(light, "0.7", "70");
  await page.mouse.up();
  expect(await heard(page)).toEqual(["Lamp 3 70"]);
  await expectKnob(light, "0.7", "70");
});

always("nobody can pull what code turns off, not even while they do", async (page) => {
  const loud = slider(page, LOUD);
  await set(page, { does: "forget" });
  await expect(loud).toBeDisabled();
  await pull(page, loud, 0.3, 0.6);
  await page.mouse.up();
  await page.keyboard.press("ArrowRight");
  expect(await heard(page)).toEqual([]);
  await expectKnob(loud, "0.3", "30");
  await set(page, { does: "take", offAt: 50 });
  await expect(loud).toBeEnabled();
  await pull(page, loud, 0.3, 0.4, 0.5, 0.8);
  await expect(loud).toBeDisabled();
  await expectKnob(loud, "0.3", "30");
  // Whatever the hand does from here on is for nobody, also when it could pull again.
  await set(page, { does: "take", offAt: null });
  await expect(loud).toBeEnabled();
  await moveTo(page, loud, 0.9, 3);
  await page.mouse.up();
  await expectKnob(loud, "0.3", "30");
  const all = await heard(page);
  expect(all.slice(0, 4)).toEqual(["moved 35", "moved 40", "moved 45", "moved 50"]);
  expect(all.filter((one) => one.startsWith("loud"))).toEqual([]);
});

always("Escape takes back what somebody pulls, and closes nothing for that", async (page) => {
  await button(page, "Ask").click();
  const treble = slider(page, "Treble");
  await pull(page, treble, 0.5, 0.7);
  await expectKnob(treble, "0.7", "70");
  await page.keyboard.press("Escape");
  await expectKnob(treble, "0.5", "50");
  await moveTo(page, treble, 0.9, 3);
  await expectKnob(treble, "0.5", "50");
  await page.mouse.up();
  await nothingFor(page, 50);
  expect(await heard(page)).toEqual([]);
  // Nor does a hand that lets go beside the dialog.
  await pull(page, treble, 0.5, 0.6);
  await page.mouse.move(395, 5, { steps: 3 });
  await page.mouse.up();
  await expect(treble).toBeVisible();
  expect(await heard(page)).toEqual(["treble 100"]);
  await page.keyboard.press("Escape");
  await expect(treble).toBeHidden();
  expect(await heard(page)).toEqual(["closed"]);
  // Whoever hears of each number on the way hears of the way back as well.
  const loud = slider(page, LOUD);
  await pull(page, loud, 0.3, 0.4);
  await page.keyboard.press("Escape");
  expect(await heard(page)).toEqual(["moved 35", "moved 40", "moved 30"]);
  await expect(page.getByText("30…")).toBeVisible();
  await page.mouse.up();
  await expectKnob(loud, "0.3", "30");
  expect(await heard(page)).toEqual([]);
});

always("in a menu, the arrows are for the knob, and Tab leads on", async (page) => {
  await focus(button(page, "More"));
  await page.keyboard.press("Enter");
  const bass = slider(page, "Bass");
  await expect(bass).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => heard(page)).toEqual(["bass 49"]);
  await page.keyboard.press("End");
  await expect.poll(() => heard(page)).toEqual(["bass 100"]);
  await expect(bass).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Last")).toBeFocused();
});

always("whoever uses the keys goes on there after a server has thought", async (page) => {
  await set(page, { does: "wait" });
  const loud = slider(page, LOUD);
  await focus(loud);
  await page.keyboard.press("ArrowRight");
  await expect(loud).toBeDisabled();
  await page.evaluate(() => (window as unknown as Shown).app.answer());
  await expect(loud).toBeEnabled();
  await expect(loud).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => heard(page)).toEqual(["loud 35", "loud 40"]);
});

always("says what is wrong, to those who see it and to all others", async (page) => {
  const loud = slider(page, LOUD);
  await expect(loud).not.toHaveAttribute("aria-invalid");
  await set(page, { wrong: "Too loud for this hour." });
  await expect(page.getByText("Too loud for this hour.")).toBeVisible();
  await expect(loud).toHaveAttribute("aria-invalid", "true");
  await expect(loud).toHaveAccessibleDescription("Too loud for this hour.");
  await set(page, { wrong: false });
  await expect(loud).not.toHaveAttribute("aria-invalid");
});

always("other numbers come in while the page is open", async (page) => {
  const loud = slider(page, LOUD);
  await set(page, { least: -50, most: 50, step: 0.1, loud: 0 });
  await expectKnob(loud, "0.5", "0");
  await set(page, { loud: 12.3 });
  await expectKnob(loud, "0.623", "12.3");
  await focus(loud);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => heard(page)).toEqual(["loud 12.4"]);
  // It stands at the nearest one that a step leads to, and says that one as well.
  await set(page, { least: 0, most: 10, step: 4, loud: 7 });
  await expectKnob(loud, "0.8", "8");
  await set(page, { loud: 500 });
  await expectKnob(loud, "0.8", "8");
  // Whoever develops the page hears why.
  await expect.poll(() => said(page)).toHaveLength(2);
  const [step, most] = await said(page);
  expect(step).toContain("no step of 4 leads there from 0");
  expect(most).toContain("its `value` is more than its `most`, and that's 10");
});

test("one step of the knob is one picture, and between two of them, nothing is", async ({
  page,
}) => {
  await countIn(page);
  await runApp(page, "slider-app.ts", [400, 600], false);
  const loud = slider(page, LOUD);
  const { x, y } = await placeOn(loud, 0.3);
  await page.mouse.move(x, y);
  await rests(page);
  await costs(page, () => page.mouse.down(), { pictures: 1 });
  for (const step of [1, 2, 3, 4, 5]) {
    const next = await placeOn(loud, 0.3 + step * 0.05);
    await costs(page, () => page.mouse.move(next.x, next.y), { pictures: 1 });
    // Not far enough for another one.
    await costs(page, () => page.mouse.move(next.x + 3, next.y), { pictures: 0, frames: 0 });
  }
  await costs(page, () => page.mouse.up(), { pictures: 1 });
  expect((await heard(page)).at(-1)).toBe("loud 55");
});

always("a finger pulls to the side, and one that taps is enough", async (page) => {
  const loud = slider(page, LOUD);
  const { x, y } = await placeOn(loud, 0.8);
  await page.touchscreen.tap(x, y);
  await expect.poll(() => heard(page)).toEqual(["moved 80", "loud 80"]);
  await expectKnob(loud, "0.8", "80");
  const speed = slider(page, "Speed");
  const middle = await placeOn(speed, 0.5);
  await page.touchscreen.tap(middle.x, middle.y);
  await expect.poll(() => heard(page)).toEqual(["speed 50"]);
  await expectKnob(speed, "0.5", "50");
});

always(
  "a finger can still begin to scroll, so nothing moves below it before that is clear",
  async (page) => {
    // No test can move a finger in every browser. These are the events of one, and no browser knows a hand that only a script has.
    const loud = slider(page, LOUD);
    await page.evaluate(() => {
      HTMLElement.prototype.setPointerCapture = (): void => undefined;
    });
    const [start, end] = [await placeOn(loud, 0.8), await placeOn(loud, 0.9)];
    const touch = (type: string, x: number, y: number): Promise<void> =>
      loud.evaluate(
        (one, [name, clientX, clientY]) => {
          const how = { pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true };
          one.dispatchEvent(new PointerEvent(name, { ...how, clientX, clientY }));
        },
        [type, x, y] as const,
      );
    await touch("pointerdown", start.x, start.y);
    await touch("pointermove", start.x + 2, start.y - 9);
    await expectKnob(loud, "0.3", "30");
    // The browser scrolls the page with it from here on.
    await touch("pointercancel", start.x, start.y);
    expect(await heard(page)).toEqual([]);
    await expectKnob(loud, "0.3", "30");
    // It belongs to nobody any more, so one sees what code says.
    await set(page, { loud: 55 });
    await expectKnob(loud, "0.55", "55");
    // One that trembles a bit has only tapped there.
    await touch("pointerdown", start.x, start.y);
    await touch("pointermove", start.x + 1, start.y + 2);
    await touch("pointerup", start.x + 1, start.y + 2);
    expect(await heard(page)).toEqual(["moved 80", "loud 80"]);
    // And one that goes to the side pulls, wherever it goes after that.
    await touch("pointerdown", start.x, start.y);
    await touch("pointermove", end.x, end.y + 3);
    await touch("pointermove", end.x, end.y + 80);
    expect(await heard(page)).toEqual(["moved 90"]);
    await touch("pointerup", end.x, end.y + 80);
    expect(await heard(page)).toEqual(["loud 90"]);
  },
);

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

test("one never sees what a browser draws of it itself", async ({ page }) => {
  await runApp(page, "slider-app.ts", [400, 600], false);
  const loud = slider(page, LOUD);
  await page.getByText(LOUD).click();
  await expect(loud).toBeFocused();
  await quiet(page);
  const line = await loud.evaluateHandle((one) => one.nextElementSibling as HTMLElement);
  const box = await loud.boundingBox();
  const clip = box ?? { x: 0, y: 0, width: 0, height: 0 };
  const before = await photoOf(page, { clip });
  await loud.evaluate((one) => {
    one.style.visibility = "hidden";
  });
  await line.dispose();
  expect((await photoOf(page, { clip })).equals(before)).toBe(true);
});
