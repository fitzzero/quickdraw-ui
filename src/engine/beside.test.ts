// A menu at its button: on which side it stands, where it moves in, and when nobody sees it. All of it in numbers, on a
// page of 400 by 800.
import { expect, it } from "vitest";
import { box, button, column, drawing, field, link, row, same, screen, text } from "#draw/index";
import { EDGE } from "#engine/beside";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import type { Part } from "#engine/given";
import { layOutStanding } from "#engine/layout";
import { lacks } from "#engine/page";
import type { Box, Side, Tree } from "#bones/tree";
import type { Skin } from "#skin/skin";
import { sample } from "#twin/sample";

const PHONE = { wide: 400, high: 800 };
/** The room between a button and its menu, when nobody says another one. */
const GAP = 6;
type Boxes = Exclude<Parameters<typeof screen>[0], string>;
/** A menu with all that is in it. */
type One = Boxes[string];
const lay = (boxes: Boxes, more: Parameters<typeof layPage>[3] = {}): Fixture =>
  layPage(drawing({ Home: screen(boxes) }), "Home", PHONE, { values: OPEN, ...more });
/** What code gives to a page with an open menu. */
const OPEN = { More: () => undefined, Menu: { onClose: null }, Sub: {}, Hint: true, is: "on" };

/** A button of 100 by 40, so far from the left and from the top of the page. */
const at = (left: number, top: number): Boxes => ({
  Above: box.high(top),
  Line: row.high(40)({ Before: box.wide(left), More: button("More").wide(100).high(40) }),
});
/** A menu of 160 by 90. */
const menu = column.wide(160).high(90).over("Home");

it("stands below or above its button, in line with it as `at` says", () => {
  const where = (one: One): readonly number[] =>
    lay({ ...at(150, 300), Menu: one })
      .place("Menu")
      .slice(0, 2);
  const [below, above] = [340 + GAP, 300 - GAP - 90];
  expect(where(menu.below("More")({}))).toEqual([150, below]);
  expect(where(menu.below("More").at("left")({}))).toEqual([150, below]);
  expect(where(menu.below("More").at("middle")({}))).toEqual([120, below]);
  expect(where(menu.below("More").at("right")({}))).toEqual([90, below]);
  expect(where(menu.above("More")({}))).toEqual([150, above]);
  expect(where(menu.above("More").at("top middle")({}))).toEqual([120, above]);
  expect(where(menu.above("More").at("bottom right")({}))).toEqual([90, above]);
});

it("stands to its right or left as well", () => {
  const where = (one: One): readonly number[] =>
    lay({ ...at(150, 300), Menu: one })
      .place("Menu")
      .slice(0, 2);
  const menuAt = column.wide(100).high(90).over("Home");
  expect(where(menuAt.rightOf("More")({}))).toEqual([256, 300]);
  expect(where(menuAt.leftOf("More")({}))).toEqual([44, 300]);
  expect(where(menuAt.leftOf("More").at("middle")({}))).toEqual([44, 275]);
  expect(where(menuAt.rightOf("More").at("bottom")({}))).toEqual([256, 250]);
});

it("is as far away as somebody has written, or as the look says", () => {
  const where = (one: One, skin = BARE): number =>
    lay({ ...at(150, 300), Menu: one }, { skin }).place("Menu")[1] ?? 0;
  expect(where(menu.below("More", 20)({}))).toBe(360);
  expect(where(menu.above("More", 20)({}))).toBe(190);
  const wide: Skin = { ...BARE, over: { apart: 15 } };
  expect(where(menu.below("More")({}), wide)).toBe(355);
  expect(where(menu.below("More", 20)({}), wide)).toBe(360);
});

it("goes to the other side where there's no room, at each of the four edges", () => {
  const where = (left: number, top: number, one: One): readonly number[] =>
    lay({ ...at(left, top), Menu: one })
      .place("Menu")
      .slice(0, 2);
  expect(where(10, 700, menu.below("More")({}))).toEqual([10, 700 - GAP - 90]);
  expect(where(10, 50, menu.above("More")({}))).toEqual([10, 90 + GAP]);
  expect(where(300, 300, menu.rightOf("More")({}))).toEqual([300 - GAP - 160, 300]);
  expect(where(100, 300, menu.leftOf("More")({}))).toEqual([200 + GAP, 300]);
  // One pixel more or less decides.
  const last = 800 - EDGE - 90 - GAP - 40;
  expect(where(10, last, menu.below("More")({}))[1]).toBe(last + 40 + GAP);
  expect(where(10, last + 1, menu.below("More")({}))[1]).toBe(last + 1 - GAP - 90);
});

