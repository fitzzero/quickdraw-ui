// Rows that glide in a list that opens at its end, such as the messages of a chat. There, everything hangs at the lower edge. So
// what counts is where one sees a row, and never how far it is from the beginning.
import { expect, it } from "vitest";
import { button, column, drawing, each, screen, text, title } from "#draw/index";
import { Page, type Seen } from "#engine/moves-fixture";

/** Eight messages of 50 fill what one sees. */
const Talk = drawing({
  Home: screen({
    List: column.rest.scrollsFromTheEnd({ Row: text.many.high(50) }),
    Write: text.onlyIn("write"),
  }),
});
const talk = (names: readonly string[], write = ""): object => ({
  is: write === "" ? null : "write",
  Row: each(names, (name) => name),
  Write: write,
});
const NAMES = [..."ABCDEFGHIJKLMNOPQRST"];
const MANY = Array.from({ length: 100 }, (_, k) => `Old ${k}`);
const placesOf = (all: readonly Seen[]): Readonly<Record<string, number>> =>
  Object.fromEntries(all.map(({ says, at }) => [says, at]));
/** The last eight messages, when nothing is on its way. */
const last = (names: readonly string[]): readonly Seen[] =>
  names.slice(-8).map((says, k) => ({ says, at: k * 50, much: 1 }));
const find = (all: readonly Seen[], name: string): Seen | undefined =>
  all.find(({ says }) => says === name);

it("opens at its end", () => {
  const page = new Page(Talk, talk(NAMES));
  expect(page.inSight()).toEqual(last(NAMES));
});

it("lets all of them glide up by the height of a new one, and that one comes in at the end", () => {
  const page = new Page(Talk, talk(NAMES));
  page.show(talk([...NAMES, "New"]));
  const start = page.at(0);
  expect(placesOf(start)).toMatchObject(placesOf(last(NAMES)));
  expect(find(start, "New")).toEqual({ says: "New", at: 350, much: 0 });
  const half = page.at(120);
  // All of them go together, also the one that leaves.
  expect(placesOf(half)).toMatchObject({ M: -25, N: 25, S: 275, T: 325 });
  expect(find(half, "New")).toEqual({ says: "New", at: 350, much: 0.5 });
  page.at(240);
  expect(page.inSight()).toEqual(last([...NAMES, "New"]));
  // When the last one goes again, they come down, and the one before them comes in with them.
  page.show(talk(NAMES));
  page.at(1000);
  expect(placesOf(page.at(1120))).toMatchObject({ M: -25, N: 25, S: 275, T: 325 });
});

it("moves nobody when older ones come in above, wherever one is", () => {
  const page = new Page(Talk, talk(NAMES));
  const older = Array.from({ length: 20 }, (_, k) => `Older ${k}`);
  // It counts from the end, so what comes in above changes nothing about that.
  for (const scrolled of [0, -230, -600]) {
    page.scrolled = scrolled;
    page.show(talk(NAMES));
    const before = page.inSight();
    page.show(talk([...older, ...NAMES]));
    expect(page.moves.isAny).toBe(false);
    expect(page.inSight()).toEqual(before);
  }
});

it("moves nobody who has scrolled up when a new one comes at the end", () => {
  const page = new Page(Talk, talk(NAMES));
  page.scrolled = -230;
  page.show(talk(NAMES));
  const before = page.inSight();
  page.show(talk([...NAMES, "New"]), -280);
  expect(page.moves.isAny).toBe(false);
  expect(page.inSight()).toEqual(before);
});

it("brings somebody who writes from far up to the end at once, and nothing flies by", () => {
  const page = new Page(Talk, talk(MANY));
  page.scrolled = -3000;
  page.show(talk(MANY));
  expect(page.inSight()[0]?.says).toBe("Old 32");
  page.show(talk([...MANY, "New"]), 0);
  const [first, ...others] = [...page.at(0)].reverse();
  // All that was there before is where it belongs, and only the new one comes in.
  expect(others.reverse()).toEqual(expect.arrayContaining([...last([...MANY, "New"]).slice(0, 7)]));
  expect(first).toEqual({ says: "New", at: 350, much: 0 });
  expect(page.listOf("Row").rows.filter(({ glide }) => glide).length).toBe(1);
  page.at(240);
  expect(page.inSight()).toEqual(last([...MANY, "New"]));
});

it("lets all of them go together when one is only a bit further up, and none lies over another", () => {
  const page = new Page(Talk, talk(NAMES));
  page.scrolled = -150;
  page.show(talk(NAMES));
  expect(placesOf(page.inSight())).toMatchObject({ J: 0, Q: 350 });
  page.show(talk([...NAMES, "New"]), 0);
  const start = placesOf(page.at(0));
  expect(start).toMatchObject({ J: 0, Q: 350 });
  // R, S and T come from below the edge. Without that, they would stand where the others still are.
  expect(start).not.toHaveProperty("R");
  const half = page.at(120).filter(({ much }) => much === 1);
  expect(placesOf(half)).toMatchObject({ L: 0, Q: 250, R: 300, S: 350 });
  expect(new Set(half.map(({ at }) => at)).size).toBe(half.length);
});

