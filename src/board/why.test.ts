// What one reads beside a row or a column: why each box in it is as long as it is, and where the room is.
import { expect, it } from "vitest";
import { entries, type Tree } from "#bones/tree";
import { saysBy } from "#board/about";
import { MEANS, pageOf } from "#board/fixture";
import { layPage, type Laid } from "#board/lay";
import { end, start } from "#board/rect";
import { nextFor, type Why, whyIn } from "#board/why";
import { randomMenu, randomTree } from "../../demo/same/random";
import Lair from "../../drawings/lair";
import Post from "../../drawings/night-post";
import Chat from "../../drawings/one-chat";
import Settings from "../../drawings/settings";
import Chats from "../../drawings/your-chats";

/** From the beginning to the end: "[40] - [as its words]". A gap is a dash, and an arrow is room that pushes. */
function read(laid: Laid, path: string): string {
  const { ones, rooms, out } = whyIn(laid, path) ?? { ones: [], rooms: [], out: undefined };
  const all = [
    ...ones.map(({ from, to, by, kid }) => {
      const says = by === "number" ? `${Math.round(to - from)}` : saysBy(by, kid.cell.box.kind);
      return { from, says: `[${says}]` };
    }),
    ...rooms.map(({ from, is }) => ({ from, says: { gap: "-", push: "<->", free: "..." }[is] })),
  ].sort((one, two) => one.from - two.from);
  const more = out ? [`${Math.round(out.to - out.from)} too much`] : [];
  return [...all.map(({ says }) => says), ...more].join(" ");
}
/** A row in a page with these boxes in it. */
const row = (...lines: readonly string[]): string =>
  read(
    pageOf(
      `Page: screen, 390 x 844\n  Bar: row, 80 high\n${lines.map((one, k) => `    B${k}: ${one}`).join("\n")}\n`,
    ),
    "Page.Bar",
  );

it("says for each box what makes it so long, and what is between them", () => {
  expect(row("picture, 40 x 40", 'title "Swift claws", rest', 'button "3"')).toBe(
    "[40] - [takes the rest] - [as its words]",
  );
  expect(row("rest", "rest", "60 wide")).toBe("[takes the rest] - [takes the rest] - [60]");
  // Everything stands at the beginning, and behind that nobody takes the room.
  expect(row('text "Hello"', 'button "Go"')).toBe("[as its words] - [as its words] ...");
});

it("knows the room that brings something to the middle or to the end", () => {
  expect(row('text "12 spells"', 'button "Buy all", right')).toBe(
    "[as its words] <-> [as its words]",
  );
  expect(row('button "Here", middle')).toBe("<-> [as its words] <->");
  expect(row('button "A"', 'text "B", middle', 'button "C", right')).toBe(
    "[as its words] <-> [as its words] <-> [as its words]",
  );
  // Whatever comes behind that goes along.
  expect(row('button "A", right', 'button "B"')).toBe("<-> [as its words] - [as its words]");
});

it("says how much sticks out, but not of what scrolls", () => {
  expect(row("220 wide", "200 wide")).toBe("[220] - [200] 88 too much");
  const page = (facts: string): Laid =>
    pageOf(`Page: screen, 390 x 844${facts}\n  One: 500 high\n  Two: 400 high\n`);
  expect(read(page(""), "Page")).toBe("[500] - [400] 90 too much");
  expect(read(page(", scrolls"), "Page")).toBe("[500] - [400]");
  const list = pageOf(
    "Page: screen, 390 x 300\n  List: rest, scrolls\n    One: 200 high\n    Two: 200 high\n",
  );
  expect(read(list, "Page.List")).toBe("[200] - [200]");
});

