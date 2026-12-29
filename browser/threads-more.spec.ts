// The threads on a phone and on a bad line, their names, and an app that has none.
import { expect, test } from "playwright/test";
import { Board, keyboardOf } from "./board";
import {
  agentDoes,
  begin,
  type Bench,
  errorsOf,
  far,
  field,
  open,
  pins,
  signs,
  tell,
  TEXT,
  threads,
  turn,
  words,
} from "./talking";
import { nothingFor, PATIENT } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" } });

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
  // At the lower end of the page, where the sheet is going to be. That stands above the tools.
  await board.choose("Say something");
  await board.press(await board.spot("Hoard.Tabs.Magic"));
  await expect(field(board)).toBeFocused();
  const [top] = await edges("tools");
  const [, low] = await edges("threads");
  expect([low < top, low > top - 12]).toEqual([true, true]);
  await expect.poll(() => isAbove("Hoard.Tabs.Magic")).toBe(true);
  // The keyboard comes, and both go up.
  await cover(330);
  await expect.poll(async () => (await edges("threads"))[1]).toBeLessThanOrEqual(450);
  await expect.poll(async () => (await edges("write"))[1]).toBeLessThanOrEqual(450);
  await expect.poll(() => isAbove("Hoard.Tabs.Magic")).toBe(true);
  await board.type("What does it cost?");
  await expect(words(board)).toBeInViewport({ ratio: 1 });
  await cover(0);
  await expect.poll(async () => (await edges("threads"))[1]).toBe(low);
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
  await nothingFor(page, 100);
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
  // A new word opens it as well, whoever says that.
  await ada.button("Done").click();
  await expect(ben.part("fold")).toHaveText("1 done");
  await tell(page, { id: "3", thread: "a", says: "One more thing" });
  await expect(ben.part("fold")).toHaveCount(0);
  await expect(ada.part("row b").first()).toHaveText("The dragon");
  await ada.part("row").first().click();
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
  // Closing the panel lets go of the thread's words in the page, and opening it again brings them back.
  await expect(words(ada)).toHaveCount(43);
  await threads(ada).click();
  await expect(words(ada)).toHaveCount(0);
  await threads(ada).click();
  await expect(words(ada)).toHaveCount(43);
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
  // The bars stay free.
  for (const bar of await ada.part("bar:not([hidden])").all()) {
    const { x: left = 0, width = 0 } = (await bar.boundingBox()) ?? {};
    expect(left + width).toBeLessThan(panel?.x ?? 0);
  }
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("whoever may only look can say something, but not that somebody else's thread is done", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await page.evaluate(() => (window as unknown as Bench).seats[1]?.let(false));
  await tell(page, { id: "1", thread: "a", says: "Is it right?", asks: true });
  await ben.press(await ben.spot("Hoard.Coins"));
  await page.keyboard.press("/");
  await expect(signs(ben)).toHaveText(["Coins"]);
  await ben.press(await ben.spot("Hoard.Dragon"));
  await ben.type("These two are too small");
  await expect(pins(ben)).toHaveText(["1", "2"]);
  // This one is his own.
  await expect(ben.button("Done")).toBeVisible();
  await expect(ben.part("title")).not.toHaveAttribute("readonly");
  await ben.button(/^All threads/).click();
  await ben.part("row").last().click();
  await expect(ben.button("Done")).toBeHidden();
  await expect(ben.part("title")).toHaveAttribute("readonly");
  await ben.type("I think so");
  await expect(words(ben)).toHaveText(["Is it right?", "I think so"]);
  await expect(threads(ada)).toHaveAccessibleName("Threads, 3 new");
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("an app without threads has nothing of them, and a remark at a box", async ({ page }) => {
  const board = await Board.open(page, false, "?mute");
  await board.draw("Page", [40, 80], [280, 560]);
  await expect(threads(board)).toHaveCount(0);
  await page.keyboard.press("/");
  await expect(page.getByRole("textbox")).toHaveCount(0);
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
  await board.draw("Page", [40, 80], [280, 560]);
  await expect(board.part("asked button")).toHaveText(
    "An agent asks: What happens here, and who needs it the most?",
    PATIENT,
  );
  await board.part("asked button").click();
  await expect(pins(board)).toHaveText(["1"]);
  await board.type("Everybody who gives lessons");
  await expect(board.part("word .who b")).toHaveText(["An agent", "You"]);
  expect(board.errors).toEqual([]);
});

test("on a phone, pins on a full-page box and its page stay clear of the corners and stand beside each other", async ({
  page,
  browserName,
}) => {
  const [ada] = await open(page, browserName, "finger");
  await page.evaluate(async () => {
    const { agent } = window as unknown as Bench & {
      agent: { page: string; at: number; send: (sent: object) => Promise<unknown> };
    };
    await agent.send({
      id: "tall",
      page: agent.page,
      at: agent.at,
      changes: [
        { do: "remove", box: "Hoard.Coins" },
        { do: "remove", box: "Hoard.Tabs" },
        { do: "set", box: "Hoard.Dragon", facts: { high: 820 } },
      ],
    });
  });
  await expect.poll(async () => (await ada.where("Hoard.Dragon")).high).toBeGreaterThan(300);
  await begin(ada, page, "Hoard.Dragon");
  await ada.type("make this bigger");
  await expect(pins(ada)).toHaveText(["1"]);
  const thread = await page.evaluate(
    () => (window as unknown as Bench).agent.table.talks.threads[0]?.id ?? "",
  );
  await tell(page, {
    id: "r1",
    thread,
    says: "How much bigger is that in [2]?",
    on: ["Hoard"],
  });
  await expect(pins(ada)).toHaveText(["1", "2"]);
  await expectPinsClearAndApart(ada);
  // Closing and reopening, and pressing a pin in the thread, also keep both pins clear of the corner.
  await threads(ada).click();
  await expect(ada.part("threads")).toBeHidden();
  await threads(ada).click();
  await expect(pins(ada)).toHaveText(["1", "2"]);
  await expectPinsClearAndApart(ada);
  await ada.part("word .sign").first().click();
  await ada.rest();
  await expectPinsClearAndApart(ada);
  expect(ada.errors).toEqual([]);
});

type Box = NonNullable<Awaited<ReturnType<ReturnType<Board["part"]>["boundingBox"]>>>;
const hits = (a: Box, b: Box): boolean =>
  a.x + a.width > b.x && a.x < b.x + b.width && a.y + a.height > b.y && a.y < b.y + b.height;

async function expectPinsClearAndApart(board: Board): Promise<void> {
  await board.rest();
  const [corner, sheet, one, two] = await Promise.all([
    board.part("corner.end").boundingBox(),
    board.part("threads").boundingBox(),
    pins(board).nth(0).boundingBox(),
    pins(board).nth(1).boundingBox(),
  ]);
  expect(Boolean(corner && sheet && one && two)).toBe(true);
  if (!corner || !sheet || !one || !two) {
    return;
  }
  for (const pin of [one, two]) {
    expect(hits(pin, corner)).toBe(false);
    expect(pin.y).toBeGreaterThanOrEqual(corner.y + corner.height);
    expect(hits(pin, sheet)).toBe(false);
  }
  const apart = Math.hypot(
    one.x + one.width / 2 - (two.x + two.width / 2),
    one.y + one.height / 2 - (two.y + two.height / 2),
  );
  expect(apart).toBeGreaterThanOrEqual(20);
}

test("a thread about a box in another state shows that state, lets a pin switch states, and keeps unseen hands in sight", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await page.evaluate(async () => {
    const { agent } = window as unknown as Bench & {
      agent: { page: string; at: number; send: (sent: object) => Promise<unknown> };
    };
    await agent.send({
      id: "states",
      page: agent.page,
      at: agent.at,
      changes: [
        { do: "add", into: "Hoard.Dragon", box: { name: "Row", high: 60, onlyIn: "filled" } },
        {
          do: "add",
          into: "Hoard.Dragon",
          box: { name: "Hint", kind: "text", words: "Nothing here yet", onlyIn: "empty" },
        },
      ],
    });
  });
  await expect.poll(() => ada.isShown("Hoard.Dragon.Row")).toBe(true);
  expect(await ada.isShown("Hoard.Dragon.Hint")).toBe(false);

  // An agent working in the hidden "empty" state stands at the nearest visible box around it.
  await agentDoes(page, { box: "Hoard.Dragon.Hint", does: "types" });
  const tag = ada.part("tag:not([hidden])");
  await expect(tag).toHaveText("Ada's agent is typing");
  await expect(tag).toBeVisible();
  const [dragonBox, tagBox] = [await ada.where("Hoard.Dragon"), await tag.boundingBox()];
  expect(
    Math.abs((tagBox?.x ?? 0) + (tagBox?.width ?? 0) - (dragonBox.x + dragonBox.wide)),
  ).toBeLessThan(8);
  await agentDoes(page, { does: "waits" });

  // A thread whose newest pin is in "empty" shows "empty" to whoever opens it, and only to them.
  await tell(page, {
    id: "st1",
    thread: "states",
    says: "Compare [1] with [2] when empty.",
    on: ["Hoard.Dragon.Row", "Hoard.Dragon.Hint"],
  });
  await threads(ada).click();
  await expect.poll(() => ada.isShown("Hoard.Dragon.Hint")).toBe(true);
  expect(await ada.isShown("Hoard.Dragon.Row")).toBe(false);
  expect(await ben.isShown("Hoard.Dragon.Row")).toBe(true);
  expect(await ben.isShown("Hoard.Dragon.Hint")).toBe(false);

  // Pressing pin 1 shows its "filled" state, and pressing pin 2 returns to "empty".
  await words(ada).first().getByRole("button", { name: "1: Row" }).click();
  await expect.poll(() => ada.isShown("Hoard.Dragon.Row")).toBe(true);
  expect(await ada.isShown("Hoard.Dragon.Hint")).toBe(false);
  await words(ada).first().getByRole("button", { name: "2: Hint" }).click();
  await expect.poll(() => ada.isShown("Hoard.Dragon.Hint")).toBe(true);
  expect(errorsOf(ada, ben)).toEqual([]);
});

test("whoever may only look gets to a pin in a dialog, too", async ({ page }) => {
  const [ada, ben] = await open(page);
  await page.evaluate(() => (window as unknown as Bench).seats[1]?.let(false));
  await tell(page, {
    id: "1",
    thread: "a",
    says: "Is [1] right?",
    on: ["Raid.Map.Cave"],
    asks: true,
  });
  await threads(ben).click();
  await words(ben).first().getByRole("button", { name: "1: Cave" }).click();
  await ben.rest();
  expect(await far(ben, pins(ben).first(), "Raid.Map.Cave")).toBeLessThan(1);
  expect(errorsOf(ada, ben)).toEqual([]);
});