it("takes less than a pixel and a half for nothing, because Safari scrolls by whole pixels", () => {
  for (const scale of [1, 2, 3]) {
    const page = new Page(Talk, talk(NAMES), { scale });
    page.scrolled = -200;
    page.show(talk(NAMES));
    for (const by of [1, -1, 1]) {
      page.show(talk([...NAMES, `New ${by}`]), page.scrolled - 50 + by);
      expect(page.moves.isAny).toBe(false);
      page.show(talk(NAMES), page.scrolled + 50);
      expect(page.moves.isAny).toBe(false);
    }
    page.show(talk([...NAMES, "New"]), page.scrolled - 50 + 2);
    expect(page.moves.isAny).toBe(true);
  }
});

it("goes along at once with its lower edge, such as when one writes a second line below it", () => {
  const page = new Page(Talk, talk(NAMES, "One line"));
  expect(placesOf(page.inSight())).toMatchObject({ T: 330, S: 280 });
  page.show(talk(NAMES, "And now that is far too much for one line"));
  expect(page.moves.isAny).toBe(false);
  expect(placesOf(page.inSight())).toMatchObject({ T: 310, S: 260 });
  // One sends it, and the edge is further down again. They go straight from where one saw them.
  page.show(talk([...NAMES, "New"], "One line"));
  expect(placesOf(page.at(0))).toMatchObject({ T: 310, S: 260, New: 330 });
  page.at(240);
  expect(placesOf(page.inSight())).toMatchObject({ New: 330, T: 280 });
});

// --- with something around the messages

const Boxed = drawing({
  Home: screen({
    All: column.rest.scrollsFromTheEnd({
      Older: button("Older").high(40),
      Today: column({ Head: title("Today"), Row: text.many.high(50) }),
    }),
  }),
});
it("glides in a box as well, although its beginning is further up at once", () => {
  const boxed = (names: string): object => ({
    Older: () => undefined,
    Row: each([...names], (name) => name),
  });
  const page = new Page(Boxed, boxed("ABCDEFGH"));
  page.show(boxed("ABCDEFGHI"));
  expect(placesOf(page.at(0))).toMatchObject({ A: 0, H: 350, I: 350 });
  expect(placesOf(page.at(120))).toMatchObject({ B: 25, H: 325, I: 350 });
});

const Days = drawing({
  Home: screen({
    All: column.rest.scrollsFromTheEnd({
      Day: column.many({ Name: title, Row: text.many.high(50) }),
    }),
  }),
});
/** Each day has a name of its own, such as "1:", and then come its messages. */
const days = (...all: readonly string[]): object => ({
  Day: each(
    all.map((one) => ({ id: one.slice(0, 2), says: one.slice(2) })),
    ({ id, says }) => ({ Name: id, Row: each([...says], (one) => one) }),
  ),
});
it("glides in groups as well, whether one sees the beginning of the last one or not", () => {
  const page = new Page(Days, days("1:ABCDEFG", "2:XYZ"));
  const before = { D: 30, G: 180, "2:": 230, X: 250, Y: 300, Z: 350 };
  expect(placesOf(page.inSight())).toMatchObject(before);
  page.show(days("1:ABCDEFG", "2:XYZW"));
  expect(placesOf(page.at(0))).toMatchObject(before);
  // A day goes along with its messages, and the new one comes with it.
  const half = placesOf(page.at(120));
  expect(half).toMatchObject({ D: 5, G: 155, "2:": 205, X: 225, Y: 275, Z: 325, W: 375 });
  page.at(240);
  expect(placesOf(page.inSight())).toMatchObject({ "2:": 180, X: 200, Z: 300, W: 350 });

  const long = new Page(Days, days("1:ABC", "2:MNOPQRSTUV"));
  expect(placesOf(long.inSight())).toMatchObject({ O: 0, V: 350 });
  long.show(days("1:ABC", "2:MNOPQRSTUVW"));
  expect(placesOf(long.at(0))).toMatchObject({ O: 0, V: 350, W: 350 });
  expect(placesOf(long.at(120))).toMatchObject({ O: -25, V: 325, W: 350 });
});
it("jumps to the end of a long day as well", () => {
  const says = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"].join("");
  const page = new Page(Days, days("1:123", `2:${says}`));
  page.scrolled = -1500;
  page.show(days("1:123", `2:${says}`));
  page.show(days("1:123", `2:${says}!`), 0);
  // One sees the same day before and after, but nothing in it.
  expect(placesOf(page.at(0))).toMatchObject({ t: 0, z: 300, "!": 350 });
  expect(page.at(0).filter(({ much }) => much < 1)).toEqual([{ says: "!", at: 350, much: 0 }]);
});