it("is about the nearest box that holds others", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Bar: row, 80 high
    Face: picture, 40 x 40
    Words: rest
      Name: title "Ada"
  Empty: rest
  Again: same as Other.Side
  Toast: text "Saved", over Page, bottom
Other: screen, 390 x 844
  Side: 200 high
    One: 40 high
`);
  const homeOf = (path: string): string | undefined => whyIn(laid, path)?.home.path;
  expect(homeOf("Page.Bar")).toBe("Page.Bar");
  expect(homeOf("Page.Bar.Face")).toBe("Page.Bar");
  expect(homeOf("Page.Bar.Words")).toBe("Page.Bar.Words");
  expect(homeOf("Page.Bar.Words.Name")).toBe("Page.Bar.Words");
  // Nothing is in it yet, so it's one of those in the page.
  expect(homeOf("Page.Empty")).toBe("Page");
  // And here, nobody can take what is in a part that is used again.
  expect(homeOf("Page.Again")).toBe("Page");
  expect(homeOf("Page")).toBe("Page");
  const seen = layPage(laid.tree, "Page", { ...MEANS, over: "Page.Toast" });
  // It lies on top, and stands among no others.
  expect(whyIn(seen, "Page.Toast")).toBeUndefined();
  expect(homeOf("Page.Nobody")).toBeUndefined();
});

it("knows what comes next, and leaves out what a box can't be", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Bar: row, 80 high
    Face: picture, 40 x 40
    Name: title "Ada", rest
    Go: button "Go"
  List: rest, scrolls
    Card: 90 high
    Words: text "Hello"
`);
  expect(nextFor(laid, "Page.Bar.Go", 0)).toBe("rest");
  expect(nextFor(laid, "Page.Bar.Name", 0)).toBeGreaterThan(100);
  // A picture has no size by itself. And nobody can take the rest of what scrolls, because that has no end.
  expect(nextFor(laid, "Page.Bar.Face", 0)).toBe("rest");
  expect(nextFor(laid, "Page.List.Words", 1)).toBeGreaterThan(10);
  expect(nextFor(laid, "Page.List.Card", 1)).toBeUndefined();
  expect(nextFor(laid, "Page.Nobody", 1)).toBeUndefined();
});

/** All of its boxes and its room together, one after another, and nothing left out. */
function covers({ home: { along, inner }, ones, rooms }: Why, path: string): void {
  const all = [...ones, ...rooms].sort((one, two) => one.from - two.from || one.to - two.to);
  // Where one that scrolls is cut off, a box can be seen up to the edge.
  let at = Math.min(start(inner, along), all[0]?.from ?? 0);
  for (const { from, to } of all) {
    expect(Math.abs(from - at), `${path} at ${from}`).toBeLessThan(1);
    at = to;
  }
  // It ends where the row does, or where the last box in it sticks out.
  const last = Math.max(end(inner, along), ...ones.map(({ to }) => to));
  expect(Math.abs(at - last), `the end of ${path}`).toBeLessThan(1);
}
const each = (tree: Tree, then: (why: Why, path: string) => void, means = MEANS): number => {
  const laid = new Map(tree.boxes.map(({ name }) => [name, layPage(tree, name, means)]));
  let count = 0;
  for (const { path } of entries(tree)) {
    const page = laid.get(path.split(".")[0] ?? "");
    const why = page && whyIn(page, path);
    if (why?.home.path === path) {
      count++;
      then(why, path);
    }
  }
  return count;
};

it("leaves nothing out, in all of our drawings and in random ones", () => {
  const own = [Lair, Post, Chat, Settings, Chats].map((tree) => each(tree, covers));
  expect(own.reduce((sum, one) => sum + one, 0)).toBeGreaterThan(30);
  let menus = 0;
  const coversMenu = (why: Why, path: string): void => {
    covers(why, path);
    menus += path === "Page.Menu" ? 1 : 0;
  };
  for (let seed = 0; seed < 150; seed++) {
    each(randomTree(seed), covers);
    // The same with a menu open that stands at one of the boxes.
    each(randomMenu(seed), coversMenu, { ...MEANS, over: "Page.Menu" });
  }
  // The others hold nothing.
  expect(menus).toBeGreaterThan(50);
});