it("moves in until it reaches over no edge, whatever side it's on", () => {
  const where = (left: number, top: number, one: One): readonly number[] =>
    lay({ ...at(left, top), Menu: one })
      .place("Menu")
      .slice(0, 2);
  expect(where(280, 300, menu.below("More")({}))).toEqual([400 - EDGE - 160, 346]);
  expect(where(20, 300, menu.below("More").at("right")({}))).toEqual([EDGE, 346]);
  expect(where(20, 300, menu.below("More").at("middle")({}))).toEqual([EDGE, 346]);
  // In the corner, it does both.
  expect(where(280, 740, menu.below("More")({}))).toEqual([400 - EDGE - 160, 740 - GAP - 90]);
  expect(where(20, 740, menu.rightOf("More")({}))).toEqual([126, 800 - EDGE - 90]);
  // A button can be closer to the edge than a menu ever comes by itself. Then they're still in line.
  expect(where(3, 300, menu.below("More")({}))[0]).toBe(3);
  expect(where(297, 300, menu.below("More").at("right")({}))[0]).toBe(397 - 160);
});

it("stays on the side that somebody has drawn when neither has enough room", () => {
  const tall = column.wide(160).high(500).over("Home");
  const where = (one: One): readonly number[] => lay({ ...at(150, 380), Menu: one }).place("Menu");
  expect(where(tall.below("More")({}))).toEqual([150, 800 - EDGE - 500, 160, 500]);
  expect(where(tall.above("More")({}))).toEqual([150, EDGE, 160, 500]);
  // Nothing is larger than what it lies on.
  const huge = column.wide(900).high(2000).over("Home").below("More");
  expect(where(huge({}))).toEqual([EDGE, EDGE, 400 - 2 * EDGE, 800 - 2 * EDGE]);
});

it("is as wide as what is in it, and at least as wide as its box", () => {
  const wideOf = (one: One): unknown => lay({ ...at(150, 300), Menu: one }).place("Menu")[2];
  const below = column.over("Home").below("More");
  expect(wideOf(below({ Item: button("Sign out") }))).toBe(100);
  expect(wideOf(below({ Item: button("Sign out right now") }))).toBe(18 * 8);
  expect(wideOf(below.wide(60)({ Item: button("Sign out") }))).toBe(60);
  // Beside a wide box, that would look odd.
  const beside = lay({
    ...at(150, 300),
    Menu: column.over("Home").rightOf("More")({ Item: button("Out") }),
  });
  expect(beside.place("Menu")).toEqual([256, 300, 24, 20]);
  // Words break where there is no more room.
  const long = lay({
    ...at(10, 300),
    Menu: column.over("Home").below("More")({ Item: text("x".repeat(60)) }),
  });
  expect(long.place("Menu")).toEqual([EDGE, 346, 400 - 2 * EDGE, 40]);
});

it("is exactly as wide as a field from edge to edge", () => {
  const { place } = lay({
    Role: field("Role").high(44),
    Menu: column.over("Home").below("Role")({ Item: button("Admin") }),
  });
  expect(place("Role")).toEqual([0, 0, 400, 44]);
  expect(place("Menu")).toEqual([0, 50, 400, 20]);
});

it("goes along when its box is scrolled, and to the other side when there's no more room", () => {
  const scrolled: Record<string, number> = { List: 0 };
  const { place, part, ruler } = lay(
    {
      List: column.rest.scrolls({
        Above: box.high(900),
        More: button("More").high(40),
        Below: box.high(900),
      }),
      Foot: box.high(100),
      Menu: menu.below("More")({ Item: button("Item").high(90) }),
    },
    { scrolled },
  );
  const by = (much: number): readonly unknown[] => {
    scrolled["List"] = much;
    layOutStanding(part, ruler);
    return [place("Menu")[1], place("Item")[1], part.away.size > 0];
  };
  // Its button is below the end of the list.
  expect(by(0)[2]).toBe(true);
  expect(by(500)).toEqual([446, 446, false]);
  expect(by(600)).toEqual([346, 346, false]);
  // It may lie over what is below the list, but it stays on the page.
  expect(by(260)).toEqual([686, 686, false]);
  expect(by(230)).toEqual([574, 574, false]);
  // A bit of its button is still to be seen, and then nothing.
  expect(by(939)).toEqual([EDGE, EDGE, false]);
  expect(by(940)[2]).toBe(true);
  expect(by(201)[2]).toBe(false);
  expect(by(200)[2]).toBe(true);
});

