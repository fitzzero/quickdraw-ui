// What the tests of the editor have in common: a drawing with a bit of everything, and the parts of the editor.
import { expect, type Locator, type Page } from "playwright/test";
import { Board } from "./board";
import { photoOf } from "./pictures";

export const TEXT = `Hoard: screen, 390 x 844
  Bar: row
    "Back": link
    "Hoard": title, rest
  Dragon: 200 high
    Picture: picture, 100 high
  Coins: rest
    Crown: row, 72 high
      Face: picture, 48 wide
      Words: rest
      "Sell": button
  "Buy all": button
Magic: screen, 390 x 844
  Side: same as Hoard.Bar

Hoard.Buy all -> Magic: opens
`;
export const PLACES = { Hoard: [0, 0], Magic: [560, 0] } as const;
/** A board with its editor open, and this box selected. */
export async function edit(page: Page, path: string, text = TEXT): Promise<Board> {
  const board = await Board.with(page, text, PLACES);
  await page.keyboard.press("e");
  // Low in the box, where none of its own boxes is.
  await board.press(await board.spot(path, 0.5, 0.9));
  await expect(layer(board)).toBeVisible();
  return board;
}
export const layer = (board: Board): Locator => board.part("layer");
export const named = (board: Board, name: string | RegExp): Locator =>
  layer(board).getByRole("button", { name, exact: true });
export const field = (board: Board, name: string): Locator =>
  layer(board).getByRole("textbox", { name, exact: true });
/** In a list that is open. */
export const option = (board: Board, name: string): Locator =>
  board.part("popup").getByRole("option", { name, exact: true });
/** The line of a box, as the text has it now. */
export async function lineOf(board: Board, name: string): Promise<string> {
  const { text } = await board.kept();
  const lines = text.split("\n").map((line) => line.trim());
  return lines.find((line) => line.replaceAll('"', "").startsWith(`${name}:`)) ?? "";
}
/** In the menu at the hand. */
export const item = (board: Board, name: string): Locator =>
  board.part("popup").getByRole("menuitem", { name, exact: true });
/**
 * The drawing alone, without the editor and what the board says about it. The editor still hears the mouse. A busy Chrome
 * paints the bars a tiny bit differently from one picture to the next, so they aren't in it either.
 */
export const drawn = (page: Page): Promise<Buffer> =>
  photoOf(page, {
    style: ".bar, .corner, .layer, .popup, .say { opacity: 0 !important }",
  });
