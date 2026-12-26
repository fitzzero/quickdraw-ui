// Random hands on a board, as people have them: mostly they pull, and sometimes they press anything at all.
import type { Dice } from "#board/robot";
import type { Board } from "./board";

export type Point = readonly [x: number, y: number];
type Kind = "pull" | "line" | "press" | "type" | "key" | "back" | "bar" | "wait" | "zoom";
/** Some of them come more often, as with people. */
const KINDS: readonly Kind[] = [
  ...(["pull", "pull", "pull", "pull", "pull", "line", "line", "press", "press"] as const),
  ...(["type", "key", "back", "bar", "bar", "wait", "zoom"] as const),
];
const WORDS = [
  "Save",
  "Due today",
  "x",
  "7 days",
  "a.b",
  '"',
  "One: two",
  "Row",
  "A long name for a box",
];
const KEYS = ["Delete", "Escape", "Enter", "Home", "Backspace"];
/** Does anything at all on this board. Says what it was. */
export async function anyHand(board: Board, dice: Dice, somewhere: () => Point): Promise<Kind> {
  const kind = dice.pick(KINDS);
  await move(board, kind, dice, somewhere);
  return kind;
}
async function move(board: Board, kind: Kind, dice: Dice, somewhere: () => Point): Promise<void> {
  const { page } = board;
  const [from, to] = [somewhere(), somewhere()];
  switch (kind) {
    case "pull":
      return board.pull(from, to, 3);
    case "line":
      return board.pull(from, dice.next() < 0.5 ? [to[0], from[1] + 3] : [from[0] + 3, to[1]], 3);
    case "press":
      return board.press(from);
    case "type":
      await page.keyboard.type(dice.pick(WORDS));
      return page.keyboard.press(dice.pick(["Enter", "Enter", "Escape"]));
    case "key":
      return page.keyboard.press(dice.pick(KEYS));
    case "back":
      return page.keyboard.press(dice.pick(["Control+z", "Control+z", "Control+Shift+z"]));
    case "bar": {
      const buttons = board.part("bar").getByRole("button");
      const button = buttons.nth(dice.below(await buttons.count()));
      return button.dispatchEvent("click", { detail: 1 });
    }
    case "wait":
      await board.down(from);
      await page.waitForTimeout(500);
      await board.move(from, to, 3);
      return board.up();
    default:
      return zoom(board, dice, from);
  }
}
async function zoom(board: Board, dice: Dice, [x, y]: Point): Promise<void> {
  const { page } = board;
  if (board.isFinger) {
    const far = dice.pick([0.5, 1.8]);
    const both = (by: number): readonly Point[] => [
      [x - 40 * by, y],
      [x + 40 * by, y + 10],
    ];
    await board.fingers(both(1), "touchStart");
    await board.fingers(both(far), "touchMove");
    await board.fingers([], "touchEnd");
    return;
  }
  await page.mouse.move(x, y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, dice.pick([-120, 120]));
  await page.keyboard.up("Control");
}
