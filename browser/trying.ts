// A board on which somebody tries a page, and an agent who draws there meanwhile.
import { expect, type Locator, type Page } from "playwright/test";
import type { Alone } from "#board/wire";
import type { Change } from "#bones/act";
import { Board, type Kept } from "./board";

export const SHOP = `Shop: screen, 390 x 844
  Head: row, 60 high
    Title: title "The shop", rest
    To bag: button "Bag"
  Search: field "Search the shelves"
  Ways: row
    Sort: button "Sort them"
    Sale: switch "Only the sale"
  Goods: rest, scrolls
    Item: row, 76 high, many, only in filled
      Name: text "Tea from the hills", rest
      Buy: button "Buy"
    None: text "Nothing on the shelves.", only in empty
  Sure: over Shop, middle, 300 wide
    Ask: title "Put it into the bag?"
    How many: field "How many?"
    No: button "No"

Bag: screen, 390 x 844
  Back: button "Back to the shop"
  Pay: button "Pay"

Orders: database

Buy -> Sure: opens
No -> Sure: closes
To bag -> Bag: goes there
Bag.Back -> Shop: goes back
Pay -> Orders: writes to
`;
const PLACES = { Shop: [0, 0], Bag: [600, 0], Orders: [1200, 0] } as const;
/** So large is a window on a desk and one on a phone. */
export const WINDOWS = {
  desk: { width: 1280, height: 800 },
  phone: { width: 390, height: 780 },
} as const;

interface How {
  readonly text?: string;
  readonly places?: Kept["places"];
  readonly isFinger?: boolean;
  /** Where somebody presses. */
  readonly at?: string;
}
export class Trying {
  readonly page: Page;
  readonly board: Board;
  private strokes = 0;
  constructor(board: Board) {
    [this.page, this.board] = [board.page, board];
  }
  /** A board with this drawing, and nobody tries anything yet. */
  static async board(
    page: Page,
    { text = SHOP, places = PLACES, isFinger }: How = {},
  ): Promise<Trying> {
    return new Trying(await Board.with(page, text, places, isFinger));
  }
  /** The same, and one of its pages fills the window already. */
  static async open(page: Page, how: How = {}): Promise<Trying> {
    const trying = await Trying.board(page, how);
    await trying.start(how.at);
    return trying;
  }
  /** Takes the tool, and presses on a page. */
  async start(at = "Shop"): Promise<void> {
    const { board } = this;
    await board.choose("Try");
    await board.press(await board.spot(at));
    await this.isThere();
  }
  /** The page has all of the window, and one sees nothing of the board. */
  async isThere(): Promise<void> {
    await expect(this.main).toBeVisible();
    await expect(this.page.locator(".board")).toBeHidden();
  }
  /** Nothing of the page is left, and the board is there again. */
  async isBack(): Promise<void> {
    await expect(this.page.locator(".over")).toHaveCount(0);
    await expect(this.board.bar("Tools")).toBeVisible();
    await this.board.expectTool("Select");
    expect(this.board.errors).toEqual([]);
  }
  get main(): Locator {
    return this.page.getByRole("main");
  }
  /** The small button at the edge. */
  get back(): Locator {
    return this.button("Back to the drawing");
  }
  button(name: string): Locator {
    return this.page.locator(".over").getByRole("button", { name, exact: true });
  }
  /** Something else that this page can look like, such as "empty". */
  async show(look: string): Promise<void> {
    if (!(await this.button(look).isVisible())) {
      await this.button("What else there is to see").click();
    }
    await this.button(look).click();
  }
  /** Somebody else draws. */
  async draw(...changes: readonly Change[]): Promise<void> {
    this.strokes += 1;
    const wrong = await this.page.evaluate(
      async ([all, id]) => {
        const { wire } = window as unknown as { wire: Alone };
        const { n } = JSON.parse(localStorage.getItem("quickdraw-board") ?? "{}") as { n: number };
        const seat = wire.seat({ id: "agent", name: "An agent", isAgent: true });
        return (await seat.send({ id, page: "agent", at: n, changes: all })).wrong;
      },
      [changes, `stroke ${this.strokes}`] as const,
    );
    expect(wrong ?? []).toEqual([]);
  }
}
