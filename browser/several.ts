// What the tests of several at once know: the board that they begin with, and how somebody selects one more.
import { expect, type Page } from "playwright/test";
import { Board, type Beside } from "./board";

export type Point = readonly [x: number, y: number];
export const [DESK, PHONE] = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
export const TEXT = `Home: screen, 390 x 844
  Head: 80 high
  List: rest
    Card: 90 high
    Card 2: 90 high
    Card 3: 90 high
  Bar: 100 high

Shop: screen, 390 x 844
  Pay: 120 high

Cart: screen, 390 x 844

Me: screen, 390 x 844

Pay -> Cart: goes there
`;
/** Two rows: three pages with a heading, and below them one page and a sentence. */
export const PLACES = { Home: [0, 0], Shop: [550, 40], Cart: [1100, -60], Me: [0, 1200] } as const;
const NOTES: NonNullable<Beside["notes"]> = [
  { id: "buy", says: "1 Buy", at: [-300, 0] },
  { id: "idea", says: "An idea", at: [560, 1250] },
];
export const open = (page: Page, isFinger = false): Promise<Board> =>
  Board.with(page, TEXT, PLACES, isFinger, { notes: NOTES });

/** One takes a whole page by its name. */
export async function nameOf(board: Board, name: string): Promise<Point> {
  const { x, y } = await board.where(name);
  return [x + 12, y - 14];
}
/** From where the window shows the corner of Home, so far away is a point of the board. */
export async function onBoard(board: Board, [x, y]: Point): Promise<Point> {
  const home = await board.where("Home");
  const zoom = home.wide / 390;
  return [home.x + x * zoom, home.y + y * zoom];
}
/** The middle of a button of a bar, for a finger. */
export async function middleOf(board: Board, name: string): Promise<Point> {
  const { x = 0, y = 0, width = 0, height = 0 } = (await board.button(name).boundingBox()) ?? {};
  return [x + width / 2, y + height / 2];
}
export async function withShift(board: Board, what: () => Promise<void>): Promise<void> {
  await board.page.keyboard.down("Shift");
  await what();
  await board.page.keyboard.up("Shift");
}
/** One more, or one less. */
export const add = (board: Board, at: Point): Promise<void> =>
  withShift(board, () => board.press(at));

/** What the bar at the selection says that it is. */
export const isAbout = (board: Board, says: string): Promise<void> =>
  expect(board.bar("Selected").getByRole("button", { name: says, exact: true })).toBeVisible();
export const isNothing = (board: Board): Promise<void> =>
  expect(board.bar("Selected")).toBeHidden();
