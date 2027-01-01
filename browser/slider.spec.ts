// What somebody does with a slider, and what code hears of it: with the mouse and the keys. Fingers have slider-fingers.spec.ts.
import { expect, test } from "playwright/test";
import { costs, countIn, rests } from "./counts";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import { knobOf, moveTo, placeOn, pull, slider } from "./slider";
import {
  always,
  button,
  expectKnob,
  heard,
  LOUD,
  said,
  says,
  set,
  type Shown,
} from "./slider-room";
import { focus, nothingFor, quiet } from "./waits";

test.use({ viewport: { width: 400, height: 600 } });

always("while somebody pulls the knob, code only hears where it is", async (page) => {
  const loud = slider(page, LOUD);
  await expectKnob(loud, "0.3", "30");
  await pull(page, loud, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55);
  expect(await heard(page)).toEqual(["moved 35", "moved 40", "moved 45", "moved 50", "moved 55"]);
  await expectKnob(loud, "0.55", "55");
  await says(page, "55 %");
  // Also when the hand is far away from it, and beyond its end.
  await page.mouse.move(399, 590, { steps: 3 });
  expect((await heard(page)).at(-1)).toBe("moved 100");
  await page.mouse.up();
  expect(await heard(page)).toEqual(["loud 100", "over at 100"]);
  await expectKnob(loud, "1", "100");
  await says(page, "100 %");
  expect(await said(page)).toEqual([]);
});

always("a press on the line is enough, and one on the knob changes nothing", async (page) => {
  const loud = slider(page, LOUD);
  await pull(page, loud, 0.3);
  await page.mouse.up();
  expect(await heard(page)).toEqual([]);
  await pull(page, loud, 0.71);
  await page.mouse.up();
  expect(await heard(page)).toEqual(["moved 70", "loud 70", "over at 70"]);
  await expectKnob(loud, "0.7", "70");
  // Whoever comes back to where they have begun has chosen nothing.
  await pull(page, loud, 0.7, 0.8, 0.7);
  await page.mouse.up();
  const way = ["moved 75", "moved 80", "moved 75", "moved 70", "over at 70"];
  expect(await heard(page)).toEqual(way);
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
  expect(await heard(page)).toEqual(["speed at 50", "speed 50", "speed over at 50"]);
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
  // A server can send something that is no number, and then there is no knob either.
  await set(page, { loud: Number.NaN });
  await expect.poll(() => knobOf(loud)).toBe("none");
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

always("a key right after a hand counts, however busy the browser is", async (page) => {
  // A browser that has much to do lets a key come before what somebody else wants to do a moment later. Here, both come in one go.
  const loud = slider(page, LOUD);
  const { x, y } = await placeOn(loud, 0.6);
  await loud.evaluate(
    (one: HTMLInputElement, at) => {
      one.setPointerCapture = (): void => undefined;
      const how = { pointerId: 1, isPrimary: true, bubbles: true, ...at };
      one.dispatchEvent(new PointerEvent("pointerdown", how));
      one.dispatchEvent(new PointerEvent("pointerup", how));
      // Firefox still says something about the hand then.
      one.value = "80";
      one.dispatchEvent(new InputEvent("input", { bubbles: true }));
      one.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      one.value = "65";
      one.dispatchEvent(new InputEvent("input", { bubbles: true }));
    },
    { clientX: x, clientY: y },
  );
  expect(await heard(page)).toEqual(["moved 60", "loud 60", "over at 60", "loud 65"]);
  await expectKnob(loud, "0.65", "65");
  // And so does the next hand. What the browser says about that one, it still counts by whole pixels.
  await loud.evaluate(
    (one: HTMLInputElement, at) => {
      const how = { pointerId: 1, isPrimary: true, bubbles: true, ...at };
      for (const type of ["pointerdown", "pointerup", "pointerdown"]) {
        one.dispatchEvent(new PointerEvent(type, how));
      }
      one.value = "80";
      one.dispatchEvent(new InputEvent("input", { bubbles: true }));
    },
    { clientX: x, clientY: y },
  );
  await expectKnob(loud, "0.6", "60");
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 })));
  expect(await heard(page)).toEqual(["moved 60", "loud 60", "over at 60"]);
  await expectKnob(loud, "0.6", "60");
});

