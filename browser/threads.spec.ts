// What people and agents say to each other beside the drawing. Ada and Ben have the same board, each in a window of
// their own, and Ada's agent draws and talks there.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { TalkRoom, Who } from "#board/index";
import { Board, keyboardOf } from "./board";

const TEXT = `Hoard: screen, 390 x 844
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
const WINDOWS = { mouse: { width: 2562, height: 800 }, finger: { width: 390, height: 1562 } };
const HANDS = ["mouse", "finger"] as const;
type Hand = (typeof HANDS)[number];
type Said = Parameters<TalkRoom["say"]>[1];

/** What the page gives to the console. */
interface Bench {
  readonly agent: {
    readonly who: Who;
    readonly table: { readonly talks: TalkRoom };
    readonly hand: (hand: object) => void;
  };
  readonly seats: readonly {
    readonly who: Who;
    readonly turn: (isUp: boolean) => void;
    readonly let: (canDraw: boolean) => void;
  }[];
}
async function open(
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
const tell = (page: Page, word: Said, by: "agent" | "Ben" = "agent"): Promise<void> =>
  page.evaluate(
    ([said, who]) => {
      const { agent, seats } = window as unknown as Bench;
      const [, ben] = seats;
      agent.table.talks.say(who === "Ben" && ben ? ben.who : agent.who, said);
    },
    [word, by] as const,
  );
const agentDoes = (page: Page, hand: object): Promise<void> =>
  page.evaluate((now) => (window as unknown as Bench).agent.hand(now), hand);
/** Cuts the line of the first window, or puts it back. */
const turn = (page: Page, isUp: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Bench).seats[0]?.turn(is), isUp);

const field = (board: Board): Locator => board.part("threads textarea");
const words = (board: Board): Locator => board.part("word p");
/** The signs above the field. */
const signs = (board: Board): Locator => board.part("write .sign");
const pins = (board: Board): Locator => board.part("pins .pin");
const threads = (board: Board): Locator => board.part("talks");
/** With whatever this hand is. */
async function press(board: Board, part: Locator): Promise<void> {
  const { x, y, width, height } = (await part.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await board.press([x + width / 2, y + height / 2]);
}
/** How far this pin is from the upper right corner of a box. */
async function far(board: Board, pin: Locator, name: string): Promise<number> {
  const { x, y, width, height } = (await pin.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  const box = await board.where(name);
  return Math.hypot(x + width / 2 - box.x - box.wide, y + height / 2 - box.y);
}
/** Begins a word at this box: with a key, or with the bar. */
async function begin(board: Board, page: Page, name?: string): Promise<void> {
  if (name !== undefined) {
    await board.press(await board.spot(name));
  }
  if (board.isFinger) {
    await press(board, board.button("Say something"));
  } else {
    await page.keyboard.press("/");
  }
  await expect(field(board)).toBeFocused();
}
const errorsOf = (...boards: readonly Board[]): readonly string[] =>
  boards.flatMap(({ errors }) => errors);

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const hand of HANDS) {
  test(`one points at boxes while one writes, and everybody sees their numbers: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada, ben] = await open(page, browserName, hand);
    const before = await ada.kept();
    await begin(ada, page, "Hoard.Dragon");
    await expect(signs(ada)).toHaveText(["Dragon"]);
    // A press adds a box, another one takes it off, and what is selected stays that.
    await ada.press(await ada.spot("Hoard.Coins"));
    await ada.press(await ada.spot("Raid.Troll"));
    await expect(signs(ada)).toHaveText(["Dragon", "Coins", "Troll"]);
    await expect(pins(ada)).toHaveCount(3);
    await ada.press(await ada.spot("Hoard.Coins"));
    await expect(signs(ada)).toHaveText(["Dragon", "Troll"]);
    await expect(ada.part("bar .name").first()).toHaveText("Dragon");
    await expect(field(ada)).toBeFocused();
    await ada.type("Make these alike");
    await expect(words(ada)).toHaveText(["Make these alike"]);
    await expect(ada.part("word .sign")).toHaveText(["1Dragon", "2Troll"]);
    await expect(pins(ada)).toHaveText(["1", "2"]);
    expect(await far(ada, pins(ada).first(), "Hoard.Dragon")).toBeLessThan(1);
    expect(await far(ada, pins(ada).last(), "Raid.Troll")).toBeLessThan(1);
    await expect(signs(ada)).toHaveCount(0);
    // The next word goes into the same thread, and a box keeps its number.
    await ada.press(await ada.spot("Hoard.Coins"));
    await ada.press(await ada.spot("Raid.Troll"));
    await ada.type("Or [2] like this");
    await expect(ada.part("word").last().locator(".sign")).toHaveText(["3Coins"]);
    await expect(words(ada).last()).toHaveText("Or 2 like this");
    // Ben sees that there's something, and nothing of it on the board.
    await expect(threads(ben)).toHaveAccessibleName("Threads, 2 new");
    await expect(pins(ben)).toHaveCount(0);
    await press(ben, threads(ben));
    await expect(words(ben)).toHaveText(["Make these alike", "Or 2 like this"]);
    await expect(ben.part("word .who b")).toHaveText(["Ada"]);
    await expect(pins(ben)).toHaveText(["1", "2", "3"]);
    await expect(threads(ben)).toHaveAccessibleName("Threads");
    await press(ben, ben.button("Close"));
    await expect(pins(ben)).toHaveCount(0);
    // None of it is in the drawing, and there's nothing to take back.
    expect(await ada.kept()).toEqual(before);
    await expect(ada.button("Undo")).toHaveAttribute("aria-disabled", "true");
    expect(errorsOf(ada, ben)).toEqual([]);
  });
}

