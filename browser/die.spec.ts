// The die in the corner turns the board: by a press on one of its four faces, by a key, and by pulling it. Whoever looks
// from the side sees everything somewhere else, and a press there still means what they see.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";
import { DESK, expectSide, FACES, PAGE, type Point, press, SIDES, spotOf } from "./die";
import { edit, named, option } from "./editor";
import { findColor } from "./pictures";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

test("each face of the die is a view, and so is its key", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  const [kept, before] = [await board.kept(), await board.where("Page")];
  await expectSide(board, "front");
  for (const face of FACES) {
    await press(board, face);
    await expectSide(board, SIDES[face]);
    // Its tip is the front. And so is the face from which one looks already.
    await press(board, "tip");
    await expectSide(board, "front");
    await press(board, face);
    await press(board, face);
    await expectSide(board, "front");
    // Above the letters, and on a number block.
    for (const key of [`Digit${face}`, `Shift+Numpad${face}`]) {
      await page.keyboard.press(key);
      await expectSide(board, SIDES[face]);
      const there = await board.where("Page");
      // Somebody can hold it down.
      await page.keyboard.press(key);
      expect(await board.where("Page")).toEqual(there);
      await page.keyboard.press(key.replace(String(face), "1"));
      await expectSide(board, "front");
    }
  }
  // From one side right to the next, and the way back ends exactly where it began.
  for (const face of [2, 4, 3, 2] as const) {
    await press(board, face);
    await expectSide(board, SIDES[face]);
  }
  await board.button("2D").click();
  await expectSide(board, "front");
  expect(await board.where("Page")).toEqual(before);
  // The side from which somebody has looked last.
  await board.button("3D").click();
  await expectSide(board, "left");
  await page.keyboard.press("1");
  expect(await board.where("Page")).toEqual(before);
  // Whoever looks around draws nothing.
  expect(await board.kept()).toEqual(kept);
  await page.keyboard.press("?");
  const line = board.part("all-keys").locator("dt", { hasText: /^1234$/ });
  await expect(line.locator("kbd")).toHaveText(["1", "2", "3", "4"]);
  expect(board.errors).toEqual([]);
});

test("whoever pulls the die turns the board, and it clicks into the nearest face", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const before = await board.where("Page");
  await page.keyboard.press("2");
  const left = await board.where("Page");
  await page.keyboard.press("1");
  const from = await spotOf(board, "tip");
  const pull = async (across: number, down: number): Promise<void> => {
    await board.down(from);
    await board.move(from, [from[0] + across, from[1] + down]);
  };
  await pull(30, -20);
  // It turns along with the hand, and isn't there yet.
  await expectSide(board, "left");
  expect((await board.where("Page")).wide).toBeGreaterThan(left.wide + 10);
  await board.up();
  expect(await board.where("Page")).toEqual(left);
  // From there to the table, all in one pull.
  await pull(-40, 90);
  await board.up();
  await expectSide(board, "table");
  // Further than it goes, and not far enough for another face.
  await pull(0, 60);
  await board.up();
  await expectSide(board, "table");
  await pull(12, -20);
  await board.up();
  await expectSide(board, "table");
  await pull(0, -70);
  await board.up();
  await expectSide(board, "front");
  expect(await board.where("Page")).toEqual(before);
  // Another button of the mouse opens a menu, and turns nothing.
  await page.mouse.move(...from);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(from[0] - 30, from[1] - 20);
  await expectSide(board, "front");
  await page.mouse.up({ button: "right" });
  await page.mouse.click(...(await spotOf(board, 2)), { button: "right" });
  await expectSide(board, "front");
  expect(board.errors).toEqual([]);
});

