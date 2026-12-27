// Random hands on a board, as people have them: mostly they pull, and sometimes they press anything at all.
import type { Locator } from "playwright/test";
import type { Dice } from "#board/robot";
import { readText } from "#bones/text";
import { entries } from "#bones/tree";
import type { Board } from "./board";

export type Point = readonly [x: number, y: number];
/** Some of them come more often, as with people. */
const KINDS = [
  ...(["pull", "pull", "pull", "pull", "pull", "line", "line", "press", "press"] as const),
  ...(["type", "key", "back", "bar", "bar", "wait", "zoom", "dot", "dot", "arrow"] as const),
  ...(["word", "word", "talk", "talk"] as const),
];
type Kind = (typeof KINDS)[number];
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
/** Whatever one can press in the threads, or for them. */
const TALKS = ".talks, .pins button, .threads button:not([hidden], [hidden] *)";
const WAYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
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
    case "bar":
      await ownClipboard(board);
      return pressAny(board.part("bar").getByRole("button"), dice);
    case "word":
      return say(board, dice, from);
    case "talk":
      return pressAny(board.part("board").locator(TALKS), dice);
    case "wait":
      await board.down(from);
      await board.wait();
      await board.move(from, to, 3);
      return board.up();
    case "dot":
      return pullOut(board, dice, to);
    case "arrow":
      for (const key of [">", dice.pick(WAYS), dice.pick(WAYS), "Enter"]) {
        await page.keyboard.press(key);
      }
      return page.keyboard.press(dice.pick(["x", "Enter", "Escape"]));
    default:
      return zoom(board, dice, from);
  }
}
async function pressAny(buttons: Locator, dice: Dice): Promise<void> {
  const count = await buttons.count();
  if (count > 0) {
    await buttons.nth(dice.below(count)).dispatchEvent("click", { detail: 1 });
  }
}
/** Points at something, whatever that is, and says something about it or goes away again. */
async function say(board: Board, dice: Dice, at: Point): Promise<void> {
  const { page } = board;
  await page.keyboard.press("/");
  await board.press(at);
  await page.keyboard.type(dice.pick(WORDS));
  await page.keyboard.press(dice.pick(["Enter", "Enter", "Escape"]));
}
/** Tests run side by side, and all windows share one clipboard. So a random hand has one that nobody else sees. */
const ownClipboard = (board: Board): Promise<void> =>
  board.part("bar").evaluate(() => {
    if (!("isOwn" in navigator.clipboard)) {
      let text = "";
      const value = {
        isOwn: true,
        writeText: (next: string) => {
          text = next;
          return Promise.resolve();
        },
        write: async ([item]: readonly ClipboardItem[]) => {
          text = (await (await item?.getType("text/plain"))?.text()) ?? "";
        },
        readText: () => Promise.resolve(text),
      };
      Object.defineProperty(navigator, "clipboard", { value, configurable: true });
    }
  });
/** An arrow out of any box, if that one and its dot are in the window. */
async function pullOut(board: Board, dice: Dice, to: Point): Promise<void> {
  const { tree } = readText((await board.kept()).text);
  const path = dice.pick(entries(tree))?.path ?? "";
  const { width, height } = board.page.viewportSize() ?? { width: 0, height: 0 };
  const isIn = ([x, y]: Point): boolean => x > 10 && x < width - 10 && y > 10 && y < height - 80;
  const [box, dot] = (await board.hold(path)) ?? [];
  if (box && dot && isIn(box) && isIn(dot)) {
    await board.press(box);
    await board.pull(dot, to, 3);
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