it("is the same box for whoever has drawn it before, until it moves or goes out of sight", () => {
  const scrolled: Record<string, number> = { List: 300 };
  const { part, ruler } = lay(
    {
      List: column.rest.scrolls({
        Above: box.high(500),
        More: button("More"),
        Below: box.high(900),
      }),
      Menu: menu.below("More")({}),
    },
    { scrolled },
  );
  const moves = (by: number): boolean => {
    scrolled["List"] = by;
    const before = part.moves;
    layOutStanding(part, ruler);
    return part.moves > before;
  };
  expect([moves(300), moves(301), moves(301), moves(900), moves(900)]).toEqual([
    ...[false, true, false, true, false],
  ]);
});

it("isn't there when its button isn't, and comes back with it", () => {
  const tree = drawing({
    Home: screen({
      Side: column.onlyIn("on")({ More: button("More") }),
      Menu: menu.below("More")({ Item: button("Item") }),
    }),
  });
  const seen = (is: string | null): readonly (boolean | undefined)[] => {
    const { part, find } = layPage(tree, "Home", PHONE, {
      values: { ...OPEN, is, Item: () => undefined },
    });
    return ["Menu", "Item"].map((name) => part.isThere[find(name).at]);
  };
  expect(seen("on")).toEqual([true, true]);
  expect(seen(null)).toEqual([false, false]);
});

it("can stand at a box in another menu, whichever of them is written first", () => {
  const sub = column.wide(80).high(50).over("Home").rightOf("Two")({});
  const main = column.wide(120).over("Home").below("More")({
    One: button("One").high(30),
    Two: button("Two").high(30),
  });
  for (const boxes of [
    { ...at(20, 100), Menu: main, Sub: sub },
    { ...at(20, 100), Sub: sub, Menu: main },
  ]) {
    const { place, part } = lay(boxes);
    expect(place("Two")).toEqual([20, 176, 120, 30]);
    expect(place("Sub")).toEqual([146, 176, 80, 50]);
    // What comes later lies over what comes before it.
    const names = part.list.cells.map(({ box: { name } }) => name);
    expect(names.indexOf("Sub")).toBeGreaterThan(names.indexOf("Two"));
  }
});

it("can lie on something else than its button does, and stays inside of that", () => {
  const { place } = lay({
    Side: column.high(300)({ Places: box.rest, User: button("User").high(40) }),
    Main: column.rest({ Text: text("Hi") }),
    Menu: column.wide(100).high(60).over("Main").above("User")({}),
  });
  expect(place("Main")).toEqual([0, 300, 400, 500]);
  // Above, it would leave what it lies on.
  expect(place("Menu")).toEqual([0, 306 + 2, 100, 60]);
});

it("stands between two boxes, with one for each direction", () => {
  const { place } = lay({
    ...at(50, 100),
    Side: box.wide(200).high(80),
    Menu: column.wide(60).high(30).over("Home").below("More").rightOf("Side")({}),
  });
  expect(place("Menu")).toEqual([206, 146, 60, 30]);
});

it("stands at the button in the row that it's open for, and nobody sees it without that", () => {
  const tree = drawing({
    Home: screen({
      Head: box.high(50),
      List: column.rest.scrolls({
        Chat: row.many.high(70)({ Name: text.rest, More: button("⋯").wide(40).high(70) }),
      }),
      Menu: column.wide(120).over("Home").below("More").at("right")({ Item: button("Item") }),
      Hint: text("Hint").over("Home").below("Chat"),
    }),
  });
  const [scrolled, cursors] = [{} as Record<string, number>, new Set<string>()];
  const values = sample(tree, "Home", { Menu: true, Hint: true });
  const page = layPage(tree, "Home", PHONE, { scrolled, cursors, values });
  const { place, part, find, rowsAt, ruler } = page;
  const press = (name: string, one: Part): readonly number[] | "away" => {
    const { at: own } = find(name);
    part.rowsFor.set(own, [one]);
    layOutStanding(part, ruler);
    return part.away.has(own) ? "away" : place(name).slice(0, 2);
  };
  expect(part.away).toEqual(new Set([find("Menu").at, find("Hint").at]));
  const [first, second, third] = rowsAt(part, find("Chat").at) as [Part, Part, Part];
  // A scroll bar takes 10 at the right.
  expect(press("Menu", first)).toEqual([390 - 120, 50 + 70 + GAP]);
  expect(press("Menu", third)).toEqual([390 - 120, 50 + 3 * 70 + GAP]);
  expect(press("Hint", second)).toEqual([0, 50 + 2 * 70 + GAP]);
  scrolled["List"] = 100;
  expect(press("Menu", third)).toEqual([390 - 120, 160 + GAP]);
  expect(press("Menu", first)).toBe("away");
  // Whoever types in it isn't disturbed. It stays, as near to its button as the page goes.
  cursors.add("Menu");
  expect(press("Menu", first)).toEqual([390 - 120, 50 + 70 - 100 + GAP]);
  cursors.clear();
  // And with its row, it goes for good.
  scrolled["List"] = 0;
  first.number = -1;
  expect(press("Menu", first)).toBe("away");
});

