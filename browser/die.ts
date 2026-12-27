// The die in the corner of a board, and from where somebody looks at the board.
import { expect } from "playwright/test";
import type { Board } from "./board";

export type Point = readonly [x: number, y: number];
export const DESK = { width: 1280, height: 800 };

/** Both halves are equally high, so from the side the nearer one is higher. */
export const PAGE = `Page: screen, 390 x 844
  Halves: rest, row
    Left: rest
    Right: rest
  Foot: 90 high, row
    Says: text "Good night", rest
    Save: button "Save"
`;
/** From where somebody looks, by the number of that face. */
export const SIDES = { 2: "left", 3: "right", 4: "table" } as const;
export type Side = "front" | (typeof SIDES)[keyof typeof SIDES];
export const FACES = [2, 3, 4] as const;

/** From where somebody looks at the board right now, by what is nearer to them. */
export async function sideOf(board: Board): Promise<Side> {
  const [page, left, right] = [
    await board.where("Page"),
    await board.where("Page.Halves.Left"),
    await board.where("Page.Halves.Right"),
  ];
  if (Math.abs(left.high / right.high - 1) > 0.01) {
    return left.high > right.high ? "left" : "right";
  }
  return page.high / page.wide > 2 ? "front" : "table";
}
/** Where a face is on the die, in parts of its picture. The die turns only a bit, so that's the same from each side. */
const SPOTS = { 2: [0.37, 0.5], 3: [0.63, 0.5], 4: [0.5, 0.73], tip: [0.5, 0.57] } as const;
export async function spotOf(board: Board, face: keyof typeof SPOTS): Promise<Point> {
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
  } = (await board.part("die").locator("canvas").boundingBox()) ?? {};
  const [across, down] = SPOTS[face];
  return [x + width * across, y + height * down];
}
export const press = async (board: Board, face: keyof typeof SPOTS): Promise<void> =>
  board.press(await spotOf(board, face));
/** The switch below the die says the same. */
export async function expectSide(board: Board, side: Side): Promise<void> {
  expect(await sideOf(board)).toBe(side);
  const [flat, deep] = [String(side === "front"), String(side !== "front")];
  await expect(board.button("2D")).toHaveAttribute("aria-pressed", flat);
  await expect(board.button("3D")).toHaveAttribute("aria-pressed", deep);
}
