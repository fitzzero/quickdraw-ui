// Random hands on the board. They find what nobody thinks of: nothing may go wrong, and what one sees always
// has to be what the text says.
import { expect, type TestInfo, test } from "playwright/test";
import { Dice } from "#board/robot";
import type { alone } from "#board/wire";
import { readText } from "#bones/text";
import { Board } from "./board";
import { anyHand, DRAWN, inAllStates, letGo, type Point } from "./hands";
import { expectSame } from "./pictures";

type Alone = ReturnType<typeof alone>;
const isCi = process.env["CI"] !== undefined;
/**
 * So many hands for each test. Each test has a number of its own to begin with, so it does something else, and
 * they run side by side. CI has no graphics card, and Chrome takes its time there for each picture.
 */
const MANY = 50;
const [RUNS, ELSEWHERE] = isCi ? [2, 1] : [4, 2];
const TEXT_ONLY = `Home: screen, 390 x 844
  Head: 64 high
  Go: button "Shop"
Shop: screen, 390 x 844
  Shelf: rest
Cart: screen, 390 x 844
  Total: text "$12"
Pay: screen, 390 x 844
  Send: button "Pay"
Home.Go -> Shop: opens shop
`;
type Hand = "mouse" | "finger";
/** What is there at first: nothing, pages that nobody has put anywhere, or some with states and lists. */
function startOf(hand: Hand, run: number): string | undefined {
  const isDrawn = (run % 4 === 1) === (hand === "mouse");
  return run % 2 === 0 ? undefined : isDrawn ? DRAWN : TEXT_ONLY;
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

const all = (["mouse", "finger"] satisfies Hand[]).flatMap((hand) =>
  Array.from({ length: RUNS }, (_, run) => ({ hand, run })),
);
for (const { hand, run } of all) {
  test(`${MANY} random hands: ${hand} ${run + 1}`, async ({ page, browserName }, info) => {
    const isChrome = browserName === "chromium";
    test.skip(hand === "finger" && !isChrome, "Only Chrome lets a test do that");
    test.skip(run >= ELSEWHERE && !isChrome, "That's enough for the others");
    test.slow();
    const size = hand === "mouse" ? { width: 900, height: 660 } : { width: 390, height: 780 };
    await page.setViewportSize(size);
    const text = startOf(hand, run);
    const isFinger = hand === "finger";
    const board = await (text === undefined
      ? Board.open(page, isFinger)
      : Board.with(page, text, {}, isFinger));
    if (text === undefined) {
      // Without a page, most of what a hand does would come to nothing.
      await board.draw("Page", [60, 90], [340, 580]);
    }
    if (run % 2 === (hand === "mouse" ? 1 : 0)) {
      // With the editor beside it, or over the lower half of a phone, each hand means something else.
      await page.keyboard.press("e");
    }
    const dice = new Dice(run + (hand === "mouse" ? 5 : 105));
    const somewhere = (): Point => [
      dice.from(10, size.width - 10),
      dice.from(10, size.height - 80),
    ];
    for (let k = 1; k <= MANY; k++) {
      const kind = await anyHand(board, dice, somewhere);
      expect(board.errors, `hand ${k}, a ${kind}`).toEqual([]);
    }
    // None of them has zoomed the browser instead of the board. Firefox would go on like that in the next test.
    expect(await page.evaluate(() => innerWidth)).toBe(size.width);
    await expectWhatIsSaid(board, info);
    expect((await board.kept()).text).toContain("screen");
  });
}

/** Somebody else brings every box into all states, because nothing keeps which of them one looks at. */
async function showAll(board: Board): Promise<void> {
  const changes = inAllStates((await board.kept()).text);
  await board.page.evaluate((shown) => {
    const { wire } = window as unknown as { wire: Alone };
    const { n } = JSON.parse(localStorage.getItem("quickdraw-board") ?? "{}") as { n: number };
    return wire
      .seat({ id: "ben", name: "Ben" })
      .send({ id: "all", page: "ben", at: n, changes: shown });
  }, changes);
  await letGo(board);
}
/**
 * With nothing selected, the board looks the same when it's drawn anew, and also after a reload, when all of
 * it comes from the text.
 */
async function expectWhatIsSaid(board: Board, info: TestInfo): Promise<void> {
  const { page } = board;
  const picture = async (): Promise<Buffer> => {
    // Letters get new pictures a moment after the last step of zooming.
    await board.quiet();
    // A remark is open for a moment, and after that it's only a dot. Both see that one.
    return page.screenshot({
      style: ".bar, .say, .tip, .hint, .bubble, .line { visibility: hidden }",
    });
  };
  // One of them closes the panel of a bar, and one goes back to Select. Each of the others goes out of one more box.
  for (let k = 0; k < 10; k++) {
    await page.keyboard.press("Escape");
  }
  // A number that somebody has typed beside a field turns the board, and a new one begins at the front.
  await page.keyboard.press("1");
  await page.mouse.move(1, 1);
  const drawn = await picture();
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await board.rest();
  }
  await expectSame(page, info, { html: await picture(), engine: drawn });
  await showAll(board);
  const { text } = await board.kept();
  /** With many pages, one only sees the arrows of the one that the mouse was on last. */
  const look = async (): Promise<Buffer> => {
    const [first] = readText(text).tree.boxes;
    if (first) {
      await page.mouse.move(...(await board.spot(first.name)));
    }
    await page.mouse.move(1, 1);
    return picture();
  };
  await page.keyboard.press("Home");
  const engine = await look();
  await board.reload();
  // With so many pages that one couldn't tell them apart, a board begins with the first of them.
  await board.look("");
  await expectSame(page, info, { html: await look(), engine });
  expect((await board.kept()).text).toBe(text);
}
