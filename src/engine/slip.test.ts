// What one reads never jumps, also when its row gets another height above it. A chat shows a name only at the first of several
// messages from the same person. So the oldest one there loses that line when older ones come in, and its edge isn't where it
// was any more. Its words are.
import { expect, it } from "vitest";
import type { Tree } from "#bones/tree";
import { column, drawing, each, picture, row, screen, text } from "#draw/index";
import { BARE } from "#engine/fixture";
import { newPart, take } from "#engine/given";
import { Page } from "#engine/moves-fixture";
import { prepare } from "#engine/page";
import { slipOf, thingsIn } from "#engine/slip";

const Row = column.many({
  Who: text.high(20).onlyIn("first"),
  Says: text,
  Wow: text("Wow!").high(24).onlyIn("wow"),
});
const FromTheEnd = drawing({
  Home: screen({ List: column.rest.scrollsFromTheEnd({ Row }) }),
});
const FromTheTop = drawing({ Home: screen({ List: column.rest.scrolls({ Row }) }) });
interface One {
  readonly id: string;
  readonly is?: "first" | "wow" | undefined;
  readonly says?: string;
}
const fill = (all: readonly One[]): object => ({
  Row: each(all, ({ id, is = null, says = id }) => ({ is, Who: "Ada", Says: says })),
});
/** Lines of 20, by their numbers. Twenty of them fill what one sees. */
const lines = (from: number, to: number): readonly One[] =>
  Array.from({ length: to - from + 1 }, (_, k) => ({ id: `Line ${from + k}` }));
const open = (tree: Tree, all: readonly One[], scrolled = 0): Page => {
  const page = new Page(tree, fill(all), { reads: "Says" });
  page.scrolled = scrolled;
  page.show(fill(all));
  page.at(0);
  return page;
};
/** Where the words of each row are that one sees. */
const wordsIn = (page: Page): Readonly<Record<string, number>> =>
  Object.fromEntries(page.inSight().map(({ says, at }) => [says, at]));
const first = (one: One | undefined): One => ({ id: "", ...one, is: "first" });
/** In no picture from now on, any of these words is somewhere else. What there is more or less room for comes or goes. */
function expectStill(page: Page, before: Readonly<Record<string, number>>, from = 1000): void {
  for (const time of [0, 16, 120, 240]) {
    page.at(from + time);
    expect(wordsIn(page), `after ${time}`).toMatchObject(before);
  }
  expect(page.moves.isAny).toBe(false);
}

it("moves no word when older ones of the same person come in above", () => {
  const [oldest, ...others] = lines(20, 60);
  const older = [first(lines(0, 0)[0]), ...lines(1, 19)];
  const next = [...older, oldest as One, ...others];
  // At the very top of a chat, everything hangs at its end.
  const chat = open(FromTheEnd, [first(oldest), ...others], 400 - 41 * 20 - 20);
  const before = wordsIn(chat);
  expect(before).toMatchObject({ "Line 20": 20, "Line 21": 40 });
  chat.show(fill(next));
  expectStill(chat, before);
  // In any other list, the page is scrolled further with that.
  const list = open(FromTheTop, [first(oldest), ...others]);
  list.show(fill(next), 20 * 20);
  expectStill(list, before);
  // And when they go again, it says who wrote it as before.
  list.show(fill([first(oldest), ...others]), 0);
  expectStill(list, before, 2000);
  expect(wordsIn(list)).toEqual(before);
});

it("moves its words with all others when the last one gets a line more below them", () => {
  const all = lines(1, 30);
  const page = open(FromTheEnd, all);
  const before = wordsIn(page);
  expect(before["Line 30"]).toBe(380);
  // Its lower edge stays where it is. But whoever reads would see it jump if it took that for standing still.
  page.show(fill([...all.slice(0, -1), { id: "Line 30", is: "wow" }]));
  page.at(1000);
  expect(wordsIn(page)).toMatchObject(before);
  page.at(1120);
  expect(wordsIn(page)).toMatchObject({ "Line 29": 348, "Line 30": 368 });
  page.at(1240);
  expect(wordsIn(page)).toMatchObject({ "Line 29": 336, "Line 30": 356 });
});

it("keeps all words in step when the line above some of them goes while a new one comes", () => {
  const [oldest, ...others] = lines(1, 30);
  const page = open(FromTheEnd, [first(oldest), ...others], 400 - 30 * 20 - 20);
  const before = wordsIn(page);
  page.show(
    fill([first({ id: "Older" }), oldest as One, ...others.slice(0, 5), ...others.slice(6)]),
  );
  page.at(1000);
  const { "Line 7": gone, ...stay } = before;
  expect(gone).toBe(140);
  expect(wordsIn(page)).toMatchObject(stay);
  const half = (page.at(1120), wordsIn(page));
  // One below them has gone, and all of them go down together, the first one as well.
  const ways = ["Line 1", "Line 2", "Line 6"].map(
    (says) => (half[says] ?? 0) - (before[says] ?? 0),
  );
  expect(ways).toEqual([10, 10, 10]);
});

