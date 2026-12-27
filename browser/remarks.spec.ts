// Questions and remarks at a box. Ada and Ben have the same board, each in a window of their own, and somebody else
// asks: an agent.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Note, Room, Sent, Stroke, Who } from "#board/index";
import { Board, keyboardOf } from "./board";

interface Seats {
  readonly seats: readonly {
    readonly room: Room;
    readonly hear: (stroke: Stroke) => void;
    readonly let: (canDraw: boolean) => void;
  }[];
}
/** What the lab's own board gives to the console. */
interface Lab {
  readonly board: { readonly where: (at: string) => Rect };
}
const AGENT: Who = { id: "agent", name: "Ada's agent", isAgent: true };
/** Somebody who has no window here does something. */
const does = (page: Page, what: Pick<Sent, "changes" | "beside">, who: Who): Promise<void> =>
  page.evaluate(
    ([sent, by]) => {
      const { seats } = window as unknown as Seats;
      const room = seats[0]?.room;
      const n = room?.n ?? 0;
      const stroke = room?.take({ ...sent, id: `${by.id} ${n}`, page: by.id, at: n }, by).stroke;
      seats.forEach((seat) => stroke && seat.hear(stroke));
    },
    [what, who] as const,
  );
const tell = (page: Page, note: Note, who = AGENT): Promise<void> =>
  does(page, { changes: [], beside: { notes: [note] } }, who);
/** What the server has, and with it everybody else. */
const notesOf = (page: Page): Promise<readonly Note[]> =>
  page.evaluate(
    () => (window as unknown as Seats).seats[0]?.room.start().beside.notes?.slice() ?? [],
  );

test.use({ contextOptions: { reducedMotion: "reduce" } });

