// Random hands on a board, as people have them: mostly they draw something, and sometimes they press anything at all.
import { expect, type Locator } from "playwright/test";
import type { Dice } from "#board/robot";
import type { Change } from "#bones/act";
import { readText } from "#bones/text";
import { entries, isForPages } from "#bones/tree";
import type { Board } from "./board";

export type Point = readonly [x: number, y: number];
/** Something with states and lists to begin with. By chance, hands seldom get that far on an empty board. */
export const DRAWN = `Chats: screen, 390 x 844
  Head: row, 60 high
    Title: title "Chats", rest
    New: button
  List: rest, scrolls
    Row: row, 60 high, only in filled, many
      Who: text "Ada"
    Gray: 60 high, only in loading, many
    Hint: text "No chats yet.", only in empty
  Me: 60 high, only in signed in
  Menu: 200 high, over Chats, top, only in signed in
    Leave: link

Phone: screen, 390 x 844
  List: same as Chats.List, rest
  Bill: same as Bill
  Foot: 80 high

Bill: 300 x 160
  Who: text "Ada"
  Now: 60 high
    Pay: button, only in open
    Done: text "Paid", only in paid
`;
/** Some of them come more often, as with people. */
const KINDS = [
  ...(["pull", "pull", "pull", "pull", "pull", "line", "line", "press", "press"] as const),
  ...(["type", "key", "back", "bar", "bar", "space", "zoom", "dot", "dot", "arrow"] as const),
  ...(["word", "word", "talk", "talk", "state", "state", "state"] as const),
  ...(["edit", "edit", "edit", "several", "several", "try", "try"] as const),
  ...(["carry", "carry", "look", "look"] as const),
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
const STATES = ["empty", "loading", "Not sent"];
const KEYS = ["Delete", "Escape", "Enter", "Home", "Backspace", "?", "+", "-", "e", "F2"];
/** Nobody chooses the hand as often as something to draw with. */
const TOOLS = [..."bbbbpputufiaacchvrgg"];
/** Whatever one can press in the threads, or for them. */
const TALKS = ".talks, .pins button, .threads button:not([hidden], [hidden] *)";
const WAYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
/** What one can press in the editor, and where one types. Some of its lines aren't there for every kind. */
const EDITS = ".layer button:not([hidden], [hidden] *, :disabled)";
const FIELDS = ".layer :is(input, textarea):not([hidden], [hidden] *)";
/** Most of it is only words, but a number changes something in each of the fields. */
const NUMBERS = ["0", "12", "120", "300", "9999", "empty", ""];
const warmed = new WeakSet<Board["page"]>();
/** Does anything at all on this board. Says what it was. */
export async function anyHand(board: Board, dice: Dice, somewhere: () => Point): Promise<Kind> {
  const kind = dice.pick(KINDS);
  await move(board, kind, dice, somewhere);
  const over = board.part("over");
  if (!warmed.has(board.page) && (await over.count()) === 0) {
    const trying = board.bar("Tools").getByRole("button", { name: /^Try(, kept)?$/ });
    if ((await trying.count()) > 0 && (await trying.getAttribute("aria-pressed")) === "true") {
      await over
        .or(board.part("say.on"))
        .waitFor({ state: "attached", timeout: 400 })
        .catch(() => undefined);
    }
  }
  if ((await over.count()) > 0) {
    warmed.add(board.page);
    await tryAny(board, dice);
  }
  return kind;
}
/** Takes the tool for that, and presses any page that one sees. */
async function open(board: Board, dice: Dice): Promise<void> {
  const { tree } = readText((await board.kept()).text);
  const [page] = (await board.hold(dice.pick(tree.boxes)?.name ?? "")) ?? [];
  if (page && isIn(board, page)) {
    await board
      .part("tools")
      .getByRole("button", { name: "Try", exact: true })
      .dispatchEvent("click");
    await board.press(page);
  }
}
/** Whether the browser still has the history entry that `Trying` pushed for the open page. */
const hasTryStep = (board: Board): Promise<boolean> =>
  board.page.evaluate(() => {
    const state: unknown = history.state;
    return typeof state === "object" && state !== null && "quickdraw-over" in state;
  });
/** The hand has opened a page. So it presses and types whatever is there, and then goes back to the board. */
async function tryAny(board: Board, dice: Dice): Promise<void> {
  const { page, isFinger } = board;
  const over = board.part("over");
  const live = board.part("over:not([inert])");
  const fields = live.getByRole("textbox");
  for (let k = dice.below(8); k > 0 && (await live.count()) > 0; k--) {
    const count = await fields.count();
    if (count > 0 && dice.next() < 0.3) {
      await fields.nth(dice.below(count)).focus();
      await page.keyboard.type(dice.pick(WORDS));
      await page.keyboard.press(dice.pick(["Enter", "Tab"]));
    } else {
      // One of them is the small one that leads back.
      await pressAny(live.locator("button:visible, a:visible, [data-press]:visible"), dice);
    }
  }
  if (!isFinger && (await live.count()) > 0 && dice.next() < 0.3 && (await hasTryStep(board))) {
    await page.goBack();
    await board.rest();
  }
  // Escape closes one thing after the other: a dialog, the list of what else there is to see, and then the page.
  for (let k = 0; k < 9 && (await live.count()) > 0; k++) {
    await page.keyboard.press("Escape");
    await board.rest();
  }
  await expect(over).toHaveCount(0);
}
async function move(board: Board, kind: Kind, dice: Dice, somewhere: () => Point): Promise<void> {
  const { page } = board;
  const [from, to] = [somewhere(), somewhere()];
  switch (kind) {
    case "pull":
      await chooseAny(board, dice);
      return pullAny(board, from, to);
    case "line":
      await chooseAny(board, dice);
      return board.pull(from, dice.next() < 0.5 ? [to[0], from[1] + 3] : [from[0] + 3, to[1]], 3);
    case "press":
      await chooseAny(board, dice);
      return board.press(from);
    case "type":
      await page.keyboard.press("Enter");
      await page.keyboard.type(dice.pick(WORDS));
      return page.keyboard.press(dice.pick(["Enter", "Enter", "Escape"]));
    case "key":
      return page.keyboard.press(dice.pick(KEYS));
    case "back":
      return page.keyboard.press(dice.pick(["Control+z", "Control+z", "Control+Shift+z"]));
    case "bar":
      await ownClipboard(board);
      return pressAny(board.part("bar").getByRole("button"), dice);
    case "space":
      await chooseAny(board, dice);
      return pushMidway(board, from, to, somewhere());
    case "dot":
      return pullOut(board, dice, to);
    case "arrow":
      for (const key of [">", dice.pick(WAYS), dice.pick(WAYS), "Enter"]) {
        await page.keyboard.press(key);
      }
      return page.keyboard.press(dice.pick(["x", "Enter", "Escape"]));
    default:
      return OTHERS[kind](board, dice, from, to);
  }
}
/** What takes more than one step by itself. */
const OTHERS = {
  ...{ zoom, word: say, state: turn, edit, several, try: open, carry, look: pullLook },
  talk: (board: Board, dice: Dice) => pressAny(board.part("board").locator(TALKS), dice),
} as const;
/** Any tool, but as often as not it stays the one that it is. */
async function chooseAny(board: Board, dice: Dice): Promise<void> {
  if (dice.next() < 0.5) {
    return;
  }
  await (board.isFinger
    ? pressAny(board.part("tools").getByRole("button"), dice)
    : board.page.keyboard.press(dice.pick(TOOLS)));
}
/** Now and then somebody presses the key meanwhile that lets go of whatever it snaps to. */
async function pullAny(board: Board, from: Point, to: Point): Promise<void> {
  const isLoose = Math.round(from[0]) % 4 === 0;
  if (!isLoose) {
    return board.pull(from, to, 3);
  }
  const { keyboard } = board.page;
  await board.down(from);
  await board.move(from, to, 2);
  await keyboard.down("Alt");
  await board.move(to, [to[0] + 3, to[1] - 2], 1);
  await board.up();
  return keyboard.up("Alt");
}
/** Holds the space in the middle of whatever it is, and lets it go again. */
async function pushMidway(board: Board, from: Point, by: Point, to: Point): Promise<void> {
  const { keyboard } = board.page;
  await board.down(from);
  await board.move(from, by, 2);
  await keyboard.down(" ");
  await board.move(by, to, 2);
  await keyboard.up(" ");
  await board.move(to, by, 2);
  await board.up();
}
async function pressAny(buttons: Locator, dice: Dice): Promise<void> {
  const count = await buttons.count();
  if (count > 0) {
    await buttons.nth(dice.below(count)).dispatchEvent("click", { detail: 1 });
  }
}
/** Presses anything in the editor, or types in it. Whatever is open beside it comes first, and sometimes one only looks. */
async function edit(board: Board, dice: Dice): Promise<void> {
  const { keyboard } = board.page;
  const within = board.part("board");
  const listed = within.locator(".popup button");
  if ((await within.locator(EDITS).count()) === 0) {
    await keyboard.press("e");
  }
  const fields = within.locator(FIELDS);
  const count = await fields.count();
  if (count > 0 && dice.next() < 0.4) {
    const field = fields.nth(dice.below(count));
    await field.evaluate((one: HTMLElement) => one.focus());
    if (dice.next() < 0.6) {
      await keyboard.type(dice.pick([...WORDS, ...NUMBERS]));
    } else {
      await keyboard.press(dice.pick(["ArrowUp", "Shift+ArrowDown", "ArrowDown"]));
    }
    return keyboard.press(dice.pick(["Enter", "Enter", "Tab", "Escape"]));
  }
  await ownClipboard(board);
  await pressAny(within.locator(EDITS), dice);
  if ((await listed.count()) > 0) {
    await keyboard.press(dice.pick(WAYS));
    return dice.next() < 0.7 ? pressAny(listed, dice) : keyboard.press("Escape");
  }
  return undefined;
}
/**
 * Takes one more or lets it go, or pulls a frame around some, and then does something with all of them. A finger has two
 * buttons for that.
 */
async function several(board: Board, dice: Dice, from: Point, to: Point): Promise<void> {
  const { keyboard } = board.page;
  await select(board);
  await (board.isFinger ? pressAny(board.button("Several"), dice) : keyboard.down("Shift"));
  for (const at of [from, to]) {
    if (dice.next() < 0.5) {
      await board.press(at);
    } else {
      await board.pull(at, [at[0] + dice.from(-200, 200), at[1] + dice.from(-200, 200)], 3);
    }
  }
  await (board.isFinger ? pressAny(board.button("Done"), dice) : keyboard.up("Shift"));
  const next = dice.next();
  if (next < 0.4) {
    return board.pull(dice.pick([from, to]), [dice.from(20, 340), dice.from(20, 500)], 3);
  }
  if (next < 0.5) {
    return keyboard.press("ControlOrMeta+a");
  }
  await ownClipboard(board);
  return next < 0.8
    ? pressAny(board.bar("Selected").getByRole("button"), dice)
    : keyboard.press(dice.pick(["Delete", "Control+d", "Escape"]));
}
/** With any other tool, a press makes something, and doesn't mean what is there. */
const select = (board: Board): Promise<void> =>
  board
    .part("tools")
    .getByRole("button", { name: "Select", exact: true })
    .dispatchEvent("click", { detail: 1 });
/**
 * Presses the word for any state on the board, and comes closer for that. When it hits none, it takes any box, and gives
 * that one a new state or says that there are many of it.
 */
async function turn(board: Board, dice: Dice): Promise<void> {
  const { keyboard } = board.page;
  await select(board);
  const all = entries(readText((await board.kept()).text).tree);
  const words = all.flatMap(({ path, box: { inside = [] } }) =>
    inside.flatMap(({ onlyIn }) => (onlyIn === undefined ? [] : [`${path}: ${onlyIn}`])),
  );
  if (words.length > 0) {
    const state = dice.pick(words);
    if (!(await board.hold(state))) {
      await board.look(state.split(/[.:]/)[0] ?? "");
    }
    const [word] = (await board.hold(state)) ?? [];
    if (word && isIn(board, word)) {
      return board.press(word);
    }
  }
  const [box] = (await board.hold(dice.pick(all)?.path ?? "")) ?? [];
  if (box && isIn(board, box)) {
    await board.press(box);
  }
  const button = board.button(dice.next() < 0.3 ? "Many" : "States");
  if ((await button.count()) === 0) {
    // On a phone, it's behind that.
    await pressAny(board.button("More"), dice);
  }
  await pressAny(button, dice);
  if ((await board.button("New state").count()) > 0) {
    await pressAny(board.button("New state"), dice);
    await keyboard.type(dice.pick(STATES));
    await keyboard.press("Enter");
  }
  return undefined;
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
  board.part("board").evaluate(() => {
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
  const [box, dot] = (await board.hold(path)) ?? [];
  if (box && dot && isIn(board, box) && isIn(board, dot)) {
    await board.press(box);
    await board.pull(dot, to, 3);
  }
}
/** Pulls any box somewhere else. By its name, a small one comes as often as a large one, and so does one that shows a part. */
async function carry(board: Board, dice: Dice, _from: Point, to: Point): Promise<void> {
  await select(board);
  const { tree } = readText((await board.kept()).text);
  const inside = entries(tree).filter(({ parent }) => parent);
  const path = inside.length > 0 ? dice.pick(inside).path : "";
  if (path !== "" && !(await board.hold(path))) {
    await board.look(path.split(".")[0] ?? "");
  }
  const [box] = (await board.hold(path)) ?? [];
  if (box && isIn(board, box)) {
    await board.pull(box, to, 3);
  }
}
/**
 * Pulls any look of any part onto any page or part, once both are in the window. They stand in a line beside it. Where there is none,
 * it's a pull as any other.
 */
async function pullLook(board: Board, dice: Dice): Promise<void> {
  await select(board);
  const { boxes } = readText((await board.kept()).text).tree;
  const parts = boxes.filter(isForPages);
  if (parts.length === 0) {
    return;
  }
  await board.look("");
  await board.quiet();
  const part = await board.see(dice.pick(parts).name);
  const onto = await board.see(dice.pick(boxes).name);
  const away = 1.1 + dice.next() * 2.5;
  const look = part && ([part.x + part.wide * away, part.y + part.high * 0.2] as const);
  if (look && onto && isIn(board, look)) {
    const to = [onto.x + onto.wide * dice.next(), onto.y + onto.high * dice.next()] as const;
    await board.pull(look, to, 3);
  }
}
/** Whether a point is in the window, and not at its edge or below the bar. */
function isIn({ page }: Board, [x, y]: Point): boolean {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  return x > 10 && x < width - 10 && y > 10 && y < height - 80;
}
/** A page that lies on the board from then on, for whoever wants to select something else. */
const ELSEWHERE = "Elsewhere";
/**
 * Which states somebody looks at is only in their own window, and gone with it. So before two windows can show the same,
 * every box has to be there in all of them. These changes do that, and then `letGo` on each of the boards.
 */
export function inAllStates(text: string): readonly Change[] {
  const { tree } = readText(text);
  const late = entries(tree).filter(({ box }) => box.onlyIn !== undefined);
  const page = { name: ELSEWHERE, kind: "screen", wide: 390, high: 844 } as const;
  const isThere = tree.boxes.some(({ name }) => name === ELSEWHERE);
  return [
    ...late.map(({ path }): Change => ({ do: "set", box: path, facts: {}, not: ["onlyIn"] })),
    ...(isThere ? [] : [{ do: "add", into: "", box: page } as const]),
  ];
}
/** A state in which nothing is stays for as long as somebody has selected nothing else. */
export async function letGo(board: Board): Promise<void> {
  await select(board);
  await board.look(ELSEWHERE);
  await board.press(await board.spot(ELSEWHERE));
  for (let k = 0; k < 2; k++) {
    await board.page.keyboard.press("Escape");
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
