// A field for many lines on the board: it's as high as it's going to be, one types right into it, and the editor says how
// many lines it has.
import { expect, type Locator, test } from "playwright/test";
import { Board } from "./board";
import { edit, field, lineOf, named } from "./editor";
import { quiet } from "./waits";

test.use({
  contextOptions: { reducedMotion: "reduce" },
  viewport: { width: 1280, height: 800 },
});
const SENTENCE = "All done. The dragon sleeps, and nobody";

/** The field that lies over a box while somebody types: where it is, where its first line begins, and what doesn't fit. */
const overOf = (
  area: Locator,
): Promise<Readonly<Record<"y" | "high" | "top" | "rolled" | "hidden", number>>> =>
  area.evaluate((element) => {
    const { y, height: high } = element.getBoundingClientRect();
    const { scrollTop: rolled, scrollHeight, clientHeight } = element;
    const top = Number.parseFloat(getComputedStyle(element).paddingTop);
    return { y, high, top, rolled, hidden: scrollHeight - clientHeight };
  });

test("one types right where the words of the drawing stand, and the field stays as high as it is", async ({
  page,
}) => {
  const board = await Board.with(
    page,
    `Page: screen, 390 x 844
  Head: 300 high
  About: field "A few words about you", 3 lines
  Message: field "Write a message", up to 5 lines
  List: 200 high
`,
  );
  // From near, the letters have the size of the drawing. From afar, one types larger ones.
  await page.keyboard.press("+");
  await page.keyboard.press("+");
  await quiet(page);
  const zoom = (await board.where("Page")).wide / 390;
  const list = await board.where("Page.List");
  const area = board.part("board > textarea");
  for (const [name, lines] of [
    ["About", 3],
    // It has one line until somebody writes in the app.
    ["Message", 1],
  ] as const) {
    const { x, y, wide, high } = await board.where(`Page.${name}`);
    expect(high / zoom).toBeCloseTo(22 + lines * 22, 0);
    await board.press([x + wide / 2, y + high / 2]);
    await page.keyboard.press("Enter");
    await expect(area).toHaveValue(/ /);
    const open = await overOf(area);
    expect(Math.abs(open.y - y)).toBeLessThan(1);
    expect(Math.abs(open.high - high)).toBeLessThan(2);
    expect(open.top / zoom).toBeCloseTo(11, 0);
    await page.keyboard.insertText(`${SENTENCE}. `.repeat(6).trim());
    // Words that come in at once aren't rolled into sight by Safari, but those of a hand are.
    await page.keyboard.type("!");
    await board.rest();
    const { rolled, hidden, ...full } = await overOf(area);
    expect(full).toEqual({ y: open.y, high: open.high, top: open.top });
    if (lines > 1) {
      // There is no room for all of that. So the words roll in it.
      expect(hidden).toBeGreaterThan(20);
      expect(rolled).toBeGreaterThan(20);
    }
    expect((await board.where("Page.List")).y).toBeCloseTo(list.y, 1);
    await page.keyboard.press("Enter");
    expect((await board.where(`Page.${name}`)).high).toBeCloseTo(high, 1);
  }
  expect(board.errors).toEqual([]);
});

test("a field says how many lines it has, and whether it only grows up to that", async ({
  page,
}) => {
  const board = await edit(
    page,
    "Hoard.Note",
    `Hoard: screen, 390 x 844
  Note: field "What has the dragon done?", 6 lines
  Bar: row
    Message: field "Write to the dragon", rest
    "Send": button, bottom
`,
  );
  const [lines, grows] = [field(board, "Lines"), named(board, "Up to")];
  const zoom = (await board.where("Hoard")).wide / 390;
  const highOf = async (path: string): Promise<number> =>
    Math.round((await board.where(path)).high / zoom);
  await expect(lines).toHaveValue("6");
  await expect(grows).toHaveAttribute("aria-pressed", "false");
  await expect(named(board, "High: as its lines")).toBeVisible();
  expect(await highOf("Hoard.Note")).toBe(154);
  // As long as somebody holds the key, one only sees what that would be like.
  const before = await board.kept();
  await lines.focus();
  await page.keyboard.down("ArrowDown");
  await page.keyboard.down("ArrowDown");
  expect(await highOf("Hoard.Note")).toBe(110);
  expect(await board.kept()).toEqual(before);
  await page.keyboard.up("ArrowDown");
  expect(await lineOf(board, "Note")).toBe('Note: field "What has the dragon done?", 4 lines');
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect(lines).toHaveValue("6");
  // With the switch, it's as high as when the page opens.
  await grows.click();
  expect(await lineOf(board, "Note")).toBe(
    'Note: field "What has the dragon done?", up to 6 lines',
  );
  expect(await highOf("Hoard.Note")).toBe(44);
  await expect(grows).toHaveAttribute("aria-pressed", "true");
  await lines.fill("3");
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Note")).toBe(
    'Note: field "What has the dragon done?", up to 3 lines',
  );
  await grows.click();
  expect(await lineOf(board, "Note")).toBe('Note: field "What has the dragon done?", 3 lines');
  // One line needs no words.
  await lines.fill("1");
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Note")).toBe('Note: field "What has the dragon done?"');
  // Any field can get them; buttons and text also get "At most" lines, while plain containers do not.
  await board.press(await board.spot("Hoard.Bar.Message"));
  await expect(lines).toHaveValue("1");
  await grows.click();
  expect(await lineOf(board, "Message")).toBe(
    'Message: field "Write to the dragon", up to 5 lines, rest',
  );
  await board.press(await board.spot("Hoard.Bar.Send"));
  await expect(lines).toBeVisible();
  await expect(named(board, "At most")).toBeVisible();
  await board.press(await board.spot("Hoard", 0.5, 0.9));
  await expect(lines).toBeHidden();
  // Whoever pulls the edge says a height. Then the editor shows how many fit.
  await board.press(await board.spot("Hoard.Note"));
  const { x, y, wide, high } = await board.where("Hoard.Note");
  const edge = [x + wide / 2, y + high + 3] as const;
  await board.pull(edge, [edge[0], edge[1] + 100 * zoom]);
  expect(await lineOf(board, "Note")).toMatch(
    /^Note: field "What has the dragon done\?", 14\d high$/,
  );
  await expect(lines).toHaveValue("5");
  expect(board.errors).toEqual([]);
});