it("begins where one saw its first words when they become others, or more", () => {
  const all = lines(1, 30);
  const page = open(FromTheEnd, all);
  const before = wordsIn(page);
  // Somebody writes on, as an agent does for a long time. Three lines are 60 pixels.
  const says = `Line 30 ${"and so on ".repeat(9)}`;
  page.show(fill([...all.slice(0, -1), { id: "Line 30", says }]));
  page.at(1000);
  expect(wordsIn(page)[says]).toBe(before["Line 30"]);
  page.at(1240);
  expect(wordsIn(page)[says]).toBe(340);

  // The same when it's so long that its beginning is out of sight. Each new line lets all of it glide up.
  const long = (count: number): One => ({ id: "Long", says: "word ".repeat(count) });
  const other = open(FromTheEnd, [long(200)]);
  const placeOf = (): number => other.seen()[0]?.at ?? Number.NaN;
  const [high, line] = [Math.ceil((200 * 5 * 8) / 300) * 20, 20];
  expect(placeOf()).toBe(400 - high);
  other.show(fill([long(207)]));
  other.at(1000);
  expect(placeOf()).toBe(400 - high);
  other.at(1240);
  expect(placeOf()).toBe(400 - high - line);
});

it("goes by the picture of a row in which there are no words", () => {
  const Photos = drawing({
    Home: screen({
      List: column.rest.scrollsFromTheEnd({
        Row: column.many({ Who: text.high(20).onlyIn("first"), Photo: picture.high(100) }),
      }),
    }),
  });
  const photos = (from: number): object => ({
    Row: each(
      Array.from({ length: 10 - from }, (_, k) => ({ id: from + k, isFirst: k === 0 })),
      ({ isFirst }) => ({ is: isFirst ? "first" : null, Who: "Ada" }),
    ),
  });
  const page = new Page(Photos, photos(5), { reads: "Photo" });
  page.scrolled = 400 - 520;
  page.show(photos(5));
  expect(page.at(0)[0]?.at).toBe(20);
  page.show(photos(3));
  // Another one comes in above it, and the photo stays where it is.
  expect(page.listOf("Row").rows.map(({ glide }) => glide?.y)).toEqual([
    ...[undefined, 0],
    ...[undefined, undefined, undefined, undefined, undefined],
  ]);
});

it("goes by what one reads in a list that goes sideways, too", () => {
  const Tabs = drawing({
    Home: screen({
      Bar: row.high(40).scrolls({
        Tab: row.many({ New: text("3").wide(30).onlyIn("new"), Name: text.wide(60) }),
      }),
    }),
  });
  const tabs = (all: Readonly<Record<string, boolean>>): object => ({
    Bar: null,
    Tab: each(
      Object.entries(all).map(([id, isNew]) => ({ id, isNew })),
      ({ id, isNew }) => ({ is: isNew ? "new" : null, Name: id }),
    ),
  });
  const page = new Page(Tabs, tabs({ A: false, B: true, C: false }));
  page.show(tabs({ A: false, B: false, C: false }));
  page.moves.step(0);
  // The number before its name goes. So the name begins 30 pixels further on, and so does the next tab.
  expect(page.listOf("Tab").rows.map(({ glide }) => glide?.x)).toEqual([undefined, 30, 30]);
});

it("finds the same words in a row of another list, where they stand in another box", () => {
  const Two = drawing({
    Home: screen({
      List: column.rest.scrollsFromTheEnd({
        Message: column.many({ Who: text.high(20), Says: text.high(30), When: text.high(20) }),
        Coming: column.many({ Own: text.high(30), Sending: text("Sending…").high(20) }),
      }),
    }),
  });
  const two = (messages: string, coming: string): object => ({
    Message: each([...messages], (says) => ({ Who: "Ada", Says: `Says ${says}`, When: "10:36" })),
    Coming: each([...coming], (says) => ({ Own: `Says ${says}` })),
  });
  const page = new Page(Two, two("ABCDEFGH", "x"));
  const list = page.listOf("Coming");
  expect(list.rows[0]?.words).toContain("Says x");
  page.show(two("ABCDEFGHx", ""));
  page.at(0);
  // Now it says who wrote it, and that's a line more above its words. They stay where they are, and all others go up.
  const [last, before] = [...page.listOf("Message").rows].reverse();
  expect(last?.glide).toBeUndefined();
  expect(before?.glide?.y).toBe(20);
});

it("asks what one saw first, then for words, and nothing for a group of which nobody saw that", () => {
  const cells = prepare(
    drawing({
      Home: screen({
        Face: picture.high(40),
        Name: text.high(20),
        Says: text.high(20),
        Kids: column({ Kid: text.many }),
      }),
    }),
    "Home",
    BARE,
  );
  const part = (tops: readonly number[]): ReturnType<typeof newPart> => {
    const one = newPart(cells);
    take(one, {
      Face: { src: "/ada.jpg", says: "" },
      Name: "Ada",
      Says: "Hello",
      Kid: each([], () => ""),
    });
    one.y.push(0, ...tops);
    one.h.push(0, 40, 20, 20);
    return one;
  };
  const before = thingsIn(part([0, 40, 60]), 1);
  expect(before.map(({ says, at }) => [says, at])).toEqual([
    ["Ada", 40],
    ["Hello", 60],
    ["", 0],
  ]);
  const now = part([5, 50, 90]);
  expect(slipOf(before, now, 1, () => true)).toBe(10);
  expect(slipOf(before, now, 1, ({ says }) => says === "Hello")).toBe(30);
  expect(slipOf(before, now, 1, ({ says }) => says === "")).toBe(5);
  // It holds others, so what nobody saw of it says nothing.
  expect(slipOf(before, now, 1, () => false)).toBeUndefined();
});
