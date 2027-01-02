// All looks of a part, beside it on the board: which there are, where they stand, and what follows from a press on one.
import { afterEach, expect, it, vi } from "vitest";
import { anyBoard } from "#board/boards";
import { MEANS, widths } from "#board/fixture";
import { layPage } from "#board/lay";
import { common, type Point, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { clearIn, type Pane, rectOnPane, type View } from "#board/view";
import { alone } from "#board/wire";
import { readText } from "#bones/text";
import { MOUSE } from "#web/board/aim";
import { duplicate } from "#web/board/changes";
import { showBelow } from "#web/board/does";
import { find } from "#web/board/find";
import { surfaceOn, surfaceWith } from "#web/board/fixture";
import { Library } from "#web/board/library";
import { look } from "#web/board/look";
import { lyingOn } from "#web/board/lying";
import { measureOf } from "#web/board/paint";
import type { Picture } from "#web/board/picture";
import type { Desk } from "#web/board/press";
import { hintsOf } from "#web/board/several-items";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { goToPart } from "#web/board/uses";

vi.setConfig({ testTimeout: 60_000 });

const SIDE = `Side: 280 x 700
  Links: rest
    Home: link
  User: 60 high
    Me: button, only in signed in
    In: link "Sign in", only in signed out
    Wait: text "One moment", only in loading
`;
const TEXT = `Home: screen, 390 x 844
  Side: same as Side
  List: rest, only in full
  None: rest, only in empty
${SIDE}`;
const PLACES = { Home: [0, 0], Side: [0, 1000] } as const;

/** What one sees of them once all are laid out. On a busy machine that takes several pictures of the board. */
function looksOf({ library }: Surface): readonly Picture[] {
  for (let k = 0; k < 1000 && library?.step(Number.POSITIVE_INFINITY); k++) {
    // One more picture.
  }
  return library?.all ?? [];
}
/** The same once everything has come to rest. */
function rest(surface: Surface): readonly Picture[] {
  for (const sheet of surface.sheets.all) {
    sheet.glide.follow(sheet.laid);
    sheet.glide.step(Number.POSITIVE_INFINITY);
    sheet.at = sheet.place;
  }
  return looksOf(surface);
}
function withLooks(surface: Surface): Surface {
  surface.view = { x: 600, y: 1000, zoom: 0.5 };
  surface.library = new Library(surface);
  rest(surface);
  return surface;
}
const open = (text = TEXT, places: Parameters<typeof surfaceWith>[1] = PLACES): Surface =>
  withLooks(surfaceWith(text, places));
const saysOf = (all: readonly Picture[]): readonly string[] => all.map((one) => one.look.says);
/** The names of what one sees in a look, or in the part itself. */
const namesIn = ({ glide }: Pick<Picture, "glide">): readonly string[] =>
  glide.goal.page.cells.filter(({ at }) => glide.goal.part.isThere[at]).map(({ box }) => box.name);
const named = (surface: Surface, says: string): Picture =>
  surface.library?.all.find((one) => one.look.says === says) as Picture;
const press = (surface: Surface, says: string): void => {
  surface.library?.show(named(surface, says));
  rest(surface);
};
const sideOf = (surface: Surface) => surface.sheetNamed("Side") as Pick<Picture, "glide">;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("has each look of a part beside it, half as large, and none of a page", () => {
  const { library } = open();
  const all = library?.all ?? [];
  expect(saysOf(all)).toEqual(["", "signed out", "loading"]);
  expect(all.map(({ name }) => name)).toEqual(["Side", "Side", "Side"]);
  expect(all.map((one) => namesIn(one).at(-1))).toEqual(["Me", "In", "Wait"]);
  const [first, second, third] = all.map(({ rect }) => rect);
  expect(first).toMatchObject({ x: 314, y: 1000 });
  expect((first?.wide ?? 0) / 280).toBeCloseTo(0.47, 2);
  // Two in the first line, and the next line ends where the part does.
  expect(second?.y).toBe(1000);
  expect(third?.x).toBe(314);
  expect((third?.y ?? 0) + (third?.high ?? 0)).toBeCloseTo(1700, 5);
});

it("shows one in the part after a press, and nobody else sees that", () => {
  const wire = alone({ n: 0, text: TEXT, beside: { places: PLACES, notes: [] } }, () => 0);
  const own = withLooks(surfaceOn(wire));
  const other = withLooks(surfaceOn(wire.seat({ id: "ben", name: "Ben" })));
  press(own, "signed out");
  expect(namesIn(sideOf(own))).toEqual(["Side", "Links", "Home", "User", "In"]);
  expect(own.picked).toBe("Side");
  const shownOn = ({ library }: Surface): readonly string[] =>
    saysOf(library?.all.filter(({ isShown }) => isShown) ?? []);
  expect([shownOn(own), shownOn(other)]).toEqual([["signed out"], [""]]);
  expect(namesIn(sideOf(other))).toContain("Me");
  // Nobody has drawn anything, so there is nothing to take back either.
  expect(own.copy.canUndo()).toBe(false);
  expect(own.copy.shown).toEqual(other.copy.shown);
  // One more state in the drawing of one of them is one more look for both, right away.
  own.make([
    { do: "add", into: "Side.User", box: { name: "Old", kind: "text", onlyIn: "too old" } },
  ]);
  expect(saysOf(rest(own))).toEqual(["", "signed out", "loading", "too old"]);
  expect(saysOf(rest(other))).toEqual(["", "signed out", "loading", "too old"]);
});

it("opens what lies on top in a look, and closes it with the next one", () => {
  const menu = `  Menu: 200 x 100, over Side, middle
    Leave: button
    Sure: 80 x 40, over Side, only in asked
      Yes: button
`;
  const surface = open(TEXT + menu);
  const all = ["", "signed out", "loading", "Menu", "asked"];
  expect(saysOf(surface.library?.all ?? [])).toEqual(all);
  const usual = ["Side", "Links", "Home", "User", "Me"];
  for (const [says, names, picked] of [
    ["Menu", [...usual, "Menu", "Leave"], "Side.Menu"],
    ["asked", [...usual, "Menu", "Leave", "Sure", "Yes"], "Side.Menu"],
    ["", usual, "Side"],
  ] as const) {
    press(surface, says);
    expect(namesIn(sideOf(surface))).toEqual(names);
    expect(surface.picked).toBe(picked);
    expect(named(surface, says).isShown).toBe(true);
  }
});

it("follows a hand that is still down, and goes back when nothing comes of it", () => {
  const surface = open();
  const { glide } = sideOf(surface);
  const { tree } = readText(TEXT.replace("    Home: link\n", "    Home: link\n    New: link\n"));
  const all = surface.library?.all ?? [];
  glide.follow(layPage(tree, "Side", surface.looks), { box: "Side.Links.New" });
  const much = all.map(({ picture }) => picture.much);
  surface.library?.step(0);
  // They are the same ones, so nothing comes into sight anew.
  expect([much, all.map(({ picture }) => picture.much)]).toEqual([
    [1, 1, 1],
    [1, 1, 1],
  ]);
  expect(looksOf(surface)).toEqual(all);
  expect(all.map((one) => namesIn(one).includes("New"))).toEqual([true, true, true]);
  expect(rest(surface).some((one) => namesIn(one).includes("New"))).toBe(false);
});

it("lets a hand go first, and then lays out whichever has waited longest", () => {
  const surface = open();
  const { glide } = sideOf(surface);
  const all = surface.library?.all ?? [];
  let time = 0;
  // Each time that somebody looks at the clock, 1.5 milliseconds have gone by.
  vi.spyOn(performance, "now").mockImplementation(() => (time += 1.5));
  const seen: string[] = [];
  for (let k = 0; k < 6; k++) {
    // With each picture of the board, the hand is somewhere else.
    const { tree } = readText(TEXT.replace("Home: link", `Home: link, ${40 + k} high`));
    glide.follow(layPage(tree, "Side", surface.looks), { box: "Side.Links.Home" });
    const before = all.map(({ glide: one }) => one);
    expect(surface.library?.step(16)).toBe(true);
    seen.push(saysOf(all.filter((one, at) => one.glide !== before[at])).join());
  }
  expect(seen).toEqual(["", "signed out", "loading", "", "signed out", "loading"]);
});

it("shows what needs two states at once beside the part, and in the part with a press on that", () => {
  const surface = open(
    `Side: 280 x 400
  Room: 40 high, many, only in filled
  Gray: 40 high, many, only in loading
  Late: text "The server is slow", only in loading, only in slow
`,
    { Side: [0, 1000] },
  );
  const all = surface.library?.all ?? [];
  expect(all.map((one) => [one.look.says, namesIn(one)])).toEqual([
    ["", ["Side", "Room"]],
    ["loading", ["Side", "Gray"]],
    ["loading, slow", ["Side", "Gray", "Late"]],
  ]);
  const inPart = (): readonly string[] => namesIn(surface.sheets.all[0] as Sheet);
  for (const [says, names] of [
    ["loading, slow", ["Side", "Gray", "Late"]],
    ["loading", ["Side", "Gray"]],
    ["", ["Side", "Room"]],
  ] as const) {
    press(surface, says);
    expect(inPart()).toEqual(names);
    const shown = surface.library?.all.filter(({ isShown }) => isShown) ?? [];
    expect(saysOf(shown)).toEqual([says]);
  }
});

it("shows another part in there as one looks at it right now, and never says that this is another look", () => {
  const bill = `Bill: 200 x 100
  Now: rest
    Pay: button, only in open
    Paid: text, only in paid
`;
  const surface = open(
    `${TEXT.replace("  Links: rest\n", "  Bill: same as Bill\n  Links: rest\n")}${bill}`,
    {
      ...PLACES,
      Bill: [0, 2000],
    },
  );
  const ofSide = (): readonly Picture[] => rest(surface).filter(({ name }) => name === "Side");
  expect(saysOf(ofSide())).toEqual(["", "signed out", "loading"]);
  expect(ofSide().map((one) => namesIn(one).includes("Paid"))).toEqual([false, false, false]);
  surface.choose("Bill.Now", "paid");
  expect(ofSide().map((one) => namesIn(one).includes("Paid"))).toEqual([true, true, true]);
  expect(saysOf(rest(surface).filter(({ isShown }) => isShown))).toEqual(["", "paid"]);
  // And a press on one leaves it like that.
  press(surface, "signed out");
  expect(namesIn(sideOf(surface))).toContain("Paid");
});

it("keeps them while their part gets another name, and lets them go along with it", () => {
  const surface = open();
  const [first] = surface.library?.all ?? [];
  surface.make([{ do: "rename", box: "Side", name: "Rail" }]);
  expect(rest(surface)[0]).toBe(first);
  expect(first?.name).toBe("Rail");
  // It hangs on a hand, and nobody has put it anywhere yet.
  const sheet = surface.sheetNamed("Rail") as Sheet;
  const before = first?.rect;
  sheet.at = [500, 1200];
  surface.library?.step(16);
  expect(first?.rect).toEqual({ ...before, x: (before?.x ?? 0) + 500, y: (before?.y ?? 0) + 200 });
});

it("says how many there are when there is no room for them, and each press shows the next one", () => {
  const text = `${TEXT}Shop: screen, 390 x 844\nHelp: screen, 390 x 844\n`;
  const surface = open(text, { ...PLACES, Shop: [330, 1000], Help: [0, 1760] });
  const { library } = surface;
  expect(library?.all).toEqual([]);
  const seen: unknown[] = [];
  for (let k = 0; k < 4; k++) {
    seen.push([library?.wordsFor({ name: "Side" }), namesIn(sideOf(surface)).at(-1)]);
    library?.show(library.next({ name: "Side" }) as Picture);
    rest(surface);
  }
  expect(seen).toEqual([
    [["3 states"], "Me"],
    [["signed out, 2 of 3", "2 of 3"], "In"],
    [["loading, 3 of 3", "3 of 3"], "Wait"],
    [["3 states"], "Me"],
  ]);
  // Once somebody has made room, they are there, and nothing stands beside the name any more.
  surface.make([], { places: { Shop: [2000, 0] } });
  expect(saysOf(rest(surface))).toEqual(["", "signed out", "loading"]);
  expect(library?.wordsFor({ name: "Side" })).toEqual([]);
});

it("doesn't say so beside the states of the part itself, which stand there already", () => {
  const bar = `Bar: row, 300 x 60\n  Name: text, only in shown\n  New name: field, only in changing\n`;
  const text = `Home: screen, 390 x 844\n  Bar: same as Bar\n${bar}Shop: screen, 390 x 844\n`;
  const surface = open(text, { Home: [0, 0], Bar: [0, 1000], Shop: [400, 1000] });
  expect(saysOf(surface.library?.all ?? [])).toEqual(["", "changing"]);
  surface.make([{ do: "add", box: { name: "Help", kind: "screen" } }], {
    places: { Help: [0, 1070] },
  });
  expect(rest(surface)).toEqual([]);
  expect(surface.library?.wordsFor({ name: "Bar" })).toEqual([]);
});

it("leaves them their room when a part gets a copy", () => {
  const surface = open();
  surface.pick("Side");
  duplicate(surface);
  const all = rest(surface);
  expect(saysOf(all)).toEqual(["", "signed out", "loading", "", "signed out", "loading"]);
  expect(all[1]?.rect).toMatchObject({ y: 1000 });
});

const DESK: Pane = { wide: 1280, high: 800, top: 46, bottom: 78, side: 24 };
const PHONE: Pane = { wide: 390, high: 780, top: 38, bottom: 72, side: 10 };
/** Whether nothing covers it from there, and all of it is in the window. */
function isInSight(view: View, pane: Pane, rect: Rect): boolean {
  const { x, y, wide, high } = rectOnPane(view, pane, rect);
  const clear = clearIn(pane);
  const isOut = x < clear.x - 1 || y < clear.y - 1;
  return !isOut && x + wide < clear.x + clear.wide + 1 && y + high < clear.y + clear.high + 1;
}
/** Which of its looks one sees as a whole from where a press leads. */
function seenAfter(surface: Surface, pane: Pane, to: string): readonly boolean[] {
  surface.pane = pane;
  look(surface, to);
  const view = surface.goal as View;
  return rest(surface).map(({ rect }) => rect !== undefined && isInSight(view, pane, rect));
}

it("is in sight along with its part, unless that gets too small to draw in", () => {
  const three = open();
  expect(seenAfter(three, DESK, "Side")).toEqual([true, true, true]);
  expect(seenAfter(three, PHONE, "Side")).toEqual([true, true, true]);
  expect(three.goal?.zoom).toBeGreaterThan(0.6);
  // Two more of them, and on a phone the part would only be half as large.
  const more = ["old", "slow"].map((is) => `    Now ${is}: text, only in ${is}\n`);
  const five = open(TEXT + more.join(""));
  expect(seenAfter(five, DESK, "Side")).toEqual([true, true, true, true, true]);
  expect(seenAfter(five, PHONE, "Side")).toContain(false);
  const side = lyingOn(five).find(({ name }) => name === "Side") as Rect;
  expect(isInSight(five.goal as View, PHONE, side)).toBe(true);
  expect(five.goal?.zoom).toBeGreaterThan(0.9);
});

it("comes into sight for whoever presses the small sign, near enough to draw in the part", () => {
  const surface = open();
  surface.pane = DESK;
  const wideFrom = (zoom: number): readonly [wide: number, areThere: boolean] => {
    surface.view = { x: 195, y: 422, zoom };
    goToPart(surface, "Home.Side");
    const view = surface.goal as View;
    const all = rest(surface).map(({ rect }) => rect !== undefined && isInSight(view, DESK, rect));
    return [view.zoom * 280, all.length === 3 && all.every(Boolean)];
  };
  // From further away, the part with its looks is wide enough, but nobody could draw in the part itself.
  for (const zoom of [0.1, 0.3, 0.55]) {
    const [wide, areThere] = wideFrom(zoom);
    expect([wide > 260, areThere]).toEqual([true, true]);
  }
  // Whoever is near already stays as near.
  expect(wideFrom(0.9)).toEqual([0.9 * 280, true]);
});

it("has its place in the first view of a board, before anybody has worked them out", () => {
  const surface = surfaceWith(TEXT, { Home: [0, 0], Side: [500, 0] });
  for (const pane of [DESK, PHONE]) {
    surface.library = undefined;
    surface.pane = pane;
    look(surface, "");
    surface.view = surface.goal as View;
    surface.library = new Library(surface);
    const all = rest(surface).map(({ rect }) => rect as Rect);
    expect(all).toHaveLength(3);
    expect(all.every((rect) => isInSight(surface.view, pane, rect))).toBe(true);
  }
});

it("takes them away for oneself, and works nothing out for them then", () => {
  const surface = open();
  surface.showsLooks = false;
  expect(rest(surface)).toEqual([]);
  expect(surface.library?.wordsFor({ name: "Side" })).toEqual([]);
  surface.showsLooks = true;
  expect(rest(surface)).toHaveLength(3);
});

it("has all of them on paper at once, also those that nobody has seen yet", () => {
  const surface = open();
  surface.view = { x: 90_000, y: 0, zoom: 1 };
  surface.library = new Library(surface);
  expect(rest(surface)).toEqual([]);
  const { library } = surface.forPaper(surface.looks);
  expect(saysOf(library?.all ?? [])).toEqual(["", "signed out", "loading"]);
  expect(library?.all.map(({ picture }) => picture.much)).toEqual([1, 1, 1]);
});

it("never lies on anything, on 300 boards", () => {
  const dice = new Dice(77);
  let [count, crowded] = [0, 0];
  for (let k = 0; k < 300; k++) {
    const { pages, words } = anyBoard(dice);
    const states = ["", ...["here", "there", "loading", "failed", "old"].slice(dice.below(5))];
    const text = pages.map(({ name, wide, high }, at) => {
      const isPart = at % 3 > 0;
      const inside = states.map((is, one) => {
        const only = isPart && is ? `, only in ${is}` : "";
        return `    Box ${one}: ${Math.round(dice.from(10, high / 2))} high${only}\n`;
      });
      const use = pages[at + 1] && !isPart ? `  Part: same as ${pages[at + 1]?.name}\n` : "";
      return `${name}: ${isPart ? "" : "screen, "}${wide} x ${high}\n  In: rest\n${inside.join("")}${use}`;
    });
    const surface = withLooks(
      surfaceWith(
        text.join(""),
        Object.fromEntries(pages.map(({ name, x, y }) => [name, [x, y]])),
        words.map(({ rect }, at) => ({ id: `n${at}`, says: "Some words", at: [rect.x, rect.y] })),
      ),
    );
    surface.view = { x: 4000, y: 2500, zoom: 0.1 };
    const all = rest(surface);
    const rects = all.map(({ rect }) => rect as Rect);
    const lying = lyingOn(surface);
    for (const [at, rect] of rects.entries()) {
      const others = [...lying, ...rects.slice(0, at)];
      expect(others.filter((one) => common(one, rect) > 0.01)).toEqual([]);
    }
    count += all.length;
    crowded += pages.filter(({ name }) => surface.library?.wordsFor({ name }).length).length;
  }
  expect(Math.min(count, crowded * 20)).toBeGreaterThan(1000);
});

it("rests while somebody walks through the drawing", () => {
  const surface = open();
  const count = rest(surface).length;
  expect(count).toBeGreaterThan(1);
  look(surface, "");
  const { goal } = surface;
  const nothing = {
    states: surface.states,
    over: undefined,
    looks: [""],
    news: [],
    later: new Set<string>(),
    marks: undefined,
  };
  surface.play(nothing);
  expect(rest(surface)).toEqual([]);
  // The whole board is only what is drawn there. All looks stand at the right of that.
  look(surface, "");
  expect(surface.goal?.x).toBeLessThan(goal?.x ?? 0);
  surface.play(undefined);
  expect(rest(surface).length).toBe(count);
});

/** Moves a resting mouse to the middle of this look and shows what lies below it. */
function hoverLook(surface: Surface, picture: Picture): Point {
  const { x, y, wide, high } = picture.rect as Rect;
  const at = surface.seen([x + wide / 2, y + high / 2]);
  const measure = (): unknown => measureOf({ skin: MEANS.skin, wideOf: widths }, surface.view.zoom);
  const desk = { measure } as unknown as Desk;
  showBelow(find(at, MOUSE, surface, desk), surface);
  return at;
}

it("clears a resting mouse hover when undo removes the look beneath it", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const text = `Home: screen, 390 x 844
  Hello: title
Card: 280 x 300
  Me: button, only in signed in
`;
  const surface = open(text, { Home: [0, 0], Card: [0, 1000] });
  surface.make([
    { do: "add", into: "Card", box: { name: "Out", kind: "button", onlyIn: "signed out" } },
  ]);
  rest(surface);
  const picture = named(surface, "signed out");
  hoverLook(surface, picture);
  expect(surface.library?.hovered).toBe(picture);
  expect(hintsOf(surface).flat().join(" ")).toContain("Click shows it in the part");
  // Keyboard undo removes the second state while the mouse stays still.
  const refresh = vi.spyOn(surface.ears, "refresh");
  surface.undo();
  refresh.mockClear();
  rest(surface);
  expect(surface.library?.hovered).toBeUndefined();
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(hintsOf(surface).flat().join(" ")).not.toContain("Click shows it in the part");
});