const PAGE = `Lesson: screen, 390 x 844
  Head: 64 high
  Day: field "Which day?"
  Save: button "Save"
Lessons: screen, 390 x 844
  Card: 120 high
  Ask: 200 high, over Lessons, middle, 300 wide
    Sure: button "Sure"
`;
const BOXES = ["Lesson.Head", "Lesson.Day", "Lesson.Save", "Lessons.Card"];
const QUESTION = "A weekday such as “Mondays”, or a date?";
const ASKED: Note = { id: "asked", says: QUESTION, on: "Lesson.Day", asks: true };

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
async function rectOf(part: Locator): Promise<Rect> {
  const { x, y, width, height } = (await part.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return { x, y, wide: width, high: height };
}
const isApart = (one: Rect, two: Rect): boolean =>
  one.x + one.wide <= two.x ||
  two.x + two.wide <= one.x ||
  one.y + one.high <= two.y ||
  two.y + two.high <= one.y;
/** Two windows of 1280 pixels side by side, or two phones one above the other. */
const WINDOWS = { mouse: { width: 2562, height: 800 }, finger: { width: 390, height: 1562 } };
const HANDS = ["mouse", "finger"] as const;
async function open(
  page: Page,
  browserName = "chromium",
  hand: (typeof HANDS)[number] = "mouse",
): Promise<readonly [ada: Board, ben: Board]> {
  const isFinger = hand === "finger";
  test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(WINDOWS[hand]);
  return Board.together(page, PAGE, isFinger);
}
/** With whatever this hand is. */
async function press(board: Board, part: Locator): Promise<void> {
  const { x, y, wide, high } = await rectOf(part);
  await board.press([x + wide / 2, y + high / 2]);
}
/** So long a remark is open. */
const LONG = 4000;
const both = (boards: readonly [Board, Board], name: string): readonly [Locator, Locator] => [
  boards[0].part(name),
  boards[1].part(name),
];
/** Whether the dot is at the upper right corner of this box. */
async function isAt(board: Board, name: string): Promise<boolean> {
  const [dot, box] = [await rectOf(board.part("dots")), await board.where(name)];
  return Math.hypot(dot.x + dot.wide - box.x - box.wide, dot.y - box.y) < 14;
}

for (const hand of HANDS) {
  test(`a question covers no box, and stays where it is while somebody draws: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada, ben] = await open(page, browserName, hand);
    await tell(page, ASKED);
    for (const one of both([ada, ben], "bubble.asks")) {
      await expect(one).toContainText("Ada's agent");
      await expect(one.locator("p")).toHaveText(QUESTION);
    }
    const question = ada.part("bubble.asks");
    const before = await rectOf(question);
    if (hand === "finger") {
      // Near the thumb, and it says which box it means.
      const bar = await rectOf(ada.part("bar"));
      expect(bar.y - before.y - before.high).toBeCloseTo(10, 0);
      await expect(question.getByRole("button", { name: "Day" })).toBeVisible();
    } else {
      // Outside of the page, and at the height of its box.
      for (const name of ["Lesson", ...BOXES]) {
        expect(isApart(before, await ada.where(name)), `beside ${name}`).toBe(true);
      }
      expect(Math.abs(before.y - (await ada.where("Lesson.Day")).y)).toBeLessThan(2);
    }
    await ben.pull(await ben.spot("Lesson", 0.1, 0.3), await ben.spot("Lesson", 0.6, 0.4));
    await expect.poll(() => ada.isShown("Lesson.Box")).toBe(true);
    expect(await rectOf(question)).toEqual(before);
    expect([ada.errors, ben.errors]).toEqual([[], []]);
  });
}

for (const hand of HANDS) {
  test(`a press on a question answers it, and one undo asks it again: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada, ben] = await open(page, browserName, hand);
    await tell(page, ASKED);
    await press(ada, ada.part("bubble.asks").locator("p"));
    await expect(ada.part("words")).toBeFocused();
    await expect(ben.part("tag")).toHaveText("Ada is typing");
    await page.keyboard.type("A weekday. ");
    // The page gets another name meanwhile. Her words still find their box.
    const name = { do: "rename", box: "Lesson", name: "Booking" } as const;
    await does(page, { changes: [name] }, AGENT);
    await expect.poll(() => ada.isShown("Booking.Day")).toBe(true);
    await ada.type("They repeat every week");
    const words = "A weekday. They repeat every week";
    for (const one of both([ada, ben], "bubble")) {
      await expect(one).toContainText(words);
      await expect(one).not.toHaveClass(/asks/);
    }
    const said = { says: words, on: "Booking.Day", by: "Ada", id: expect.any(String) };
    expect(await notesOf(page)).toEqual([said]);
    // Then it's a dot, and that opens it again.
    const [answer, dot] = [ada.part("bubble"), ada.part("dots")];
    await expect(dot).toHaveText("A");
    await expect(answer).toBeHidden({ timeout: LONG + 3000 });
    expect(await isAt(ada, "Booking.Day")).toBe(true);
    await press(ada, dot);
    await expect(answer).toBeVisible();
    // Nobody has pressed on the board since then, and the keys are for it again.
    await page.keyboard.press("Control+z");
    for (const board of [ada, ben]) {
      await expect(board.part("bubble.asks").locator("p")).toHaveText(QUESTION);
      await expect(board.part("dots")).toBeHidden();
    }
    expect(await notesOf(page)).toEqual([{ ...ASKED, on: "Booking.Day", by: "Ada's agent" }]);
    expect([ada.errors, ben.errors]).toEqual([[], []]);
  });
}