it("goes along to a page that repeats its part, and means the button there", () => {
  const tree = drawing({
    Desk: screen.row({
      Side: column.wide(200)({ Places: box.rest, User: button("User").high(40) }),
      Main: box.rest,
      "User menu": column.wide(150).high(80).over("Desk").above("User")({ Out: button("Out") }),
    }),
    Phone: screen({
      "User menu": same("Desk.User menu").over("Phone"),
      Main: box.rest,
      Drawer: same("Desk.Side").over("Phone").at("left"),
    }),
  });
  const values = { "User menu": { Out: () => undefined }, Drawer: { User: () => undefined } };
  const phone = layPage(tree, "Phone", PHONE, { values });
  expect(phone.place("User")).toEqual([0, 760, 200, 40]);
  expect(phone.place("User menu")).toEqual([0, 760 - GAP - 20, 150, 20]);
  // The drawer is closed, so nobody sees its button.
  const closed = layPage(tree, "Phone", PHONE, { values: { ...values, Drawer: null } });
  expect(closed.part.isThere[closed.find("User menu").at]).toBe(false);
});

it("stands at its button on a page that borrows both, without another word", () => {
  const list = column.wide(160).high(90);
  const tree = drawing({
    Desk: screen({
      Head: row.high(40)({ Title: text("Desk").rest, User: button("User").wide(100).high(40) }),
      Users: list.over("Desk").below("Head.User").at("right")({ Choice: row.many({ Name: text }) }),
    }),
    Phone: screen({ Above: box.high(100), Top: same("Desk.Head"), Users: same("Desk.Users") }),
    Watch: screen({
      User: same("Desk.Head.User"),
      Users: list.over("Watch.User").below("Watch.User")({ Choice: same("Desk.Users.Choice") }),
    }),
  });
  const pageOf = (name: string): Fixture =>
    layPage(tree, name, PHONE, { values: sample(tree, name, { Users: true }) });
  const [phone, watch] = [pageOf("Phone"), pageOf("Watch")];
  expect(phone.place("Users")).toEqual([400 - 160, 140 + GAP, 160, 60]);
  // A borrowed button can't have anything in it, either.
  expect(watch.find("Users").up).toBe(0);
  expect(watch.place("Users")).toEqual([0, 40 + GAP, 160, 60]);
  // And a borrowed list is something that one can choose from.
  for (const { find } of [phone, watch]) {
    expect(find("User").menus?.map(({ at: own }) => own)).toEqual([find("Users").at]);
  }
});

it("means the button of its own part, where a part is on a page twice", () => {
  const tree = drawing({
    Card: column({
      More: button("More").high(30),
      Hint: text("Hint").over("Card").below("More"),
    }),
    Home: screen({
      One: same("Card").high(200),
      Two: same("Card").high(200),
    }),
  });
  const values = {
    One: { More: () => undefined, Hint: true },
    Two: { More: () => undefined, Hint: true },
  };
  const { part } = layPage(tree, "Home", PHONE, { values });
  const hints = part.list.cells.filter(({ box: { name } }) => name === "Hint");
  expect(hints.map(({ at: hint }) => part.y[hint])).toEqual([36, 236]);
});

