// Random hands on the board. They find what nobody thinks of: nothing may go wrong, and what one sees always
// has to be what the text says.
import { expect, type TestInfo, test } from "playwright/test";
import { Dice } from "#board/robot";
import { Board } from "./board";
import { expectSame } from "./pictures";

type Point = readonly [x: number, y: number];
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
const isCi = process.env["CI"] !== undefined;
/**
 * So many hands for each test. Each test has a number of its own to begin with, so it does something else, and
 * they run side by side. CI has no graphics card, and Chrome takes its time there for each picture.
 */
const MANY = 50;
const [RUNS, ELSEWHERE] = isCi ? [2, 1] : [4, 2];

test.use({ contextOptions: { reducedMotion: "reduce" } });

const all = (["mouse", "finger"] as const).flatMap((hand) =>
  Array.from({ length: RUNS }, (_, run) => ({ hand, run })),
);
for (const { hand, run } of all) {
  test(`${MANY} random hands: ${hand} ${run + 1}`, async ({ page, browserName }, info) => {
    const isChrome = browserName === "chromium";
    test.skip(hand === "finger" && !isChrome, "Only Chrome lets a test do that");
    test.skip(run >= ELSEWHERE && !isChrome, "That's enough for the others");
    test.setTimeout(150_000);
    const size = hand === "mouse" ? { width: 900, height: 660 } : { width: 390, height: 780 };
    await page.setViewportSize(size);
    const board = await Board.open(page, hand === "finger");
    const dice = new Dice(run + (hand === "mouse" ? 5 : 105));
    const somewhere = (): Point => [
      dice.from(10, size.width - 10),
      dice.from(10, size.height - 80),
    ];
    for (let k = 1; k <= MANY; k++) {
      const kind = dice.pick(KINDS);
      await move(board, kind, dice, somewhere);
      expect(board.errors, `hand ${k}, a ${kind}`).toEqual([]);
    }
    await expectWhatIsSaid(board, info);
    expect((await board.kept()).text).toContain("screen");
  });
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
      const buttons = page.getByRole("toolbar").getByRole("button");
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

/**
 * With nothing selected, the board looks the same when it's drawn anew, and also after a reload, when all of
 * it comes from the text.
 */
async function expectWhatIsSaid(board: Board, info: TestInfo): Promise<void> {
  const { page } = board;
  const picture = async (): Promise<Buffer> => {
    // Letters get new pictures a moment after the last step of zooming.
    await page.waitForTimeout(250);
    await board.rest();
    return page.screenshot({ style: ".bar, .say, .hint { visibility: hidden }" });
  };
  // One of them closes the panel of the bar. Each of the others goes out of one more box.
  for (let k = 0; k < 10; k++) {
    await page.keyboard.press("Escape");
  }
  await page.mouse.move(1, 1);
  const drawn = await picture();
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await board.rest();
  }
  await expectSame(page, info, { html: await picture(), engine: drawn });
  await page.keyboard.press("Home");
  const engine = await picture();
  const { text } = await board.kept();
  await page.reload();
  await board.rest();
  await expectSame(page, info, { html: await picture(), engine });
  expect((await board.kept()).text).toBe(text);
}