for (const hand of HANDS) {
  test(`what somebody says at a box goes along with it, and comes back with it: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada, ben] = await open(page, browserName, hand);
    await ada.press(await ada.spot("Lesson.Save"));
    await press(ada, ada.button("Say something"));
    await expect(ada.part("words")).toBeFocused();
    await ada.type("This is too small");
    await expect(ben.part("bubble")).toContainText("This is too small");
    await expect(ben.part("dots")).toHaveText("A");
    const [note] = await notesOf(page);
    expect(note).toMatchObject({ says: "This is too small", on: "Lesson.Save", by: "Ada" });
    // The box gets another name. On this page it's the page around it, because a button shows its words.
    await ben.press(await ben.spot("Lesson", 0.5, 0.9));
    await page.keyboard.press("Enter");
    await ben.type("Book");
    await expect.poll(() => ada.isShown("Book.Save")).toBe(true);
    expect((await notesOf(page))[0]?.on).toBe("Book.Save");
    // It goes to another page.
    await ben.pull(await ben.spot("Book.Save"), await ben.spot("Lessons", 0.5, 0.9));
    await expect.poll(() => ada.isShown("Lessons.Save")).toBe(true);
    for (const board of [ada, ben]) {
      expect(await isAt(board, "Lessons.Save")).toBe(true);
    }
    // It's gone, and it comes back.
    await page.keyboard.press("Delete");
    for (const board of [ada, ben]) {
      await expect.poll(() => board.isShown("Lessons.Save")).toBe(false);
      await expect(board.part("dots")).toHaveCount(0);
    }
    expect(await notesOf(page)).toEqual([]);
    await page.keyboard.press("Control+z");
    await expect.poll(() => ada.isShown("Lessons.Save")).toBe(true);
    await expect(ada.part("dots")).toHaveText("A");
    expect(await isAt(ada, "Lessons.Save")).toBe(true);
    expect([ada.errors, ben.errors]).toEqual([[], []]);
  });
}

for (const hand of HANDS) {
  test(`a question stands at the edge while nobody sees its box, and its name brings that: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const [ada] = await open(page, browserName, hand);
    const { wide } = await rectOf(page.locator("iframe").first());
    await tell(page, ASKED);
    const question = ada.part("bubble.asks");
    await expect(question).toBeVisible();
    // Out of the window, at the left.
    await page.mouse.move(wide / 2, 400);
    for (let k = 0; k < 5; k++) {
      await page.mouse.wheel(300, 0);
    }
    await expect.poll(async () => (await ada.where("Lesson")).x).toBeLessThan(-900);
    expect((await rectOf(question)).x).toBeLessThan(10);
    await press(ada, question.getByRole("button", { name: "Day" }));
    await expect.poll(async () => (await ada.where("Lesson.Day")).x).toBeGreaterThan(0);
    const day = await ada.where("Lesson.Day");
    expect(day.x + day.wide).toBeLessThan(wide);
    expect(isApart(await rectOf(question), day)).toBe(true);
    await expect(ada.button("Name: Day")).toBeVisible();
    // This one lies on top of its page, and is hidden until somebody selects it.
    const other = { id: "other agent", name: "Ben's agent", isAgent: true } as const;
    await tell(page, { ...ASKED, id: "other", on: "Lessons.Ask.Sure" }, other);
    expect(await ada.isShown("Lessons.Ask.Sure")).toBe(false);
    await press(ada, ada.button("Sure"));
    await expect.poll(() => ada.isShown("Lessons.Ask.Sure")).toBe(true);
    expect(ada.errors).toEqual([]);
  });
}

test("the lab asks a question, and one thumb answers it above the keyboard of a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const cover = await keyboardOf(page);
  await page.goto("/board/index.html?ask");
  const [question, field] = [page.locator(".bubble.asks"), page.locator(".words")];
  await expect(question).toContainText("An agent", { timeout: 15_000 });
  const [before, bar] = [await rectOf(question), await rectOf(page.locator(".bar"))];
  expect(before.y + before.high).toBeLessThan(bar.y);
  // While somebody only gives a box its name, the question doesn't get between that and the keyboard.
  const save = await page.evaluate(() => (window as unknown as Lab).board.where("Lesson.Save"));
  await page.mouse.click(save.x + save.wide / 2, save.y + save.high / 2);
  await page.keyboard.press("Enter");
  await expect(page.locator("textarea")).toBeFocused();
  await cover(330);
  await page.waitForTimeout(300);
  expect(await rectOf(question)).toEqual(before);
  await page.keyboard.press("Escape");
  await cover(0);
  await question.locator("p").click();
  await expect(field).toBeFocused();
  await cover(330);
  await page.keyboard.type("Everybody who gives lessons.");
  await expect
    .poll(async () => {
      const { y, high } = await rectOf(question);
      return 450 - y - high;
    })
    .toBeCloseTo(8, 0);
  // The field is in the bubble, and as large as the words need.
  const [bubble, own] = [await rectOf(question), await rectOf(field)];
  expect(own.x > bubble.x && own.x + own.wide < bubble.x + bubble.wide).toBe(true);
  expect(own.y > bubble.y && own.y + own.high < bubble.y + bubble.high).toBe(true);
  await page.keyboard.press("Shift+Enter");
  await expect.poll(async () => (await rectOf(field)).high).toBeCloseTo(own.high + 22, 0);
  await page.keyboard.type("And they need it on a phone");
  await page.keyboard.press("Enter");
  await cover(0);
  const answer = page.locator(".bubble");
  await expect(answer.locator("p")).toHaveText(
    "Everybody who gives lessons.\nAnd they need it on a phone",
  );
  await expect
    .poll(async () => {
      const { y, high } = await rectOf(answer);
      return bar.y - y - high;
    })
    .toBeCloseTo(10, 0);
});