type Found = Awaited<ReturnType<typeof findColor>>;
/** Where the board itself has a color, without the bars, the inks and all else that lies over it. */
async function seenAs(page: Page, color: string): Promise<Found> {
  const picture = await page.screenshot({
    style: ".bar, .die, .corner, .tip, .say, #inks { visibility: hidden !important }",
  });
  return findColor(page, picture, color);
}
/** Where one sees the only button of the board. By day, its face is all that is as white as that. */
const seenButton = (page: Page): Promise<Found> => seenAs(page, "#ffffff");
test("a press from the side selects what one sees there, down to the side of a slab", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const board = await Board.with(page, PAGE);
  const flat = await seenButton(page);
  const [across, down] = [flat.x + flat.wide / 2, flat.y + flat.high / 2];
  for (const face of FACES) {
    await page.keyboard.press(String(face));
    await board.rest();
    const seen = await seenButton(page);
    expect(seen.count).toBeGreaterThan(300);
    const at: Point = [seen.x + seen.wide / 2, seen.y + seen.high / 2];
    // It's somewhere else than from the front, and the page knows where that is.
    expect(Math.hypot(at[0] - across, at[1] - down)).toBeGreaterThan(20);
    const { x, y, wide, high } = await board.where("Page.Foot.Save");
    expect(Math.hypot(x + wide / 2 - at[0], y + high / 2 - at[1])).toBeLessThan(2);
    // It has a dark edge and round corners, so there is a bit less white.
    expect(Math.min(wide - seen.wide, high - seen.high)).toBeGreaterThan(0);
    expect(Math.max(wide - seen.wide, high - seen.high)).toBeLessThan(8);
    await board.press(at);
    await expect(board.button("Words: Save")).toBeVisible();
    // One sees the sides that are nearer: that at the left, that at the right, and on a table the one below.
    await page.keyboard.press("Escape");
    await expect(board.button("Name: Foot")).toBeVisible();
    const beside: Point =
      face === 4
        ? [at[0], seen.y + seen.high + 4]
        : [face === 2 ? seen.x - 3 : seen.x + seen.wide + 3, at[1]];
    await board.press(beside);
    await expect(board.button("Words: Save"), `beside it from ${face}`).toBeVisible();
    // And where it was from the front, there is something else.
    await board.press([across, down]);
    await expect(board.button("Words: Save")).toBeHidden();
    await page.keyboard.press("1");
  }
  expect(board.errors).toEqual([]);
});

test("the words for the states of a box stand on its edge, and on a table they would be in the way", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const text = `Page: screen, 390 x 844
  Head: 90 high
  List: rest
    Row: 90 high, only in filled, many
    Hint: 90 high, only in empty
`;
  const board = await Board.with(page, text);
  // The state that the list shows is filled with the ink of one's own hand, and nothing else on the board is.
  const seenState = (): Promise<Found> => seenAs(page, "#17181b");
  for (const face of [1, 2, 3]) {
    await page.keyboard.press(String(face));
    await board.rest();
    const [seen, { x, y, wide, high }] = [
      await seenState(),
      await board.where("Page.List: filled"),
    ];
    expect(seen.count, `from ${face}`).toBeGreaterThan(40);
    const [across, down] = [seen.x + seen.wide / 2, seen.y + seen.high / 2];
    expect(Math.hypot(x + wide / 2 - across, y + high / 2 - down), `from ${face}`).toBeLessThan(2);
  }
  await page.keyboard.press("4");
  await board.rest();
  expect((await seenState()).count).toBe(0);
  expect(board.errors).toEqual([]);
});

test("from the side, a hand pushes the board or turns it, and never draws", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  const kept = await board.kept();
  await page.keyboard.press("2");
  await board.choose("Hand");
  const from = await board.spot("Page");
  await board.pull(from, [from[0] + 90, from[1] - 60]);
  // What lies below the hand goes along with it.
  const to = await board.spot("Page");
  expect(Math.hypot(to[0] - from[0] - 90, to[1] - from[1] + 60)).toBeLessThan(12);
  await page.mouse.wheel(90, -60);
  await board.rest();
  const back = await board.spot("Page");
  expect(Math.hypot(back[0] - from[0], back[1] - from[1])).toBeLessThan(12);
  await expectSide(board, "left");
  // With "Select", a pull on the board does what one on the die does, also right on a box.
  await board.choose("Select");
  const box = await board.spot("Page.Halves.Left");
  await board.pull(box, [box[0] - 280, box[1]]);
  await expectSide(board, "right");
  // It never rests in between, not even when somebody thinks better of it.
  const there = await board.where("Page");
  await board.down(box);
  await board.move(box, [box[0] + 40, box[1] + 10]);
  await board.rest();
  expect(await board.where("Page")).not.toEqual(there);
  await page.keyboard.press("Escape");
  expect(await board.where("Page")).toEqual(there);
  await board.up();
  expect(await board.kept()).toEqual(kept);
  expect(board.errors).toEqual([]);
});