always("a key that is for something else chooses nothing", async (page) => {
  // With Alt, an arrow leads back to the last page. No test can press that in each browser, and a browser does nothing for a key that only
  // a script has. So this is what one sees of it where it leaves the knob alone.
  const speed = slider(page, "Speed");
  type Held = Pick<KeyboardEventInit, "altKey" | "ctrlKey" | "key" | "metaKey">;
  const press = (more: Held): Promise<void> =>
    speed.evaluate((one, how) => {
      one.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, ...how }));
    }, more);
  for (const more of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { key: "Tab" }]) {
    await press(more);
  }
  await nothingFor(page, 50);
  expect(await heard(page)).toEqual([]);
  await expect.poll(() => knobOf(speed)).toBe("none");
  await press({});
  await expect.poll(() => heard(page)).toEqual(["speed 50"]);
  // Nor one that somebody else has used already, although they only hear of it after us.
  await set(page, { speed: null });
  await expect.poll(() => knobOf(speed)).toBe("none");
  await page.evaluate(() =>
    window.addEventListener("keydown", (event) => event.preventDefault(), { once: true }),
  );
  await focus(speed);
  await page.keyboard.press("End");
  await nothingFor(page, 50);
  expect(await heard(page)).toEqual([]);
  await expect.poll(() => knobOf(speed)).toBe("none");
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
  expect((await heard(page)).slice(-2)).toEqual(["loud 60", "over at 30"]);
  await expectKnob(loud, "0.3", "30");
  await says(page, "30 %");
  await focus(loud);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => heard(page)).toEqual(["loud 35"]);
  await expectKnob(loud, "0.3", "30");
  const speed = slider(page, "Speed");
  await pull(page, speed, 0.5);
  await page.mouse.up();
  await focus(speed);
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => heard(page))
    .toEqual(["speed at 50", "speed 50", "speed over at null", "speed 51"]);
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
  await set(page, { drawing: "higher" });
  await expect.poll(async () => (await loud.boundingBox())?.height).toBe(60);
  await expectKnob(loud, "0.6", "60");
  await moveTo(page, loud, 0.7, 2);
  await expectKnob(loud, "0.7", "70");
  await page.mouse.up();
  expect((await heard(page)).slice(-2)).toEqual(["loud 70", "over at 70"]);
  await expectKnob(loud, "0.7", "70");
  // By now, this isn't where code has it any more. So it's a choice, although the knob has never moved.
  await pull(page, loud, 0.7);
  await set(page, { loud: 20 });
  await page.mouse.up();
  expect(await heard(page)).toEqual(["loud 70"]);
  await expectKnob(loud, "0.7", "70");
});

always("a slider that becomes a field leaves nothing in there", async (page) => {
  const light = slider(page, "Light of Lamp 3");
  const field = page.getByRole("textbox", { name: "Light of Lamp 3", exact: true });
  await light.scrollIntoViewIfNeeded();
  await focus(light);
  await page.keyboard.press("ArrowRight");
  await expectKnob(light, "0.21", "21");
  await set(page, { drawing: "typed" });
  await expect(field).toHaveValue("");
  await set(page, { drawing: "first" });
  await expectKnob(light, "0.21", "21");
  // Somebody can also pull its knob at that moment. Then they hold nothing any more.
  await pull(page, light, 0.21, 0.6);
  await set(page, { drawing: "typed" });
  await expect(field).toHaveValue("");
  await page.mouse.up();
  await expect(field).toHaveValue("");
  expect(await heard(page)).toEqual(["Lamp 3 21"]);
  await set(page, { drawing: "first" });
  await expectKnob(light, "0.21", "21");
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
  await pull(page, loud, 0.3, 0.45);
  await moveTo(page, loud, 0.5);
  await expect(loud).toBeDisabled();
  await expectKnob(loud, "0.3", "30");
  // Code hears of that at once, and not only when the hand goes on.
  const way = ["moved 35", "moved 40", "moved 45", "moved 50", "over at 30"];
  expect(await heard(page)).toEqual(way);
  await says(page, "30 %");
  await moveTo(page, loud, 0.8, 4);
  // Whatever the hand does from here on is for nobody, also when it could pull again.
  await set(page, { does: "take", offAt: null });
  await expect(loud).toBeEnabled();
  await moveTo(page, loud, 0.9, 3);
  await page.mouse.up();
  await expectKnob(loud, "0.3", "30");
  expect(await heard(page)).toEqual([]);
});