test("words of somebody else are only words", async ({ page }) => {
  const [ada, ben] = await open(page);
  const says = `<img src="x" onerror="document.title = 'broken'"> & <b>bold</b>`;
  const who = { id: "eve", name: "<i>Eve</i>", isAgent: true } as const;
  await tell(page, { ...ASKED, says }, who);
  await tell(page, { id: "remark", says, on: "Lesson.Save", by: "<i>Eve</i>" }, who);
  for (const board of [ada, ben]) {
    const said = board.part("bubble").locator("p");
    await expect(said).toHaveText([says, says]);
    await expect(board.part("bubble").locator("b").first()).toHaveText("<i>Eve</i>");
    await expect(board.part("bubbles").locator("img, i, p b")).toHaveCount(0);
    await expect(board.part("news")).toContainText(says);
  }
  expect(await ada.part("board").evaluate(() => document.title)).not.toBe("broken");
});

test("the mouse opens many remarks at one box, and they fold once it has gone", async ({
  page,
}) => {
  const [ada] = await open(page);
  for (const [k, name] of ["Mia", "Tom", "Ida"].entries()) {
    const note = { id: name, says: `Number ${k + 1} of all that is said here`, on: "Lesson.Day" };
    await tell(page, note, { id: name, name });
  }
  const [dots, bubble] = [ada.part("dots"), ada.part("bubble")];
  await expect(dots).toHaveText("MTI");
  await expect(bubble.locator("p")).toHaveCount(3);
  await expect(bubble).toBeHidden({ timeout: LONG + 3000 });
  const long = "It goes on for a while. ".repeat(20).trim();
  await tell(page, { id: "long", says: long, on: "Lesson.Day" }, { id: "Eva", name: "Eva" });
  await expect(dots).toHaveText("4");
  await expect(dots).toHaveAccessibleName("Mia, Tom, Ida, Eva at Day");
  // The newest one is in sight from its beginning, also below the others.
  const eva = bubble.locator(".head").last();
  await expect(eva).toContainText("Eva");
  const [list, last] = [await rectOf(ada.part("said")), await rectOf(eva)];
  expect(Math.abs(last.y - list.y)).toBeLessThan(2);
  await expect(bubble).toBeHidden({ timeout: LONG + 3000 });
  const { x, y, wide, high } = await rectOf(dots);
  await page.mouse.move(x + wide / 2, y + high / 2, { steps: 3 });
  await expect(bubble).toBeVisible();
  // It stays for as long as the mouse is there, also on the way over to the bubble.
  await page.waitForTimeout(LONG + 500);
  await expect(bubble).toBeVisible();
  const own = await rectOf(bubble);
  await page.mouse.move(own.x + 40, own.y + 40, { steps: 8 });
  await page.waitForTimeout(LONG + 500);
  await expect(bubble).toBeVisible();
  await page.mouse.move(900, 700, { steps: 3 });
  await page.waitForTimeout(LONG / 4);
  await expect(bubble).toBeVisible();
  await expect(bubble).toBeHidden({ timeout: LONG + 3000 });
});

