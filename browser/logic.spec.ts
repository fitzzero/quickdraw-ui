// A row shows how it works, and one changes it right there: with a press on the line beside a box.
import { expect, type Page, test } from "playwright/test";
import type { Point } from "#board/rect";
import { Board } from "./board";

const SHOP = `Shop: screen, 390 x 500
  Bar: row, 80 high
    Face: picture, 40 x 40
    Name: title "Ada", rest
    Go: button "Go"
  List: rest
`;
const PLACES = { Shop: [0, 0] } as const;
const BOXES = ["Face", "Name", "Go"].map((name) => `Shop.Bar.${name}`);

/** On the line beside one of these boxes. All of them stand right below the one that goes down furthest. */
async function lineOf(board: Board, name: string): Promise<Point> {
  const [x] = await board.spot(`Shop.Bar.${name}`);
  const all = await Promise.all(BOXES.map((path) => board.where(path)));
  return [x, Math.max(...all.map((rect) => rect.y + rect.high)) + 3];
}
/** The board with this row selected. */
async function open(page: Page, isFinger = false): Promise<Board> {
  const board = await Board.with(page, SHOP, PLACES, isFinger);
  await board.look("all");
  await selectBar(board);
  return board;
}
async function selectBar(board: Board): Promise<void> {
  const { x, y } = await board.where("Shop.Bar");
  await board.press([x + 5, y + 30]);
}
const sizeOf = async (board: Board): Promise<string> =>
  /Go"?: button(?: "Go")?(.*)/.exec((await board.kept()).text)?.[1] ?? "nowhere";
const cursorOn = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      document.getElementById("board")?.firstElementChild?.shadowRoot?.querySelector("canvas")
        ?.style.cursor ?? "",
  );

test("a press takes over what the line shows, one thing after another", async ({ page }) => {
  const board = await open(page);
  const start = (await board.kept()).text;
  expect(await sizeOf(board)).toBe("");
  for (const next of [/^, rest$/, /^, \d+ wide$/, /^$/]) {
    await board.press(await lineOf(board, "Go"));
    expect(await sizeOf(board)).toMatch(next);
  }
  // Each of them was one step.
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press("Control+z");
  }
  expect((await board.kept()).text).toBe(start);
  expect(board.errors).toEqual([]);
});

test("the page shows what comes of it when the mouse rests there, and not when it passes by", async ({
  page,
}) => {
  const board = await open(page);
  const at = await lineOf(board, "Go");
  const { wide } = await board.where("Shop.Bar.Go");
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  board.pass = (milliseconds) => page.clock.runFor(milliseconds);
  await page.mouse.move(at[0], at[1] - 20);
  await page.mouse.move(...at);
  expect(await cursorOn(page)).toBe("pointer");
  await board.pass(100);
  expect((await board.where("Shop.Bar.Go")).wide).toBe(wide);
  await board.pass(1000);
  expect((await board.where("Shop.Bar.Go")).wide).toBeGreaterThan(wide + 40);
  // The line has moved away below the mouse. That's still what it's on.
  await page.mouse.move(at[0] + 1, at[1]);
  await board.pass(1000);
  expect((await board.where("Shop.Bar.Go")).wide).toBeGreaterThan(wide + 40);
  await page.mouse.move(at[0], at[1] + 60);
  await board.pass(1000);
  expect((await board.where("Shop.Bar.Go")).wide).toBe(wide);
  // Nor does anything of it stay when the row isn't selected any more.
  await page.mouse.move(...at);
  await board.pass(1000);
  expect((await board.where("Shop.Bar.Go")).wide).toBeGreaterThan(wide + 40);
  await page.keyboard.press("Escape");
  await board.pass(1000);
  expect((await board.where("Shop.Bar.Go")).wide).toBe(wide);
  expect(await sizeOf(board)).toBe("");
});

test("whoever pulls there means the edge, and the ring of the selected box is only for that", async ({
  page,
}) => {
  const board = await open(page);
  const [x, y] = await lineOf(board, "Face");
  await board.pull([x, y + 1], [x, y + 41]);
  const { text } = await board.kept();
  const high = Number(/Bar: (?:row, )?(\d+) high/.exec(text)?.[1]);
  expect(high).toBeGreaterThan(95);
  expect(text).toContain("Face: picture, 40 x 40");
  // It has its own rule in the editor, right beside it.
  await board.press(await board.spot("Shop.Bar.Go"));
  await board.press(await lineOf(board, "Go"));
  expect(await sizeOf(board)).toBe("");
});

test("with a finger, one only sees the lines", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  const board = await open(page, true);
  await board.press(await lineOf(board, "Go"));
  expect(await sizeOf(board)).toBe("");
  expect(board.errors).toEqual([]);
});