always("code hears when nothing comes of a pull, whatever the reason", async (page) => {
  const [loud, speed] = [slider(page, LOUD), slider(page, "Speed")];
  // There was no number before, so there is none to go back to.
  await says(page, "no km/h");
  await pull(page, speed, 0.5);
  await says(page, "50 km/h");
  await page.keyboard.press("Escape");
  expect(await heard(page)).toEqual(["speed at 50", "speed over at null"]);
  await expect.poll(() => knobOf(speed)).toBe("none");
  await says(page, "no km/h");
  await page.mouse.up();
  // Code says another one meanwhile, and that isn't even on the page when somebody takes it back.
  await pull(page, loud, 0.3, 0.6);
  await says(page, "60 %");
  const right = await page.getByText("60 %", { exact: true }).evaluate((words) => {
    (window as unknown as Shown).app.set(() => ({ loud: 10 }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    return words.textContent;
  });
  // All of that is right before the key is over.
  expect(right).toBe("10 %");
  await expectKnob(loud, "0.1", "10");
  await says(page, "10 %");
  await page.mouse.up();
  expect((await heard(page)).slice(-2)).toEqual(["moved 60", "over at 10"]);
  // Somebody brings it back to where it was. And only after that, code says another one.
  await pull(page, loud, 0.1, 0.6, 0.1);
  await page.mouse.up();
  const all = await heard(page);
  expect(all.slice(-2)).toEqual(["moved 10", "over at 10"]);
  expect(all.filter((one) => one.startsWith("loud"))).toEqual([]);
  await set(page, { loud: 80 });
  await expectKnob(loud, "0.8", "80");
  await says(page, "80 %");
  // And there's no such slider any more when the hand goes on. By then, code says nothing about it.
  await button(page, "Ask").click();
  const treble = slider(page, "Treble");
  await pull(page, treble, 0.5, 0.7);
  await set(page, { open: null });
  await expect(treble).toBeHidden();
  expect((await heard(page)).at(-1)).toBe("treble at 70");
  await page.mouse.move(200, 590, { steps: 2 });
  expect(await heard(page)).toEqual(["treble over"]);
  await page.mouse.up();
  expect(await heard(page)).toEqual([]);
});

always(
  "code hears after a choice as well that the pull is over, also when that takes the slider away",
  async (page) => {
    const loud = slider(page, LOUD);
    await pull(page, loud, 0.3, 0.6);
    await page.mouse.up();
    expect((await heard(page)).slice(-3)).toEqual(["moved 60", "loud 60", "over at 60"]);
    // It has forgotten where the knob was, so it says whatever comes in later.
    await set(page, { loud: 20 });
    await says(page, "20 %");
    // Nobody can choose any more, right from the choice on.
    await set(page, { does: "wait" });
    await pull(page, loud, 0.2, 0.4);
    await page.mouse.up();
    expect((await heard(page)).slice(-3)).toEqual(["moved 40", "loud 40", "over at 40"]);
    await expect(loud).toBeDisabled();
    // And here, the slider goes away with the choice.
    await set(page, { does: "close" });
    await button(page, "Ask").click();
    const treble = slider(page, "Treble");
    await pull(page, treble, 0.5, 0.7);
    await page.mouse.up();
    await expect(treble).toBeHidden();
    expect((await heard(page)).slice(-3)).toEqual(["treble at 70", "treble 70", "treble over"]);
  },
);

test("a choice that code fails at ends the pull as well, and one sees again what code says", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await runApp(page, "slider-app.ts", [400, 600], false);
  await set(page, { does: "fail" });
  const loud = slider(page, LOUD);
  await pull(page, loud, 0.3, 0.6);
  await page.mouse.up();
  expect((await heard(page)).slice(-2)).toEqual(["loud 60", "over at 30"]);
  await expectKnob(loud, "0.3", "30");
  await says(page, "30 %");
  await expect.poll(() => errors).toEqual(["Nobody can store that"]);
});

always("Escape takes back what somebody pulls, and closes nothing for that", async (page) => {
  await button(page, "Ask").click();
  const treble = slider(page, "Treble");
  await pull(page, treble, 0.5, 0.7);
  await expectKnob(treble, "0.7", "70");
  await page.keyboard.press("Escape");
  await expectKnob(treble, "0.5", "50");
  expect((await heard(page)).slice(-2)).toEqual(["treble at 70", "treble over"]);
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
  expect((await heard(page)).slice(-3)).toEqual(["treble at 100", "treble 100", "treble over"]);
  await page.keyboard.press("Escape");
  await expect(treble).toBeHidden();
  expect(await heard(page)).toEqual(["closed"]);
  // Whoever hears of each number on the way hears as well when none of them counts.
  const loud = slider(page, LOUD);
  await pull(page, loud, 0.3, 0.4);
  await page.keyboard.press("Escape");
  expect(await heard(page)).toEqual(["moved 35", "moved 40", "over at 30"]);
  await says(page, "30 %");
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
  expect((await heard(page)).slice(-2)).toEqual(["loud 55", "over at 55"]);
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
