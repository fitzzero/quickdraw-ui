// A table on the board. All of its rows have the same columns, so a hand that pulls one box changes all of them, and that stands
// in the head.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";
import { edit, field, lineOf, named, option } from "./editor";

const BOATS = `Boats: screen, 390 x 500
  Runs: table
    Head: row
      "Boat": text
      "Length": text, right
      "Here": text, 60 wide
    Row 2: row, many
      Name: text "Nordlys"
      Meters: text "12.4 m", right
      Days: 8 high
    Row 3: row
      Who: text "Marlene"
      Far: text "9 m", right
      Flag: picture, 20 x 20
`;
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1280, height: 800 } });
/** Another seat at the same board, and what it does while a hand is down. */
interface Seat {
  readonly page: string;
  readonly at: number;
  readonly send: (sent: object) => Promise<unknown>;
}
const SHIP = [{ do: "rename", box: "Boats.Runs.Head.Boat", name: "Ship" }] as const;
const NAMES = ["Head.Boat", "Row 2.Name", "Row 3.Who"].map((path) => `Boats.Runs.${path}`);
/** How wide these boxes are, in pixels of the page. */
async function widthsOf(board: Board, paths: readonly string[]): Promise<readonly number[]> {
  const { wide: page } = await board.where("Boats");
  const all = await Promise.all(paths.map((path) => board.where(path)));
  return all.map(({ wide }) => Math.round((wide / page) * 390));
}
async function open(page: Page, isFinger = false): Promise<Board> {
  const board = await Board.with(page, BOATS, { Boats: [0, 0] }, isFinger);
  await board.look("");
  return board;
}

test("whoever pulls a name in any row makes the column wider, and the head says so", async ({
  page,
}) => {
  const board = await open(page);
  const [, name = "", who = ""] = NAMES;
  for (const [path, by] of [
    [name, 60],
    [who, 40],
  ] as const) {
    const [was = 0] = await widthsOf(board, [path]);
    const before = (await board.kept()).text;
    await board.press(await board.spot(path));
    const { x, y, wide, high } = await board.where(path);
    const edge = [x + wide - 1, y + high / 2] as const;
    // Just beside the size of another column, or it would click into that.
    await board.pull(edge, [edge[0] + by, edge[1]], 12);
    const line = await lineOf(board, "Boat");
    expect(line).toMatch(/^"Boat": text, \d+ wide$/);
    const now = Number(/\d+/.exec(line)?.[0]);
    expect(now).toBeGreaterThan(was + 20);
    expect(await widthsOf(board, NAMES)).toEqual([now, now, now]);
    // Nothing else in the drawing is another one, and one step back takes all of it back.
    const lines = (text: string): readonly string[] => text.split("\n");
    const { text } = await board.kept();
    expect(lines(text).filter((one) => !lines(before).includes(one))).toHaveLength(1);
    await page.keyboard.press("Control+z");
    expect((await board.kept()).text).toBe(before);
  }
  expect(board.errors).toEqual([]);
});

test("in the editor, a box that holds others can be a table, and then its rows line up", async ({
  page,
}) => {
  const board = await edit(page, "Boats.Runs", BOATS.replace("Runs: table", "Runs"));
  const wide = await widthsOf(board, NAMES);
  expect(new Set(wide).size).toBe(3);
  await expect(named(board, "Column")).toHaveAttribute("aria-pressed", "true");
  await named(board, "Table").click();
  await expect(named(board, "Table")).toHaveAttribute("aria-pressed", "true");
  expect((await board.kept()).text).toBe(BOATS);
  expect(new Set(await widthsOf(board, NAMES)).size).toBe(1);
  // Whichever row it is, the editor says how wide the column is, and why.
  await board.press(await board.spot("Boats.Runs.Row 3.Who"));
  await named(board, "Wide: as its rows").click();
  await option(board, "takes the rest").click();
  expect(await lineOf(board, "Boat")).toBe('"Boat": text, rest');
  await expect(named(board, "Wide: takes the rest")).toBeVisible();
  await board.press(await board.spot("Boats.Runs.Row 2.Meters"));
  await field(board, "Wide").fill("90");
  await page.keyboard.press("Enter");
  expect(await lineOf(board, "Length")).toBe('"Length": text, 90 wide, right');
  expect(await lineOf(board, "Meters")).toBe('Meters: text "12.4 m", right');
  expect(board.errors).toEqual([]);
});

test("a press on the line below a row changes its column, whichever row that is", async ({
  page,
}) => {
  const board = await open(page);
  const row = await board.where("Boats.Runs.Row 2");
  // On the row itself, behind its last box.
  await board.press([row.x + row.wide - 8, row.y + row.high / 2]);
  const start = (await board.kept()).text;
  const says: string[] = [];
  for (let k = 0; k < 3; k++) {
    const { x, wide } = await board.where("Boats.Runs.Row 2.Name");
    const boxes = await Promise.all(
      ["Name", "Meters", "Days"].map((name) => board.where(`Boats.Runs.Row 2.${name}`)),
    );
    const low = Math.max(...boxes.map((one) => one.y + one.high));
    await board.press([x + wide / 2, low + 3]);
    says.push((await lineOf(board, "Boat")).replace(/\d+/, "N"));
  }
  expect(says).toEqual(['"Boat": text, rest', '"Boat": text, N wide', '"Boat": text']);
  expect((await board.kept()).text).toBe(start);
  expect(board.errors).toEqual([]);
});

test("while somebody pulls a column, somebody else can call its head something else", async ({
  page,
}) => {
  const [ada, ben] = await Board.together(page, BOATS);
  await ada.look("");
  const path = "Boats.Runs.Row 2.Name";
  await ada.press(await ada.spot(path));
  const { x, y, wide, high } = await ada.where(path);
  const [from, to] = [
    [x + wide - 1, y + high / 2],
    [x + wide + 39, y + high / 2],
  ] as const;
  await ada.down(from);
  await ada.move(from, to, 6);
  await page.evaluate((changes) => {
    const { agent } = window as unknown as { readonly agent: Seat };
    return agent.send({ id: "ship", page: agent.page, at: agent.at, changes });
  }, SHIP);
  await expect.poll(async () => (await ada.kept()).text).toContain("Ship");
  await ada.move(to, [to[0] + 6, to[1]], 2);
  await ada.up();
  expect((await ada.kept()).text).toMatch(/Ship: text "Boat", \d+ wide/);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});