test("whoever makes something or types does that from the front", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  await page.keyboard.press("4");
  await board.choose("Box");
  await expectSide(board, "front");
  await board.expectTool("Box");
  // Turning the board puts that tool away. Saying something works from each side.
  await page.keyboard.press("3");
  await expectSide(board, "right");
  await board.expectTool("Select");
  await board.choose("Say something");
  await expectSide(board, "right");
  await board.choose("Select");
  await board.press(await board.spot("Page.Foot.Save"));
  await expect(board.button("Words: Save")).toBeVisible();
  await expectSide(board, "right");
  await board.type("Keep");
  await expectSide(board, "front");
  expect((await board.kept()).text).toContain('"Keep": button');
  expect(board.errors).toEqual([]);
});

test("a hand on the die closes a list that is open, as one on the board does, and nothing comes of it", async ({
  page,
}) => {
  const board = await edit(page, "Page.Halves.Right", PAGE);
  const [kept, list] = [await board.kept(), board.part("popup")];
  await named(board, /^What it is/).click();
  await option(board, "Button").hover();
  const from = await spotOf(board, "tip");
  await board.down(from);
  await expect(list).toBeHidden();
  await board.move(from, [from[0] + 30, from[1] - 20]);
  await board.up();
  await expectSide(board, "left");
  // What one can do with a box opens right beside it, and that's somewhere else in a moment.
  const at = await board.spot("Page.Halves.Left");
  await page.mouse.click(...at, { button: "right" });
  await expect(list).toBeVisible();
  await press(board, "tip");
  await expect(list).toBeHidden();
  await expectSide(board, "front");
  expect(await board.kept()).toEqual(kept);
  expect(board.errors).toEqual([]);
});

test("an open question is only there from the front, and a mouse at rest means what is below it", async ({
  page,
}) => {
  // With so much room around it, the page stays as large as it is, whatever the side. So nothing else asks for a picture.
  const small = 'Small: screen, 390 x 300\n  Day: 90 high\n  Save: button "Save"\n';
  const asked = { id: "asked", says: "What is this for?", on: "Small.Save", by: "Eva", asks: true };
  const board = await Board.with(page, small, {}, false, { notes: [asked] });
  const question = page.locator(".bubble.asks");
  await expect(question).toBeVisible();
  const cursor = (): Promise<string> =>
    page
      .locator("#board canvas")
      .first()
      .evaluate(({ style }) => style.cursor);
  await page.mouse.move(200, 400);
  for (const face of [4, 2, 3, 4] as const) {
    await page.keyboard.press(String(face));
    await board.rest();
    await expect(question).toBeHidden({ timeout: 1 });
    expect(await cursor()).toBe("grab");
    await page.keyboard.press("1");
    await board.rest();
    await expect(question).toBeVisible({ timeout: 1 });
    expect(await cursor()).toBe("");
  }
  expect(board.errors).toEqual([]);
});

test("fits a page that somebody else adds or moves in sight while looking from the side, and still returns to where one began", async ({
  page,
}) => {
  await page.setViewportSize({ width: 2000, height: 800 });
  const [ada, ben] = await Board.together(page, PAGE);
  // Step back once so there is room beside Page in Ada's front window.
  await ada.button("Further away").click();
  await ada.rest();
  const began = await ada.where("Page");
  await press(ada, 2);
  await expectSide(ada, "left");

  // Ben adds a second page right inside the area Ada had in sight before turning.
  await page.evaluate(() => {
    const { seats } = window as unknown as {
      seats: { page: string; at: number; send: (sent: object) => Promise<unknown> }[];
    };
    const [, his] = seats;
    void his?.send({
      id: "ben-second",
      page: his.page,
      at: his.at,
      changes: [{ do: "add", box: { name: "Second", kind: "screen", wide: 390, high: 844 } }],
    });
  });
  await expect.poll(async () => (await ada.kept()).text).toContain("Second: screen");

  // Turning to the next face fits the board as it is now (both Page and Second stay in Ada's window),
  // and returning to the front still lands at the exact place where Ada began.
  await press(ada, 3);
  await expectSide(ada, "right");
  for (const name of ["Page", "Second"]) {
    const rect = await ada.where(name);
    expect(rect.x, name).toBeGreaterThan(10);
    expect(rect.x + rect.wide, name).toBeLessThan(990);
    expect(rect.y, name).toBeGreaterThan(40);
    expect(rect.y + rect.high, name).toBeLessThan(770);
  }
  await press(ada, "tip");
  await expectSide(ada, "front");
  expect(await ada.where("Page")).toEqual(began);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});