it("never goes round in a circle, whatever a page repeats", () => {
  // The drawing itself has no circle, so nobody refuses it. Only on the second page and on the third, there is one.
  const near = (side: Side, to: string): Pick<Box, "near"> => ({ near: [{ side, to }] });
  const inside = [{ name: "Places" }, { name: "User", high: 40 }];
  const menuOf = { name: "Menu", wide: 150, high: 80, inside: [{ name: "Out" }] };
  const tree: Tree = {
    boxes: [
      {
        ...{ name: "Desk", kind: "screen" },
        inside: [
          { name: "Side", inside },
          { ...menuOf, over: "Desk", ...near("below", "Desk.Side.User") },
        ],
      },
      {
        ...{ name: "Phone", kind: "screen" },
        // The menu stands at a button in the drawer, and the drawer at one in the menu.
        inside: [
          { name: "Menu", same: "Desk.Menu", over: "Phone" },
          { name: "Drawer", same: "Desk.Side", over: "Phone", ...near("below", "Desk.Menu.Out") },
        ],
      },
      {
        ...{ name: "Card", kind: "screen" },
        // It lies over something in itself.
        inside: [{ name: "Copy", same: "Desk.Side", over: "Desk.Side.Places" }],
      },
    ],
    arrows: [],
  };
  const values = { Menu: true, Drawer: true, Copy: true };
  const phone = layPage(tree, "Phone", PHONE, { values });
  const [, top = 0, , high = 0] = phone.place("User");
  expect(phone.place("Menu")[1]).toBe(top + high + GAP);
  expect(phone.find("Drawer").stands).toBeUndefined();
  const card = layPage(tree, "Card", PHONE, { values });
  expect(card.find("Copy").up).toBe(0);
});

it("stands at a button in a part that its page shows, also where that part is there twice", () => {
  const more: Box = { name: "More", kind: "button", high: 40, wide: 100 };
  const menuAt = (to: string): Box => ({
    ...{ name: "Menu", over: "Home", at: "left", wide: 160, high: 90, inside: [{ name: "Out" }] },
    near: [{ side: "below", to }],
  });
  const pageWith = (...inside: readonly Box[]): Tree => ({
    boxes: [
      { name: "Home", kind: "screen", inside },
      { name: "Bar", inside: [more] },
    ],
    arrows: [],
  });
  const topOf = (tree: Tree): number | undefined =>
    layPage(tree, "Home", PHONE, { values: { Menu: true } }).place("Menu")[1];
  const [one, two] = ["One", "Two"].map((name): Box => ({ name, same: "Bar", high: 100 }));
  const free: Box = { name: "Free", high: 200 };
  expect(topOf(pageWith(free, one as Box, menuAt("Bar.More")))).toBe(240 + GAP);
  // On a page with two of them, it's the first one.
  expect(topOf(pageWith(one as Box, two as Box, menuAt("Bar.More")))).toBe(40 + GAP);
  // And a button of the page itself is nearer than one in a part, even if both are the same.
  const own: Box = { name: "Own", same: "Bar.More" };
  expect(topOf(pageWith(one as Box, own, menuAt("Home.Own")))).toBe(140 + GAP);
});

it("knows when what it is to stand at isn't on this page", () => {
  const tree: Tree = {
    boxes: [
      {
        ...{ name: "Home", kind: "screen" },
        inside: [
          { name: "Text" },
          { name: "Menu", over: "Home", near: [{ side: "below", to: "Bar.More" }] },
        ],
      },
      { name: "Bar", inside: [{ name: "More", kind: "button" }] },
    ],
    arrows: [],
  };
  const { find } = layPage(tree, "Home", PHONE, { values: { Menu: true } });
  expect(lacks(find("Menu"), "below")).toBe(true);
  expect(lacks(find("Text"), "below")).toBe(false);
  const [home, bar] = tree.boxes as readonly [Box, Box];
  const shows: Tree = {
    ...{
      ...tree,
      boxes: [{ ...home, inside: [{ name: "Bar", same: "Bar" }, ...(home.inside ?? [])] }, bar],
    },
  };
  const there = layPage(shows, "Home", PHONE, { values: { Menu: true } });
  expect(lacks(there.find("Menu"), "below")).toBe(false);
});

it("lies in its corner when its box isn't on this page", () => {
  const tree = drawing({
    Desk: screen({
      Head: row({ More: button("More") }),
      Main: column.rest({
        Text: text("Hi"),
        Menu: column.over("Desk.Main").below("Head.More").at("right")({ Item: link("Item") }),
      }),
    }),
    Phone: screen({ Main: same("Desk.Main").rest }),
  });
  const phone = layPage(tree, "Phone", PHONE, { values: { Main: { Menu: { Item: "/" } } } });
  expect(phone.place("Menu")).toEqual([400 - 32, 0, 32, 20]);
});