it("clears a resting mouse hover when the part moves away or zooms below the visible size", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const surface = open();
  const picture = named(surface, "signed out");
  hoverLook(surface, picture);
  expect(surface.library?.hovered).toBe(picture);
  // Moving the part away leaves nothing under the still pointer.
  const refresh = vi.spyOn(surface.ears, "refresh");
  surface.make([], { places: { Side: [2000, 1000] } });
  refresh.mockClear();
  rest(surface);
  expect(surface.library?.hovered).toBeUndefined();
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(hintsOf(surface).flat().join(" ")).not.toContain("Click shows it in the part");
  // Zooming out below TINY removes looks from sight and clears the hover too.
  surface.make([], { places: { Side: [0, 1000] } });
  rest(surface);
  hoverLook(surface, named(surface, "signed out"));
  expect(surface.library?.hovered).toBeDefined();
  refresh.mockClear();
  surface.view = { ...surface.view, zoom: 0.05 };
  rest(surface);
  expect(surface.library?.hovered).toBeUndefined();
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("refreshes tool hints when undo toggles over on the hovered part in place", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const text = `Home: screen, 390 x 844
  Hello: title
Card: 240 x 500
  Open: button, only in signed in
  Out: button, only in signed out
`;
  const surface = open(text, { Home: [0, 0], Card: [0, 1000] });
  const picture = named(surface, "signed out");
  hoverLook(surface, picture);
  const says = (): string => hintsOf(surface).flat().join(" ");
  expect(says()).toBe("Click shows it in the part Pull puts it into a page");
  // Adding `over` reuses the same Picture instance on the shelf; hints must still update.
  const refresh = vi.spyOn(surface.ears, "refresh");
  surface.make([{ do: "set", box: "Card", facts: { over: "Home.Hello" } }]);
  refresh.mockClear();
  rest(surface);
  expect(surface.library?.hovered).toBe(picture);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(says()).toBe("Click shows it in the part");
  // Undoing `over` brings back the pull hint in place.
  surface.undo();
  refresh.mockClear();
  rest(surface);
  expect(surface.library?.hovered).toBe(picture);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(says()).toBe("Click shows it in the part Pull puts it into a page");
});

it("keeps a resting mouse hover across multi-frame layout of a new sibling state", () => {
  const surface = open();
  const picture = named(surface, "signed out");
  hoverLook(surface, picture);
  surface.make([
    { do: "add", into: "Side.User", box: { name: "Old", kind: "text", onlyIn: "too old" } },
  ]);
  // With a tight clock, the new look waits for a later frame; hovered must not flicker away.
  let time = 0;
  vi.spyOn(performance, "now").mockImplementation(() => (time += 5));
  expect(surface.library?.step(16)).toBe(true);
  expect(surface.library?.hovered).toBe(picture);
  vi.restoreAllMocks();
  rest(surface);
  expect(surface.library?.hovered).toBe(picture);
});