test("one key goes to the field from anywhere, and another one back in two steps", async ({
  page,
}) => {
  const [ada] = await open(page);
  // In a name, it's a letter like any other.
  await ada.press(await ada.spot("Hoard.Coins"));
  await page.keyboard.press("Enter");
  await page.keyboard.type("Coins/gems");
  await expect(ada.part("board > textarea")).toHaveValue("Coins/gems");
  await expect(ada.part("threads")).toBeHidden();
  await page.keyboard.press("Enter");
  await page.keyboard.press("/");
  await expect(signs(ada)).toHaveText(["Coins gems"]);
  await page.keyboard.type("Is this right/wrong");
  await page.keyboard.press("Escape");
  await expect(ada.part("board")).toBeFocused();
  await expect(field(ada)).toHaveValue("Is this right/wrong");
  // The keys are for the board now, and for what is selected there.
  await page.keyboard.press("Control+d");
  await expect.poll(() => ada.isShown("Hoard.Coins gems 2")).toBe(true);
  await page.keyboard.press("/");
  await expect(signs(ada)).toHaveText(["Coins gems", "Coins gems 2"]);
  await page.keyboard.press("Enter");
  await expect(words(ada)).toHaveText("Is this right/wrong");
  await page.keyboard.press("Escape");
  await expect(ada.part("threads")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ada.part("threads")).toBeHidden();
  // The box is still selected. That was the third thing, and this press ends it.
  await expect(ada.button("Name: Coins gems 2")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ada.button("Name: Hoard")).toBeVisible();
  // With the panel closed, it begins another thread, also from a button of the bar.
  await page.keyboard.press("Escape");
  await ada.button("Whole board").focus();
  await page.keyboard.press("/");
  await expect(ada.part("row")).toHaveCount(1);
  await expect(field(ada)).toHaveAccessibleName("Begin a thread");
  // Whoever selects something after that means the board first.
  await page.keyboard.press("Escape");
  await ada.press(await ada.spot("Raid.Troll"));
  await page.keyboard.press("Escape");
  await expect(ada.button("Name: Raid")).toBeVisible();
  await expect(ada.part("threads")).toBeVisible();
  expect(ada.errors).toEqual([]);
});

