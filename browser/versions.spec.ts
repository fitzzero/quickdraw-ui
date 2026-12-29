// A page can be older than the board that it opens, or its server can be. Then one sees the board, reads what to do, and
// nothing gets lost: neither what this version doesn't know, nor what somebody has drawn just before.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";

const LOAD_AGAIN = "A newer version has drawn this board. Load this page again.";
const PAGE = `Page: screen, 390 x 844
  Card: 200 high
  Say: field "Say something", 56 high
`;
/** The word at the end is from the next version. */
const NEWER = `${PAGE}  Send: button "Send", 56 high, shines\n`;

interface Seats {
  readonly seats: readonly {
    readonly turn: (isUp: boolean) => void;
    readonly ears: Set<(item: unknown) => void>;
    readonly room: { start: () => object };
  }[];
}
/** The line of the first window breaks, or is back. */
const turn = (page: Page, isUp: boolean): Promise<void> =>
  page.evaluate((up) => (window as unknown as Seats).seats[0]?.turn(up), isUp);

test("a board from a newer version is there to look at, and stays as it's kept", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const kept = JSON.stringify({
    n: 4,
    text: NEWER,
    beside: { places: { Page: [0, 0] } },
    words: 99,
  });
  const read = (): Promise<string | null> =>
    page.evaluate(() => localStorage.getItem("quickdraw-board"));
  await page.goto("/tried/index.html?empty");
  await page.evaluate((start) => localStorage.setItem("quickdraw-board", start), kept);
  const board = Board.on(page);
  await page.goto("/board/index.html");
  await expect(board.part("say")).toHaveText(LOAD_AGAIN);
  await board.rest();
  expect(await board.names("Tools")).toEqual(["Hand", "Select", "Try"]);
  // One sees all that this version knows.
  expect((await board.where("Page.Send")).high).toBeGreaterThan(20);
  await board.press(await board.spot("Page.Card"));
  for (const key of ["Delete", "Control+z", "r", "Control+Shift+z"]) {
    await page.keyboard.press(key);
  }
  await board.pull(await board.spot("Page.Card"), await board.spot("Page.Say"));
  await board.rest();
  expect(await read()).toBe(kept);
  // It stands there for as long as the page is open.
  await expect(board.part("say")).toHaveText(LOAD_AGAIN);
  expect(board.errors).toEqual([]);
});

test("what somebody has drawn still gets to a newer server, and then they only look", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada, ben] = await Board.together(page, PAGE);
  await turn(page, false);
  await ada.press(await ada.spot("Page.Card"));
  await page.keyboard.press("Delete");
  await ada.rest();
  expect((await ada.kept()).text).toContain("Card");
  // The next version of the server starts with the same board, and tells all of its words.
  await page.evaluate(() => {
    const { room } = (window as unknown as Seats).seats[0] as Seats["seats"][0];
    const start = room.start.bind(room);
    room.start = () => ({ ...start(), words: 99 });
  });
  await turn(page, true);
  await expect(ada.part("say")).toHaveText(LOAD_AGAIN);
  await expect.poll(async () => (await ada.kept()).text).not.toContain("Card");
  expect(await ada.names("Tools")).toEqual(["Hand", "Select", "Try"]);
  // The other window has heard nothing of that yet, and goes on.
  await expect(ben.part("say")).not.toHaveText(LOAD_AGAIN);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("a board goes on by itself when an older server gives way to the right one", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada] = await Board.together(page, PAGE);
  await page.evaluate(() => {
    const [seat] = (window as unknown as Seats).seats;
    seat?.ears.forEach((heard) => heard({ isNewer: true }));
  });
  await expect(ada.part("say")).toHaveText(LOAD_AGAIN);
  expect(await ada.names("Tools")).toEqual(["Hand", "Select", "Try"]);
  await turn(page, false);
  await turn(page, true);
  await expect(ada.part("say")).toHaveText("You can draw on this board now.");
  await ada.press(await ada.spot("Page.Card"));
  await page.keyboard.press("Delete");
  await expect.poll(async () => (await ada.kept()).text).not.toContain("Card");
  await expect(ada.part("say")).toBeHidden();
  expect(ada.errors).toEqual([]);
});

test("the tools go and come back in the same moment as one may draw", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada] = await Board.together(page, PAGE);
  const all = await ada.names("Tools");
  expect(all.length).toBeGreaterThan(3);
  /** What the server of the first window says next, and which tools there are right after that. */
  const hear = async (what: "newer" | "board"): ReturnType<Board["names"]> => {
    await page.evaluate((says) => {
      const [{ ears, room }] = (window as unknown as Seats).seats as [Seats["seats"][0]];
      const item = says === "newer" ? { isNewer: true } : room.start();
      // Whoever hears it can leave, and another one comes.
      [...ears].forEach((heard) => heard(item));
    }, what);
    return ada.names("Tools");
  };
  // Nothing else happens in between: no press, and no word from the line.
  expect(await hear("newer")).toEqual(["Hand", "Select", "Try"]);
  expect(await hear("board")).toEqual(all);
  expect(await hear("newer")).toEqual(["Hand", "Select", "Try"]);
  expect(await hear("board")).toEqual(all);
  expect(ada.errors).toEqual([]);
});
