// Somebody who can't see a scene has its things as buttons. While others come and go and get new numbers, they stay at theirs: the
// focus doesn't move, and Enter presses what they have heard last.
import { expect, type Page, test } from "playwright/test";
import type { Tower } from "@fitzzero/quickdraw-ui/scene";
import { city, go, openScene, pointed, pressed, set, type Shown, SIZE } from "./scene";
import { drawn } from "./talk";

test.use({ viewport: SIZE, colorScheme: "dark" });

const KINDS = ["words", "photos", "calls"] as const;
const boatOf = (nth: number, high = 1 + (nth % 4)): Tower => ({
  ...{ id: `t${nth}`, name: `Boat ${nth}`, says: `Boat ${nth}, ${high} kilowatts` },
  ...{ on: nth < 7 ? "pier" : "hall", kind: KINDS[nth % 3], floor: 1.5, high },
});
const TEN = Array.from({ length: 10 }, (_, nth) => boatOf(nth));
const without = (all: readonly Tower[], nth: number): readonly Tower[] =>
  all.filter(({ id }) => id !== `t${nth}`);
type Counting = Window & { moves: number };

/** Gives the scene these things. Says what has the focus then, and how often it has gone somewhere for that. */
async function give(
  page: Page,
  things: readonly Tower[],
): Promise<{ readonly at: string; readonly moves: number }> {
  await page.evaluate(() => Object.assign(window, { moves: 0 }));
  await set(page, { things });
  await drawn(page);
  return page.evaluate(() => ({
    at: document.activeElement?.textContent ?? "",
    moves: (window as unknown as Counting).moves,
  }));
}
async function open(page: Page, isPlain: boolean): Promise<void> {
  await openScene(page, { things: TEN }, { isPlain });
  await page.evaluate(() => {
    const count = (): unknown =>
      Object.assign(window, { moves: ((window as unknown as Counting).moves ?? 0) + 1 });
    document.addEventListener("focusin", count);
    document.addEventListener("focusout", count);
  });
  await city(page).getByRole("button", { name: "Boat 5, 2 kilowatts" }).focus();
  expect(await pointed(page)).toBe("t5");
}
const enter = async (page: Page): Promise<readonly string[]> => {
  await page.keyboard.press("Enter");
  return pressed(page);
};

for (const isPlain of [false, true]) {
  test(`whoever is at a thing stays there while others come and go${isPlain ? ", without the engine" : ""}`, async ({
    page,
  }) => {
    await open(page, isPlain);
    const [same, theirs] = [{ at: "Boat 5, 2 kilowatts", moves: 0 }, ["t5"]];
    // One before it goes, one comes there, and all of them stand in another order.
    let things = without(TEN, 2);
    expect(await give(page, things)).toEqual(same);
    expect(await enter(page)).toEqual(theirs);
    things = [boatOf(12), ...things];
    expect(await give(page, things)).toEqual(same);
    expect(await enter(page)).toEqual(theirs);
    // Others get new numbers, five times.
    for (let turn = 1; turn <= 5; turn++) {
      things = things.map((one) => (one.id === "t5" ? one : { ...boatOf(8, turn), ...one }));
      things = things.map((one) => (one.id === "t3" ? { ...boatOf(3, turn) } : one));
      expect(await give(page, things)).toEqual(same);
    }
    expect(await enter(page)).toEqual(theirs);
    // Its own number is another one, and so are its words.
    things = things.map((one) => (one.id === "t5" ? boatOf(5, 7) : one));
    expect(await give(page, things)).toEqual({ at: "Boat 5, 7 kilowatts", moves: 0 });
    // It goes to the other plot. That's another list, and not every browser can bring it there with the focus.
    things = things.map((one) => (one.id === "t5" ? { ...one, on: "hall" } : one));
    expect((await give(page, things)).at).toBe("Boat 5, 7 kilowatts");
    expect(await enter(page)).toEqual(theirs);
    expect(await pointed(page)).toBe("t5");
  });

  test(`a thing that goes to an empty plot is there once${isPlain ? ", without the engine" : ""}`, async ({
    page,
  }) => {
    await open(page, isPlain);
    const lists = (): Promise<readonly string[]> =>
      city(page)
        .locator("ul")
        .evaluateAll((all) =>
          all.map(
            (one) =>
              `${one.getAttribute("aria-label")}: ${one.querySelectorAll("button").length} of them`,
          ),
        );
    const onPier = TEN.map((one) => ({ ...one, on: "pier" }));
    await give(page, onPier);
    expect(await lists()).toEqual(["Pier: 10 of them"]);
    const next = onPier.map((one) => (one.id === "t5" ? { ...one, on: "hall" } : one));
    expect((await give(page, next)).at).toBe("Boat 5, 2 kilowatts");
    expect(await lists()).toEqual(["Pier: 9 of them", "Hall: 1 of them"]);
    expect(await enter(page)).toEqual(["t5"]);
    await give(page, onPier);
    expect(await lists()).toEqual(["Pier: 10 of them"]);
  });

  test(`when their own thing goes, no key presses another one${isPlain ? ", without the engine" : ""}`, async ({
    page,
  }) => {
    await open(page, isPlain);
    await give(page, without(TEN, 5));
    await expect(city(page)).toBeFocused();
    expect(await pointed(page)).toBeUndefined();
    expect(await enter(page)).toEqual([]);
    // From there, the arrows go on.
    await page.keyboard.press("ArrowRight");
    const next = await pointed(page);
    expect(next).toBeDefined();
    expect(await enter(page)).toEqual([next]);
    // All of them are gone, and then there are some again.
    await give(page, []);
    await expect(city(page)).toBeFocused();
    await give(page, TEN);
    await expect(city(page)).toBeFocused();
    await go(page, { page: "Power" });
    await expect(city(page)).toHaveCount(0);
  });
}

test("when the page is over, neither the keys nor its buttons call anybody", async ({ page }) => {
  await open(page, false);
  const count = (): Promise<number> =>
    page.evaluate(() => (window as unknown as Shown).app.pointed.length);
  const before = await count();
  /** Which ways a finger still scrolls the page. The element belongs to the app. */
  const ways = (): Promise<string> =>
    page.locator("#app").evaluate((one: HTMLElement) => one.style.touchAction);
  expect(await ways()).toBe("pan-y pinch-zoom");
  await page.evaluate(() => (window as unknown as Shown).app.playing.close());
  expect(await ways()).toBe("");
  const boat = city(page).getByRole("button", { name: "Boat 5, 2 kilowatts" });
  await boat.focus();
  for (const key of ["ArrowRight", "Shift+ArrowLeft", "f", "Enter"]) {
    await page.keyboard.press(key);
  }
  await boat.dispatchEvent("click");
  await page.mouse.move(500, 300);
  await page.mouse.click(500, 400);
  expect(await pressed(page)).toEqual([]);
  expect(await count()).toBe(before);
});
