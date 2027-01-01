// Somebody pulls a knob before the script of its page is there. One sees it go along, and code hears of it as soon as it can. And the first
// page with a slider can also be a later one of the app.
import { expect, type Locator } from "playwright/test";
import { atEachSize, PHONE, test } from "./first";
import { knobOf, moveTo, placeOn, pull, slider } from "./slider";
import { focus } from "./waits";

test.use({ viewport: PHONE, hasTouch: true });

atEachSize((before) => {
  test("a knob goes along before the script, and code hears of it once", async ({ page, slow }) => {
    const [salt, heat] = [slider(page, "How much salt"), slider(page, "Heat")];
    await before(slow, "/taste", async () => {
      expect([await knobOf(salt), await knobOf(heat)]).toEqual(["0.3", "none"]);
      await pull(page, salt, 0.3, 0.5, 0.7);
      await page.mouse.up();
      await focus(heat);
      await page.keyboard.press("ArrowRight");
      // On a slider, this one does nothing.
      await page.keyboard.press("Enter");
      expect([await knobOf(salt), await knobOf(heat)]).toEqual(["0.7", "0.51"]);
    });
    await expect(slow.text("70, 51, told 2 times")).toBeVisible();
    expect([await knobOf(salt), await knobOf(heat)]).toEqual(["0.7", "0.51"]);
    await expect(heat).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(slow.text("70, 52, told 3 times")).toBeVisible();
  });
  test("a slider in a row that is another one by now gets nothing of that", async ({
    page,
    slow,
  }) => {
    const spoons = (day: string): Locator => slider(page, day);
    await before(slow, "/taste", async () => {
      await pull(page, spoons("Monday"), 0.8);
      await page.mouse.up();
      expect(await knobOf(spoons("Monday"))).toBe("0.8");
    });
    await expect.poll(() => knobOf(spoons("Tuesday"))).toBe("0.2");
    await expect(spoons("Tuesday")).toHaveValue("2");
    await expect(slow.text("30, nothing, told 0 times")).toBeVisible();
    // Nor when they still hold it, and only let go after that.
    await before(slow, "/taste", async () => {
      await pull(page, spoons("Monday"), 0.8);
    });
    await expect.poll(() => knobOf(spoons("Tuesday"))).toBe("0.2");
    await moveTo(page, spoons("Tuesday"), 0.6, 3);
    await page.mouse.up();
    await expect.poll(() => knobOf(spoons("Tuesday"))).toBe("0.2");
    await expect(slow.text("30, nothing, told 0 times")).toBeVisible();
    // Their next hand is for what stands there now.
    await pull(page, spoons("Tuesday"), 0.2, 0.5);
    await page.mouse.up();
    await expect(slow.text("30, nothing, told 1 times")).toBeVisible();
    expect(await knobOf(spoons("Tuesday"))).toBe("0.5");
  });
});
test("whoever still holds a knob when the script comes goes on with it", async ({ page, slow }) => {
  const salt = slider(page, "How much salt");
  await slow.open("/taste");
  await pull(page, salt, 0.3, 0.5);
  await slow.run();
  // Nobody has let go of it yet, so nobody has chosen anything.
  await expect(slow.text("30, nothing, told 0 times")).toBeVisible();
  expect(await knobOf(salt)).toBe("0.5");
  await moveTo(page, salt, 0.8, 3);
  expect(await knobOf(salt)).toBe("0.8");
  await page.mouse.up();
  await expect(slow.text("80, nothing, told 1 times")).toBeVisible();
  // Also when their hand rests from then on.
  await slow.open("/taste");
  await pull(page, salt, 0.3, 0.5);
  await slow.run();
  await page.mouse.up();
  await expect(slow.text("50, nothing, told 1 times")).toBeVisible();
  expect(slow.reader.mistakes).toEqual([]);
});
test("a finger that scrolls before the script pulls nothing", async ({
  page,
  slow,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome lets a test move a finger");
  await slow.open("/taste");
  const much = slider(page, "Tuesday");
  const { x, y } = await placeOn(much, 0.9);
  const hand = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", up = 0): Promise<unknown> =>
    hand.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y: y - up }],
    });
  await touch("touchStart");
  for (const up of [5, 20, 40, 60, 80]) {
    await touch("touchMove", up);
  }
  await touch("touchEnd");
  const view = page.getByRole("group", { name: "Days" });
  await expect.poll(() => view.evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(20);
  await slow.run();
  await expect.poll(() => knobOf(much)).toBe("0.2");
  await expect(slow.text("30, nothing, told 0 times")).toBeVisible();
  expect(slow.reader.mistakes).toEqual([]);
});
test("a knob that has gone below such a finger goes back to where it was", async ({
  page,
  slow,
}) => {
  await slow.open("/taste");
  const [salt, heat] = [slider(page, "How much salt"), slider(page, "Heat")];
  // Some browsers bring it there before they know whether the finger only scrolls. No test can move one in these.
  const scrollFrom = (what: Locator, to: string): Promise<string> =>
    what.evaluate((one: HTMLInputElement, next) => {
      const how = { pointerType: "touch", isPrimary: true, bubbles: true };
      one.dispatchEvent(new PointerEvent("pointerdown", how));
      one.value = next;
      one.dispatchEvent(new InputEvent("input", { bubbles: true }));
      const below = (one.nextElementSibling as HTMLElement).style.getPropertyValue("--at");
      one.dispatchEvent(new PointerEvent("pointercancel", how));
      return below;
    }, to);
  expect([await scrollFrom(salt, "90"), await knobOf(salt)]).toEqual(["0.9", "0.3"]);
  expect([await scrollFrom(heat, "90"), await knobOf(heat)]).toEqual(["0.9", "none"]);
  await slow.run();
  await expect(slow.text("30, nothing, told 0 times")).toBeVisible();
  expect([await knobOf(salt), await knobOf(heat)]).toEqual(["0.3", "none"]);
  // What somebody has chosen before that stays chosen.
  await slow.open("/taste");
  await pull(page, salt, 0.3, 0.6);
  await page.mouse.up();
  await focus(heat);
  await page.keyboard.press("ArrowRight");
  expect([await scrollFrom(salt, "90"), await knobOf(salt)]).toEqual(["0.9", "0.6"]);
  expect([await scrollFrom(heat, "90"), await knobOf(heat)]).toEqual(["0.9", "0.51"]);
  await slow.run();
  await expect(slow.text("60, 51, told 2 times")).toBeVisible();
  expect([await knobOf(salt), await knobOf(heat)]).toEqual(["0.6", "0.51"]);
  expect(slow.reader.mistakes).toEqual([]);
});
test("the first page with a slider can come later, and that works as well", async ({
  page,
  slow,
}) => {
  // This one runs before anybody has loaded the page with the sliders.
  await slow.open("/cook/ada", /taste/);
  await expect(page.locator("canvas").first()).toBeVisible();
  await slow.reader.link("Season it").click();
  slow.letGo();
  const salt = slider(page, "How much salt");
  await pull(page, salt, 0.3, 0.6);
  await page.mouse.up();
  await expect(slow.text("60, nothing, told 1 times")).toBeVisible();
  expect(slow.reader.mistakes).toEqual([]);
});
