// Two people at one board with threads beside it, each in a window of their own, and Ada's agent, who draws and talks
// there.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { TalkRoom, Who } from "#board/index";
import { Board } from "./board";

export const TEXT = `Hoard: screen, 390 x 844
  Dragon: 200 high
  Coins: 120 high
  Tabs: row
    "Gold": button
    "Magic": button
Raid: screen, 390 x 844
  Troll: 200 high
  Map: 200 high, over Raid, middle, 200 wide
    Cave: 60 high
`;
/** Two windows of 1280 pixels side by side, or two phones one above the other. */
export const WINDOWS = {
  mouse: { width: 2562, height: 800 },
  finger: { width: 390, height: 1562 },
};
export const HANDS = ["mouse", "finger"] as const;
export type Hand = (typeof HANDS)[number];
export type Said = Parameters<TalkRoom["say"]>[1];

/** What the page gives to the console. */
export interface Bench {
  readonly agent: {
    readonly who: Who;
    readonly table: { readonly talks: TalkRoom };
    readonly hand: (hand: object) => void;
  };
  readonly seats: readonly {
    readonly who: Who;
    readonly down: Promise<void>;
    readonly turn: (isUp: boolean) => void;
    readonly let: (canDraw: boolean) => void;
  }[];
}
export async function open(
  page: Page,
  browserName = "chromium",
  hand: Hand = "mouse",
): Promise<readonly [ada: Board, ben: Board]> {
  const isFinger = hand === "finger";
  test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(WINDOWS[hand]);
  return Board.together(page, TEXT, isFinger);
}
/** The agent says something, or Ben from another window of his. */
export const tell = (page: Page, word: Said, by: "agent" | "Ben" = "agent"): Promise<void> =>
  page.evaluate(
    async ([said, who]) => {
      const { agent, seats } = window as unknown as Bench;
      const [, ben] = seats;
      agent.table.talks.say(who === "Ben" && ben ? ben.who : agent.who, said);
      await Promise.all(seats.map(({ down }) => down));
    },
    [word, by] as const,
  );
export const agentDoes = (page: Page, hand: object): Promise<void> =>
  page.evaluate((now) => (window as unknown as Bench).agent.hand(now), hand);
/** Cuts the line of the first window, or puts it back. */
export const turn = (page: Page, isUp: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Bench).seats[0]?.turn(is), isUp);

export const field = (board: Board): Locator => board.part("threads textarea");
export const words = (board: Board): Locator => board.part("word p");
/** The signs above the field. */
export const signs = (board: Board): Locator => board.part("write .sign");
export const pins = (board: Board): Locator => board.part("pins .pin");
export const threads = (board: Board): Locator => board.part("talks");
/** With whatever this hand is. */
export async function press(board: Board, part: Locator): Promise<void> {
  await expect(part).toBeVisible();
  const { x, y, width, height } = (await part.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await board.press([x + width / 2, y + height / 2]);
}
/** How far this pin is from the upper right corner of a box. */
export async function far(board: Board, pin: Locator, name: string): Promise<number> {
  const { x, y, width, height } = (await pin.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  const box = await board.where(name);
  return Math.hypot(x + width / 2 - box.x - box.wide, y + height / 2 - box.y);
}
/** Begins a word at this box: with a key, or with the tool for that. */
export async function begin(board: Board, page: Page, name?: string): Promise<void> {
  if (board.isFinger) {
    await board.choose("Say something");
  }
  if (name !== undefined) {
    await board.press(await board.spot(name));
  }
  if (!board.isFinger) {
    await page.keyboard.press("/");
  }
  await expect(field(board)).toBeFocused();
}
export const errorsOf = (...boards: readonly Board[]): readonly string[] =>
  boards.flatMap(({ errors }) => errors);