test("whoever draws or presses the bar in between is at the board again", async ({ page }) => {
  const [ada] = await open(page);
  await begin(ada, page, "Hoard.Dragon");
  await page.keyboard.type("Here is one: ");
  await ada.pull(await ada.spot("Raid", 0.1, 0.5), await ada.spot("Raid", 0.6, 0.7));
  await expect(ada.part("board")).toBeFocused();
  await ada.type("Lair");
  await expect.poll(() => ada.isShown("Raid.Lair")).toBe(true);
  await expect(field(ada)).toHaveValue("Here is one: ");
  await page.keyboard.press("/");
  await expect(signs(ada)).toHaveText(["Dragon", "Lair"]);
  // First its name, and then the box itself.
  await ada.button("Undo").click();
  await expect(ada.part("board")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(signs(ada)).toHaveText(["Dragon"]);
  await expect(pins(ada)).toHaveCount(1);
  await page.keyboard.press("Control+Shift+z");
  await page.keyboard.press("Control+Shift+z");
  await expect(pins(ada)).toHaveCount(2);
  // A press beside all boxes ends it as well.
  await page.keyboard.press("/");
  await expect(field(ada)).toBeFocused();
  await ada.press([40, 400]);
  await expect(ada.part("board")).toBeFocused();
  await expect(signs(ada)).toHaveText(["Dragon", "Lair"]);
  expect(ada.errors).toEqual([]);
});

test("from a pin in a word to its box, and from a pin on the board to its word", async ({
  page,
}) => {
  const [ada] = await open(page);
  const says = "Four things: [1] is large, [2] is hidden, and [7] is nothing.";
  const on = ["Hoard.Dragon", "Raid.Map.Cave"];
  await tell(page, { id: "0", thread: "a", says, on });
  for (let k = 1; k <= 30; k++) {
    await tell(page, { id: `${k}`, thread: "a", says: `And another ${k}` });
  }
  await tell(page, { id: "last", thread: "a", says: "Look at [2] once more" });
  await press(ada, threads(ada));
  await expect(words(ada)).toHaveCount(32);
  await expect(words(ada).first()).toHaveText(
    "Four things: 1 is large, 2 is hidden, and [7] is nothing.",
  );
  await expect(words(ada).last()).toBeInViewport({ ratio: 1 });
  await expect(words(ada).first()).not.toBeInViewport();
  // This one lies on top of its page, and is hidden until somebody wants to see it.
  await expect(pins(ada).last()).toBeHidden();
  await words(ada).last().getByRole("button", { name: "2: Cave" }).click();
  await expect.poll(() => ada.isShown("Raid.Map.Cave")).toBe(true);
  await expect(ada.button("Name: Cave")).toBeVisible();
  await expect(pins(ada).last()).toBeVisible();
  expect(await far(ada, pins(ada).last(), "Raid.Map.Cave")).toBeLessThan(1);
  // The way back.
  await pins(ada).first().click();
  await expect(words(ada).first()).toBeInViewport({ ratio: 1 });
  await expect(ada.part("word").first()).toHaveClass(/found/);
  expect(ada.errors).toEqual([]);
});

test("a pin stays with its box, whatever that is called, and says when it has gone", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await begin(ada, page, "Hoard.Coins");
  await ada.press(await ada.spot("Hoard.Dragon"));
  await ada.type("What about [1] and the other one?");
  await expect(pins(ada)).toHaveText(["1", "2"]);
  // Somebody else gives it another name, while one is about to point at it once more.
  await ada.press(await ada.spot("Hoard.Dragon"));
  await ben.press(await ben.spot("Hoard.Dragon"));
  await page.keyboard.press("Enter");
  await ben.type("Wyrm");
  await expect(signs(ada)).toHaveText(["Wyrm"]);
  await expect(ada.part("word .sign")).toHaveText(["2Wyrm"]);
  expect(await far(ada, pins(ada).last(), "Hoard.Wyrm")).toBeLessThan(1);
  // It goes to another page, and then it's gone.
  await ben.pull(await ben.spot("Hoard.Wyrm"), await ben.spot("Raid", 0.5, 0.9));
  await expect.poll(() => ada.isShown("Raid.Wyrm")).toBe(true);
  expect(await far(ada, pins(ada).last(), "Raid.Wyrm")).toBeLessThan(1);
  await page.keyboard.press("Delete");
  await expect(ada.part("word .sign")).toHaveText(["2is gone"]);
  await expect(pins(ada)).toHaveText(["1"]);
  await expect(ada.button("2 is gone")).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Control+z");
  await expect(ada.part("word .sign")).toHaveText(["2Wyrm"]);
  await expect(pins(ada).last()).toHaveText("2");
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("an agent has heard it, and says what it does in the thread that it's about", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await agentDoes(page, { does: "waits" });
  await tell(page, { id: "1", thread: "old", says: "I have drawn two pages." });
  await ada.press([40, 400]);
  await begin(ada, page);
  await ada.type("Mock the tabs next");
  const doing = ada.part("doing");
  await expect(doing).toHaveText("Ada's agent is thinking");
  await press(ben, threads(ben));
  // He sees it in the list, at the right thread.
  await expect(ben.part("row")).toHaveCount(2);
  await expect(ben.part("row span").first()).toHaveText("Ada's agent is thinking");
  await expect(ben.part("row span").last()).toHaveText("Ada's agent: I have drawn two pages.");
  await agentDoes(page, { does: "looks", box: "Hoard.Tabs.Magic" });
  await expect(doing).toHaveText("Ada's agent is looking at Magic");
  await page.evaluate(() => {
    const { agent } = window as unknown as {
      agent: { page: string; at: number; send: (sent: object) => Promise<unknown> };
    };
    const box = { name: "Spell book", kind: "screen", wide: 390, high: 844 };
    const changes = [{ do: "add", box }];
    void agent.send({ id: "drawn", page: agent.page, at: agent.at, changes });
  });
  await expect(doing).toHaveText("Ada's agent is drawing Spell book");
  await tell(page, { id: "2", thread: "old", says: "Something else" });
  await agentDoes(page, { does: "waits" });
  await expect(doing).toHaveText("", { timeout: 8000 });
  expect(errorsOf(ada, ben)).toEqual([]);
});

for (const hand of HANDS) {
  test(`a question is a word in a thread, and the next word answers it: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada, ben] = await open(page, browserName, hand);
    const says = "How large is [1] at most?";
    await tell(page, { id: "1", thread: "a", says, on: ["Hoard.Coins"], asks: true });
    const asked = ada.part("asked button");
    await expect(asked).toHaveText("Ada's agent asks: How large is Coins at most?");
    await expect(threads(ada)).toHaveAccessibleName("Threads, 1 new");
    await expect(ada.part("bubble")).toHaveCount(0);
    await expect(pins(ada)).toHaveCount(0);
    // One press, and one can answer.
    await press(ada, asked);
    await expect(asked).toHaveCount(0);
    await expect(field(ada)).toBeFocused();
    await expect(field(ada)).toHaveAccessibleName("Answer");
    await expect(pins(ada)).toHaveText(["1"]);
    await expect(ada.part("word")).toHaveClass(/asks/);
    await ada.type("4,210 coins");
    await expect(words(ada)).toHaveText(["How large is 1 at most?", "4,210 coins"]);
    await expect(field(ada)).toHaveAccessibleName("Say something");
    // Somebody else has answered. So nobody asks him any more, but it's new to him.
    await expect(ben.part("asked button")).toHaveCount(0, { timeout: 12_000 });
    await expect(threads(ben)).toHaveAccessibleName("Threads, 2 new");
    expect((await ada.kept()).says).toEqual([]);
    expect(errorsOf(ada, ben)).toEqual([]);
  });
}

test("on a phone, it's a sheet above the keyboard, and the box stays in sight above that", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const cover = await keyboardOf(page);
  const board = await Board.with(page, TEXT.slice(0, TEXT.indexOf("Raid")));
  const edges = async (part: string): Promise<readonly [number, number]> => {
    const { y, height } = (await board.part(part).boundingBox()) ?? { y: 0, height: 0 };
    return [y, y + height];
  };
  const isAbove = async (name: string): Promise<boolean> => {
    const { y, high } = await board.where(name);
    return y > 40 && y + high < (await edges("threads"))[0];
  };
  // At the lower end of the page, where the sheet is going to be.
  await board.press(await board.spot("Hoard.Tabs.Magic"));
  await board.button("Say something").click();
  await expect(field(board)).toBeFocused();
  expect(await edges("threads")).toEqual([390, 780]);
  await expect.poll(() => isAbove("Hoard.Tabs.Magic")).toBe(true);
  // The keyboard comes, and both go up.
  await cover(330);
  await expect.poll(async () => (await edges("threads"))[1]).toBe(450);
  await expect.poll(async () => (await edges("write"))[1]).toBe(450);
  await expect.poll(() => isAbove("Hoard.Tabs.Magic")).toBe(true);
  await board.type("What does it cost?");
  await expect(words(board)).toBeInViewport({ ratio: 1 });
  await cover(0);
  await expect.poll(async () => (await edges("threads"))[1]).toBe(780);
  // Its button is always there, and closes it as well.
  await threads(board).click();
  await expect(board.part("threads")).toBeHidden();
  await page.keyboard.press("Home");
  await board.rest();
  await threads(board).click();
  // It goes on where one was, and the box comes into sight once more.
  await expect(words(board)).toHaveText("What does it cost?");
  await expect.poll(() => isAbove("Hoard.Tabs.Magic")).toBe(true);
  await expect(field(board)).not.toBeFocused();
  expect(board.errors).toEqual([]);
});

test("words are only words, and only a safe address is a link", async ({ page }) => {
  const [ada] = await open(page);
  const says = `<img src=x onerror="document.title='broken'"> <b>bold</b> https://a.example/b?c=1, http://b.example javascript:alert(1)`;
  await tell(page, { id: "1", thread: "a", says, asks: true });
  await expect(ada.part("asked button")).toContainText("<b>bold</b>");
  await tell(page, {
    id: "2",
    thread: "b",
    says: "https://a.example/ [1]",
    on: ["Hoard.Tabs.Gold"],
  });
  await threads(ada).click();
  await expect(ada.part("row b")).toHaveText(["https://a.example/ Gold", /^<img src=x/]);
  await ada.part("row").last().click();
  await expect(words(ada)).toHaveText(says);
  await expect(ada.part("threads").locator("img, p b")).toHaveCount(0);
  const links = ada.part("threads a");
  await expect(links).toHaveText(["https://a.example/b?c=1"]);
  await expect(links).toHaveAttribute("href", "https://a.example/b?c=1");
  await expect(links).toHaveAttribute("rel", "noopener noreferrer");
  expect(await ada.part("board").evaluate(() => document.title)).not.toBe("broken");
  // One's own words as well.
  await field(ada).fill("<i>Hm</i>");
  await page.keyboard.press("Enter");
  await expect(words(ada).last()).toHaveText("<i>Hm</i>");
  expect(ada.errors).toEqual([]);
});

test("a word that hasn't arrived stays there, and goes once more", async ({ page }) => {
  const [ada, ben] = await open(page);
  await turn(page, false);
  await begin(ada, page, "Hoard.Dragon");
  await ada.type("Is anybody there?");
  const word = ada.part("word");
  await expect(word).toHaveClass(/lost/);
  await expect(word.locator(".sign")).toHaveText(["Dragon"]);
  await expect(pins(ada)).toHaveText([""]);
  await ada.button("Try again").click();
  await expect(word).toHaveClass(/lost/);
  // Meanwhile, one can look at others and come back.
  await ada.button("All threads").click();
  await expect(ada.part("row b")).toHaveText(["Is anybody there?"]);
  await ada.part("row").click();
  await turn(page, true);
  await ada.button("Try again").click();
  await expect(word).not.toHaveClass(/lost|goes/);
  await expect(word.locator(".sign")).toHaveText(["1Dragon"]);
  await expect(words(ada)).toHaveCount(1);
  await expect(threads(ben)).toHaveAccessibleName("Threads, 1 new");
  // What the others have said while the line was cut comes along with it.
  await turn(page, false);
  const thread = await page.evaluate(
    () => (window as unknown as Bench).agent.table.talks.threads[0]?.id ?? "",
  );
  await tell(page, { id: "2", thread, says: "I am" }, "Ben");
  await page.waitForTimeout(100);
  await expect(words(ada)).toHaveCount(1);
  await turn(page, true);
  await expect(words(ada)).toHaveText(["Is anybody there?", "I am"]);
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("a thread gets another name, is done, and is opened again", async ({ page }) => {
  const [ada, ben] = await open(page);
  await tell(page, { id: "1", thread: "a", says: "I have looked at [1]", on: ["Hoard.Dragon"] });
  await tell(page, { id: "2", thread: "b", says: "And something else" });
  await threads(ada).click();
  await expect(ada.part("row b")).toHaveText(["And something else", "I have looked at Dragon"]);
  await ada.part("row").last().click();
  const title = ada.part("title");
  await expect(title).toHaveValue("I have looked at Dragon");
  await title.click();
  await title.fill("Never mind");
  await page.keyboard.press("Escape");
  await expect(title).toHaveValue("I have looked at Dragon");
  await expect(ada.part("board")).toBeFocused();
  await title.fill("The dragon");
  await page.keyboard.press("Enter");
  await threads(ben).click();
  await expect(ben.part("row b")).toHaveText(["And something else", "The dragon"]);
  // New words elsewhere show at the way back.
  await expect(ada.button("All threads, 1 new")).toBeVisible();
  await ada.button("Done").click();
  await expect(ada.part("row b")).toHaveText(["And something else"]);
  await expect(pins(ada)).toHaveCount(0);
  await expect(ben.part("fold")).toHaveText("1 done");
  await ada.part("fold").click();
  await ada.part("row").last().click();
  await expect(ada.button("Done")).toHaveAttribute("aria-pressed", "true");
  await ada.button("Done").click();
  await expect(ada.button("Done")).toHaveAttribute("aria-pressed", "false");
  await expect(ben.part("fold")).toHaveCount(0);
  await expect(ben.part("row")).toHaveCount(2);
  // A name that hasn't arrived isn't one.
  await turn(page, false);
  await title.fill("Lost");
  await page.keyboard.press("Enter");
  await expect(ada.part("say")).toContainText("That hasn't arrived");
  await expect(title).toHaveValue("The dragon");
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("whoever reads further up stays there, and hears of new words", async ({ page }) => {
  const [ada] = await open(page);
  for (let k = 1; k <= 40; k++) {
    await tell(page, { id: `${k}`, thread: "a", says: `Number ${k}` });
  }
  await threads(ada).click();
  await expect(words(ada).last()).toBeInViewport({ ratio: 1 });
  await tell(page, { id: "41", thread: "a", says: "Number 41" });
  await expect(words(ada).last()).toHaveText("Number 41");
  await expect(words(ada).last()).toBeInViewport({ ratio: 1 });
  const log = ada.part("log");
  await log.evaluate((element) => {
    element.scrollTop = 0;
  });
  await tell(page, { id: "42", thread: "a", says: "Number 42" });
  await expect(ada.button("New words")).toBeVisible();
  expect(await log.evaluate(({ scrollTop }) => scrollTop)).toBe(0);
  await ada.button("New words").click();
  await expect(words(ada).last()).toBeInViewport({ ratio: 1 });
  await expect(ada.button("New words")).toBeHidden();
  // Whoever says something themselves wants to see that. And wherever one is in there, letters are for the field.
  await log.evaluate((element) => {
    element.scrollTop = 0;
  });
  await ada.type("I see");
  await expect(words(ada).last()).toHaveText("I see");
  await expect(words(ada).last()).toBeInViewport({ ratio: 1 });
  expect(ada.errors).toEqual([]);
});

test("a panel in the way of nobody: following goes on, and the box comes out from below it", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await agentDoes(page, { does: "thinks" });
  await ben.button("Follow Ada's agent").click();
  await threads(ben).click();
  await page.keyboard.type("Good");
  await expect(field(ben)).toHaveValue("Good");
  // The first Escape is for the field. The next one ends what came first.
  await page.keyboard.press("Escape");
  await expect(ben.part("board")).toBeFocused();
  await expect(ben.button("You follow Ada's agent")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ben.button("Follow Ada's agent")).toBeVisible();
  await expect(ben.part("threads")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ben.part("threads")).toBeHidden();
  // Push the board until the box is where the panel is going to be.
  await ada.press(await ada.spot("Raid.Troll"));
  const { x, y } = await ada.where("Raid.Troll");
  await page.mouse.move(x + 20, y + 20);
  await page.mouse.wheel(x - 1000, 0);
  await expect.poll(async () => (await ada.where("Raid.Troll")).x).toBeGreaterThan(980);
  await page.keyboard.press("/");
  const panel = await ada.part("threads").boundingBox();
  await expect
    .poll(async () => {
      const box = await ada.where("Raid.Troll");
      return box.x + box.wide < (panel?.x ?? 0);
    })
    .toBe(true);
  // The bar stays free.
  const bar = await ada.part("bar").boundingBox();
  expect((panel?.y ?? 0) + (panel?.height ?? 0)).toBeLessThan(bar?.y ?? 0);
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("whoever may only look reads all of it, and says nothing", async ({ page }) => {
  const [ada, ben] = await open(page);
  await page.evaluate(() => (window as unknown as Bench).seats[1]?.let(false));
  await tell(page, {
    id: "1",
    thread: "a",
    says: "Is [1] right?",
    on: ["Hoard.Dragon"],
    asks: true,
  });
  await ben.press(await ben.spot("Hoard.Coins"));
  await page.keyboard.press("/");
  await expect(ben.part("threads")).toBeVisible();
  await expect(field(ben)).toBeHidden();
  await ben.part("row").click();
  await expect(words(ben)).toHaveText("Is 1 right?");
  await expect(ben.button("Done")).toBeHidden();
  await expect(pins(ben)).toHaveText(["1"]);
  await page.keyboard.type("Hm");
  await expect(words(ben)).toHaveCount(1);
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("an app without threads has nothing of them, and a remark at a box", async ({ page }) => {
  const board = await Board.open(page, false, "?mute");
  await board.pull([40, 80], [280, 560]);
  await expect(threads(board)).toHaveCount(0);
  await page.keyboard.press("/");
  await expect(page.locator("textarea")).toHaveValue("/");
  await page.keyboard.press("Escape");
  await board.button("Say something").click();
  await board.type("For the phone");
  await expect(board.part("bubble")).toContainText("For the phone");
  expect((await board.kept()).says).toEqual(["For the phone"]);
  expect(board.errors).toEqual([]);
});

test("the lab's own board has threads as well, and an agent asks something there", async ({
  page,
}) => {
  const board = await Board.open(page, false, "?new&ask");
  await board.pull([40, 80], [280, 560]);
  await expect(board.part("asked button")).toHaveText(
    "An agent asks: What happens here, and who needs it the most?",
    { timeout: 15_000 },
  );
  await board.part("asked button").click();
  await expect(pins(board)).toHaveText(["1"]);
  await board.type("Everybody who gives lessons");
  await expect(board.part("word .who b")).toHaveText(["An agent", "You"]);
  expect(board.errors).toEqual([]);
});