test("keys are enough to answer, and a screen reader hears a question once", async ({ page }) => {
  const [ada, ben] = await open(page);
  const news = ada.part("news");
  await expect(news).toHaveRole("status");
  await news.evaluate((element) => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    new MutationObserver(() => heard.push(element.textContent)).observe(element, {
      childList: true,
    });
  });
  const heard = (): Promise<readonly string[]> =>
    news.evaluate(() => (window as unknown as { heard: string[] }).heard);
  await tell(page, ASKED);
  const said = `Ada's agent at Day: ${QUESTION}`;
  await expect.poll(heard).toEqual([said]);
  await ben.pull(await ben.spot("Lesson", 0.1, 0.3), await ben.spot("Lesson", 0.6, 0.4));
  await expect.poll(() => ada.isShown("Lesson.Box")).toBe(true);
  const answer = ada.button("Answer");
  await answer.focus();
  await page.keyboard.press("Enter");
  await expect(ada.part("words")).toBeFocused();
  await expect(ada.part("words")).toHaveAccessibleName("Answer");
  await page.keyboard.press("Escape");
  // The cross has the focus as well, and no word moves for that.
  await ada.button("Take away").focus();
  expect(await ada.part("said").evaluate(({ scrollLeft }) => scrollLeft)).toBe(0);
  await answer.focus();
  await page.keyboard.press("Enter");
  // With Escape, nobody has answered.
  await page.keyboard.type("Hm");
  await page.keyboard.press("Escape");
  expect(await notesOf(page)).toHaveLength(1);
  await expect(ada.part("board")).toBeFocused();
  await answer.focus();
  await page.keyboard.press("Enter");
  await ada.type("A weekday");
  await expect(ada.part("board")).toBeFocused();
  await expect(ben.part("news")).toHaveText("Ada at Day: A weekday");
  // Nobody has to hear what they have typed themselves.
  expect(await heard()).toEqual([said]);
});

test("whoever may only look reads all of it, and answers nothing", async ({ page }) => {
  const [ada, ben] = await open(page);
  await page.evaluate(() => (window as unknown as Seats).seats[1]?.let(false));
  await tell(page, ASKED);
  const question = ben.part("bubble.asks");
  await expect(question).toContainText(QUESTION);
  await press(ben, question.locator("p"));
  await expect(ben.part("words")).toHaveCount(0);
  expect(await question.getByRole("button").allTextContents()).toEqual(["Day"]);
  await press(ada, ada.part("bubble.asks").locator("p"));
  await ada.type("A weekday");
  await expect(ben.part("bubble").locator("p")).toHaveText("A weekday");
  await expect(ben.part("bubble")).toBeHidden({ timeout: LONG + 3000 });
  await press(ben, ben.part("dots"));
  await expect(ben.part("bubble")).toBeVisible();
});

test("an agent asks one thing after the other, and a cross takes a question away", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await tell(page, ASKED);
  await tell(page, { id: "later", says: "And then?", on: "Lesson.Save", asks: true });
  const [hers, his] = both([ada, ben], "bubble.asks");
  await expect(hers).toHaveCount(1);
  // One can mark its words, and that's no press on it.
  const { x, y, wide, high } = await rectOf(hers.locator("p"));
  await page.mouse.move(x + 4, y + high / 4);
  await page.mouse.down();
  await page.mouse.move(x + wide / 2, y + high / 4, { steps: 4 });
  await page.mouse.up();
  await expect(ada.part("words")).toHaveCount(0);
  await press(ada, hers.getByRole("button", { name: "Take away" }));
  for (const one of [hers, his]) {
    await expect(one.locator("p")).toHaveText("And then?");
  }
  const ids = async (): Promise<readonly string[]> => (await notesOf(page)).map(({ id }) => id);
  await expect.poll(ids).toEqual(["later"]);
  await page.keyboard.press("Control+z");
  await expect.poll(ids).toEqual(["later", "asked"]);
  // A key can do that as well. Its button goes along, and the next key is for the board again.
  await hers.getByRole("button", { name: "Take away" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(ids).toEqual(["asked"]);
  await expect(ada.part("board")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect.poll(ids).toEqual(["asked", "later"]);
});

test("without a box, it's a sentence on the board, in sight and beside the pages", async ({
  page,
}) => {
  const [ada, ben] = await open(page);
  await ada.button("Say something").click();
  const field = await rectOf(ada.part("sentence"));
  const { wide, high } = await rectOf(page.locator("iframe").first());
  expect(field.x > 0 && field.x + field.wide < wide && field.y + field.high < high).toBe(true);
  for (const name of ["Lesson", "Lessons"]) {
    expect(isApart(field, await ada.where(name)), `beside ${name}`).toBe(true);
  }
  await ada.type("An app for a teacher");
  await expect
    .poll(() => notesOf(page))
    .toMatchObject([{ says: "An app for a teacher", by: "Ada" }]);
  expect((await notesOf(page))[0]?.on).toBeUndefined();
  await expect(ada.button("Name: An app for a teacher")).toBeVisible();
  await expect(ben.part("dots")).toHaveCount(0);
});
