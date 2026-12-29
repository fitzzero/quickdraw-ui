// Several at once on a board as somebody has it open: what is selected, what a frame takes, and what becomes of all that when
// somebody else draws in the same moment.
import { describe, expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";
import { numberOf } from "#board/lay";
import type { Point, Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import { goneAll } from "#board/several";
import { TURNS } from "#board/turn";
import { onPane } from "#board/view";
import type { Beside, Start, Stroke, Who } from "#board/wire";
import type { Act, Over } from "#web/board/act";
import { FINGER, MOUSE } from "#web/board/aim";
import { faceOf } from "#web/board/aim-aside";
import { CarrySeveral } from "#web/board/carry-several";
import { duplicate, lineUp, remove } from "#web/board/changes";
import { hoveredBy } from "#web/board/does";
import { find } from "#web/board/find";
import { surfaceOn, surfaceWith } from "#web/board/fixture";
import { Frame } from "#web/board/frame";
import { look, set } from "#web/board/layer-asks";
import { measureOf } from "#web/board/paint";
import { PlacePage } from "#web/board/place";
import type { Desk, Press } from "#web/board/press";
import { changed } from "#web/board/preview";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { nameAt, takeSeveral } from "#web/board/take-several";
import { whereSeen } from "#web/board/where-seen";

vi.setConfig({ testTimeout: 60_000 });

const TEXT = `Home: screen, 390 x 844
  Head: 60 high
  List
    First: 40 high
    Second: 40 high
  Foot: 80 high

Shop: screen, 390 x 844
  Pay: 100 high

Cart: screen, 390 x 844
  Same: same as Shop.Pay

Me: screen, 390 x 844
`;
const PLACES = { Home: [0, 0], Shop: [600, 0], Cart: [1200, 0], Me: [0, 1200] } as const;
const NOTES = [
  { id: "a", says: "1 Buy", at: [600, -200] },
  { id: "b", says: "Later", at: [2000, 2000] },
] as const;
const [ME, BEN] = ["me", "Ben"].map((name) => ({ id: name, name })) as [Who, Who];

/** My board, and somebody else at the same one. */
class Two {
  readonly surface: Surface;
  readonly room = new Room({ n: 0, text: TEXT, beside: { places: PLACES, notes: NOTES } }, () => 0);
  readonly said: string[] = [];
  private heard: (item: Start | Stroke) => void = () => {};
  private count = 0;

  constructor() {
    this.surface = surfaceOn({
      page: "mine",
      follow: (heard) => {
        this.heard = heard;
        heard(this.room.start());
        return () => {};
      },
      send: (sent) => {
        const { stroke, wrong } = this.room.take(sent, ME);
        if (stroke) {
          this.heard(stroke);
        }
        return Promise.resolve({ ...(stroke && { n: stroke.n }), wrong });
      },
      hand: () => {},
      hands: () => () => {},
    });
    Object.assign(this.surface.ears, { say: (what: string) => this.said.push(what) });
  }
  theirs(changes: readonly Change[], beside?: Beside): void {
    this.count += 1;
    const sent = { id: `theirs:${this.count}`, page: "theirs", at: this.room.n, changes };
    const { stroke, wrong } = this.room.take({ ...sent, ...(beside && { beside }) }, BEN);
    expect(wrong).toEqual([]);
    if (stroke) {
      this.heard(stroke);
    }
  }
  /** Deletes it as a hand does, whatever others need of it. */
  theyDelete(name: string): void {
    const { tree, notes } = this.room;
    const { changes, beside } = goneAll({ shown: tree, notes }, [name]);
    this.theirs(changes, beside);
  }
  /** Where all of it is for everybody, once each stroke has arrived. */
  async places(): Promise<Readonly<Record<string, readonly number[]>>> {
    while (this.surface.copy.mine.length > 0) {
      await Promise.resolve();
    }
    expect(writeText(this.surface.copy.shown)).toBe(writeText(this.room.tree));
    expect(new Map(this.surface.copy.places)).toEqual(new Map(this.room.places));
    return Object.fromEntries(this.room.places);
  }
}

describe("what is selected", () => {
  it("is one box, one sentence, or several that go together", () => {
    const { surface } = new Two();
    surface.pick("Home");
    surface.toggle("Shop");
    expect([surface.picked, surface.several]).toEqual([undefined, ["Home", "Shop"]]);
    surface.toggle('"a');
    expect(surface.several).toEqual(["Home", "Shop", '"a']);
    surface.toggle("Shop");
    surface.toggle("Home");
    // With only one left, it's selected as if there had never been others.
    expect([surface.noted, surface.several]).toEqual(["a", []]);
    surface.toggle('"a');
    expect(surface.selected).toBeUndefined();
  });

  it("begins anew with a box when there were pages, and with a box of another page", () => {
    const { surface } = new Two();
    surface.take(["Home", "Shop"]);
    surface.toggle("Home.Head");
    expect(surface.picked).toBe("Home.Head");
    surface.toggle("Home.Foot");
    expect(surface.several).toEqual(["Home.Head", "Home.Foot"]);
    surface.toggle("Shop.Pay");
    expect([surface.picked, surface.several]).toEqual(["Shop.Pay", []]);
    // A box that lies in another one of them doesn't count twice, whichever comes first.
    surface.pick("Home.List.First");
    surface.toggle("Home.List");
    expect(surface.picked).toBe("Home.List");
    surface.toggle("Home.List.First");
    expect(surface.picked).toBe("Home.List.First");
  });

  it("stays that when somebody else renames, moves or deletes one of them", () => {
    const two = new Two();
    const { surface } = two;
    surface.take(["Home", "Shop", "Cart", '"a']);
    two.theirs([{ do: "rename", box: "Shop", name: "Store" }]);
    expect(surface.several).toEqual(["Home", "Store", "Cart", '"a']);
    two.theirs([{ do: "remove", box: "Home" }]);
    two.theirs([], { notes: [{ id: "a", says: null }] });
    expect(surface.several).toEqual(["Store", "Cart"]);
    two.theirs([{ do: "remove", box: "Cart" }]);
    expect([surface.picked, surface.several]).toEqual(["Store", []]);
    two.theirs([{ do: "remove", box: "Store" }]);
    expect(surface.names).toEqual([]);
  });

  it("doesn't go into another page along with a box that somebody else takes there", () => {
    const two = new Two();
    const { surface } = two;
    surface.take(["Home.Head", "Home.List.First", "Home.Foot"]);
    two.theirs([{ do: "move", box: "Home.Head", into: "Me" }]);
    expect(surface.several).toEqual(["Home.List.First", "Home.Foot"]);
    two.theirs([{ do: "move", box: "Home.List.First", into: "Home" }]);
    expect(surface.several).toEqual(["Home.First", "Home.Foot"]);
  });

  it("never has two that one can't see at once", () => {
    const two = new Two();
    const { surface } = two;
    two.theirs([
      ...["one", "two"].map((onlyIn) => {
        return { do: "add", into: "Me", box: { name: onlyIn, high: 40, onlyIn } } as const;
      }),
      { do: "add", into: "Me", box: { name: "Both", high: 40 } },
    ]);
    surface.pick("Me.one");
    surface.toggle("Me.Both");
    expect(surface.several).toEqual(["Me.one", "Me.Both"]);
    // Whoever presses that one has seen it a moment ago. So it's about that.
    surface.toggle("Me.two");
    expect(surface.names).toEqual(["Me.two"]);
    expect(surface.sheetNamed("Me")?.laid.means.states?.get("Me")?.is).toBe("two");
  });
});

/** A press on this name or box, or on free ground at a point of the board. */
function pressAt(surface: Surface, on: string | undefined, more: Partial<Press> = {}): Press {
  const sheet = surface.sheetNamed(on?.split(".")[0]);
  const path = on ?? "";
  return {
    ...{ at: [0, 0], reach: MOUSE, tool: surface.tools.now, edges: [] },
    target: sheet && { sheet, path, isThing: true, isName: !path.includes(".") },
    ...more,
  };
}
const said: string[] = [];
const desk = { sayOnce: (what: string) => said.push(what) } as unknown as Desk;

describe("a pull", () => {
  it("draws a frame on free ground with a mouse, and pushes the board with a finger", () => {
    const { surface } = new Two();
    const free = pressAt(surface, undefined);
    expect(takeSeveral(free, surface, desk)).toBeInstanceOf(Frame);
    expect(takeSeveral({ ...free, reach: FINGER }, surface, desk)).toBeUndefined();
    expect(takeSeveral({ ...free, reach: FINGER, isAdding: true }, surface, desk)).toBeInstanceOf(
      Frame,
    );
    // Whoever may only look pushes the board.
    surface.let(false);
    expect(takeSeveral(free, surface, desk)).toBeUndefined();
    expect(takeSeveral({ ...free, isAdding: true }, surface, desk)).toBeUndefined();
  });

  it("is about all of them on one of several, and about one everywhere else", () => {
    const { surface } = new Two();
    surface.take(["Home", "Shop", '"a']);
    const on = (path: string | undefined, more: Partial<Press> = {}): unknown =>
      takeSeveral(pressAt(surface, path, more), surface, desk);
    expect(on("Home")).toBeInstanceOf(CarrySeveral);
    // Anywhere on one of them, also on a box in it.
    expect(on("Home.List.First")).toBeInstanceOf(CarrySeveral);
    expect(on(undefined, { noted: "a" })).toBeInstanceOf(CarrySeveral);
    expect(on("Me")).toBeUndefined();
    expect(on(undefined, { noted: "b" })).toBeUndefined();
    // With Shift, one more comes along.
    expect(on("Me", { isAdding: true })).toBeInstanceOf(CarrySeveral);
    expect(surface.several).toEqual(["Home", "Shop", '"a', "Me"]);
    // And in a page, it draws a frame.
    expect(on("Home.List.First", { isAdding: true })).toBeInstanceOf(Frame);
    surface.take(["Home.Head", "Home.Foot"]);
    expect(on("Home.Head")).toBeUndefined();
  });
});

it("takes a page wherever somebody presses on it with Shift, once one or a sentence is selected", () => {
  for (const turn of TURNS) {
    const { surface } = new Two();
    surface.turnTo(turn, true);
    surface.view = { x: 600, y: 422, zoom: 0.5 };
    const press = (path: string, isShift = true): Press => {
      const { x, y, wide, high } = whereSeen(surface, path) as Rect;
      const near = { measure: () => measureOf(surface.looks, surface.view.zoom) } as Desk;
      return find([x + wide / 2, y + high / 2], MOUSE, surface, near, isShift);
    };
    /** What one more would be there. One sees that before pressing. */
    const more = (path: string): string | undefined => {
      const at = press(path);
      expect(hoveredBy(at, surface)).toBe(nameAt(at));
      return nameAt(at);
    };
    // With nothing yet, and with boxes, it's the box.
    expect(more("Shop.Pay"), turn.join()).toBe("Shop.Pay");
    surface.pick("Home.Head");
    expect(more("Shop.Pay")).toBe("Shop.Pay");
    for (const names of [["Home"], ['"a'], ["Home", "Me", '"a']]) {
      surface.take(names);
      expect(more("Shop.Pay")).toBe("Shop");
      expect(more("Home.List.First")).toBe("Home");
      // Without Shift, a press is about the box, as always.
      expect(nameAt(press("Shop.Pay", false))).toBe("Shop.Pay");
    }
  }
});

/** Pulls a frame from one point of the board to another one. */
function frame(
  surface: Surface,
  from: readonly [number, number],
  to: readonly [number, number],
  { isMore = false, page }: { isMore?: boolean; page?: string } = {},
): readonly string[] {
  const act = new Frame(surface, from, { page, isMore, onNothing: () => said.push("nothing") });
  surface.act = act;
  act.move(to);
  const { marked } = surface;
  surface.act = undefined;
  act.end();
  // One sees before what comes of it.
  expect(surface.names).toEqual(marked);
  return surface.names;
}

describe("a frame", () => {
  it("takes every page and sentence that it touches", () => {
    const { surface } = new Two();
    surface.pick("Me");
    expect(frame(surface, [-100, 100], [700, 200])).toEqual(["Home", "Shop"]);
    // From any corner to any other one. An edge is enough.
    expect(frame(surface, [1300, 900], [990, -300])).toEqual(["Shop", "Cart"]);
    expect(frame(surface, [500, -300], [1100, -150])).toEqual(['"a']);
    expect(frame(surface, [500, -300], [1100, 10])).toEqual(["Shop", '"a']);
    expect(frame(surface, [450, 100], [550, 1500], { isMore: true })).toEqual(["Shop", '"a']);
    expect(frame(surface, [100, 1100], [120, 1300], { isMore: true })).toEqual([
      "Shop",
      '"a',
      "Me",
    ]);
  });

  it("lets go of everything when it takes nothing, and says so", () => {
    const { surface } = new Two();
    surface.take(["Home", "Shop"]);
    said.length = 0;
    expect(frame(surface, [3000, 3000], [3100, 3100])).toEqual([]);
    expect(said).toEqual(["nothing"]);
  });

  it("takes every box of a page that lies wholly in it, and only the outer ones", () => {
    const { surface } = new Two();
    const page = "Home";
    const all = frame(surface, [-10, -10], [400, 850], { page });
    expect(all).toEqual(["Home.Head", "Home.List", "Home.Foot"]);
    const { y = 0, high = 0 } = surface.sheetNamed("Home") ? rectOf(surface, "Home.List") : {};
    // Around the first box in the list, but not around all of the list.
    expect(frame(surface, [5, y - 2], [385, y + 60], { page })).toEqual(["Home.List.First"]);
    expect(frame(surface, [5, y + high + 1], [385, 840], { page, isMore: true })).toEqual([
      ...["Home.List.First", "Home.Foot"],
    ]);
    // A box that this page only shows of another one belongs to that.
    expect(frame(surface, [1190, -10], [1600, 850], { page: "Cart" })).toEqual(["Cart.Same"]);
  });
});
const rectOf = (surface: Surface, path: string): { y: number; high: number } => {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const at = sheet?.laid.page.cells.findIndex(({ box }) => path.endsWith(`.${box.name}`)) ?? -1;
  return { y: sheet?.laid.part.y[at] ?? 0, high: sheet?.laid.part.h[at] ?? 0 };
};

/** All that is selected goes so far with the hand, and somebody else does something on the way. */
function carry(
  two: Two,
  by: readonly [number, number],
  meanwhile: () => void = () => {},
): CarrySeveral {
  const { surface } = two;
  const act = new CarrySeveral(surface, [10, 10], MOUSE);
  surface.act = act;
  act.move([10 + by[0] / 2, 10 + by[1] / 2]);
  meanwhile();
  act.move([10 + by[0], 10 + by[1]]);
  surface.act = undefined;
  act.end();
  return act;
}

describe("whoever carries one of several", () => {
  it("carries all of them, in one step", async () => {
    const two = new Two();
    two.surface.take(["Shop", "Cart", '"a']);
    carry(two, [3000, 40]);
    const { Shop: [x = 0, y = 0] = [], Cart, Home, Me } = await two.places();
    expect(Math.abs(x - 3600)).toBeLessThan(40);
    expect(Cart).toEqual([x + 600, y]);
    expect(two.room.notes.get("a")?.at).toEqual([x, y - 200]);
    expect([Home, Me]).toEqual([PLACES.Home, PLACES.Me]);
    two.surface.undo();
    expect(await two.places()).toEqual(PLACES);
    expect(two.room.notes.get("a")?.at).toEqual([600, -200]);
    expect(two.surface.several).toEqual(["Shop", "Cart", '"a']);
  });

  it("puts them on nothing, and leaves how they lie to each other", async () => {
    const two = new Two();
    two.surface.take(["Home", "Me"]);
    // Right onto the other two.
    carry(two, [800, 300]);
    const { Home: [x = 0, y = 0] = [], Me } = await two.places();
    expect(Me).toEqual([x, y + 1200]);
    for (const [left] of [PLACES.Shop, PLACES.Cart]) {
      expect(x + 390 <= left || x >= left + 390 || y >= 844 || y + 844 <= 0).toBe(true);
    }
  });

  it("still carries the others when somebody else deletes one on the way", async () => {
    const two = new Two();
    two.surface.take(["Shop", "Cart", "Me"]);
    carry(two, [3000, 0], () => two.theyDelete("Cart"));
    const { Shop: [x = 0, y = 0] = [], Me, ...others } = await two.places();
    expect(Me).toEqual([x - 600, y + 1200]);
    expect(Object.keys(others)).toEqual(["Home"]);
    expect(two.said).toEqual(['"Cart" was deleted by someone else.']);
    expect(two.surface.several).toEqual(["Shop", "Me"]);
  });

  it("carries the right ones when somebody else renames or carries one on the way", async () => {
    const two = new Two();
    two.surface.take(["Shop", "Cart"]);
    carry(two, [3000, 0], () => {
      // The page that has this name now is another one.
      two.theirs([
        { do: "rename", box: "Shop", name: "Store" },
        { do: "rename", box: "Me", name: "Shop" },
      ]);
      two.theirs([], { places: { Cart: [0, 5000] } });
    });
    const { Store: [x = 0, y = 0] = [], Cart, Shop } = await two.places();
    expect(x).toBeGreaterThan(3000);
    // Whoever lets go last has put it somewhere.
    expect(Cart).toEqual([x + 600, y]);
    expect(Shop).toEqual(PLACES.Me);
  });

  it("leaves nothing behind when all of them are gone, or when it never got anywhere", async () => {
    const two = new Two();
    two.surface.take(["Shop", "Cart"]);
    carry(two, [500, 0], () => {
      two.theyDelete("Shop");
      two.theyDelete("Cart");
    });
    expect(Object.keys(await two.places()).sort()).toEqual(["Home", "Me"]);
    two.surface.take(["Home", "Me"]);
    const { n } = two.room;
    carry(two, [0, 0]);
    expect(two.room.n).toBe(n);
  });
});

/** Where a hand shows that its pages go, as they lie on the board. */
function goals(act: Act, { view }: Surface): readonly Rect[] {
  const all: Rect[] = [];
  const over = { view, tint: { hand: 0 }, box: (rect: Rect) => all.push(rect), spans: () => {} };
  act.show(over as unknown as Over);
  return all;
}
it("notices what somebody else does while a hand with pages rests, and never carries another one", async () => {
  const hands = {
    "one page": (surface: Surface): Act => {
      return new PlacePage(surface, surface.sheetNamed("Shop") as Sheet, [610, 10]);
    },
    "two pages": (surface: Surface): Act => {
      surface.take(["Shop", "Cart"]);
      return new CarrySeveral(surface, [610, 10]);
    },
  };
  for (const [what, take] of Object.entries(hands)) {
    const two = new Two();
    const { surface } = two;
    const act = take(surface);
    surface.act = act;
    act.move([3610, 10]);
    const before = goals(act, surface);
    expect([act.isBusy, before[0]?.x], what).toEqual([false, 3600]);
    /** The hand is still there. But the board asks it once more, because somebody has drawn. */
    const rest = (): readonly Rect[] => {
      expect(act.isBusy, what).toBe(true);
      act.move([3610, 10]);
      expect(act.isBusy, what).toBe(false);
      return goals(act, surface);
    };
    // Right where the first one goes.
    two.theirs([], { places: { Me: [3700, 0] } });
    const after = rest();
    expect(after).toHaveLength(before.length);
    for (const { x, y } of after) {
      expect(x + 390 <= 3700 || x >= 4090 || y + 844 <= 0 || y >= 844, what).toBe(true);
    }
    two.theyDelete("Shop");
    expect(rest(), what).toHaveLength(before.length - 1);
    // That one is called the same, and nobody has taken it.
    const box = { name: "Shop", kind: "screen", wide: 390, high: 844 } as const;
    two.theirs([{ do: "add", box }], { places: { Shop: [0, 3000] } });
    expect(rest(), what).toHaveLength(before.length - 1);
    surface.act = undefined;
    act.end();
    expect((await two.places()).Shop, what).toEqual([0, 3000]);
    expect(two.said, what).toEqual(['"Shop" was deleted by someone else.']);
  }
});

it("copies, lines up and deletes all that is selected, each in one step", async () => {
  const two = new Two();
  const { surface } = two;
  surface.take(["Shop", "Me", '"a']);
  duplicate(surface);
  expect(surface.several.slice(0, 2)).toEqual(["Shop 2", "Me 2"]);
  const { "Shop 2": [x = 0, y = 0] = [], "Me 2": me } = await two.places();
  expect(me).toEqual([x - 600, y + 1200]);
  lineUp(surface);
  const { "Shop 2": shop = [], "Me 2": [left = 0, top] = [] } = await two.places();
  expect([shop[1], left + 390 <= (shop[0] ?? 0)]).toEqual([top, true]);
  remove(surface);
  expect(surface.names).toEqual([]);
  expect(Object.keys(await two.places())).toEqual(Object.keys(PLACES));
  surface.undo();
  surface.undo();
  surface.undo();
  expect(await two.places()).toEqual(PLACES);
  expect(two.room.notes.size).toBe(2);
});

it("comes near to one new page, and keeps the overview with several", () => {
  const zoomAfter = (...names: readonly string[]): number => {
    const { surface } = new Two();
    surface.view = { x: 700, y: 900, zoom: 0.2 };
    surface.take(names);
    duplicate(surface);
    return (surface.goal ?? surface.view).zoom;
  };
  // Somebody wants to draw in that one next.
  expect(zoomAfter("Shop")).toBeGreaterThan(0.5);
  expect(zoomAfter("Shop", "Cart")).toBe(0.2);
});

it("shows a change on every page that one sees, from wherever one looks", () => {
  const names = Array.from({ length: 42 }, (_, k) => `Page ${k}`);
  const text = names.map((name) => `${name}: screen, 390 x 844\n`).join("\n");
  const places = names.map((name, k) => [name, [(k % 7) * 450, Math.floor(k / 7) * 900]] as const);
  let missed = 0;
  for (const turn of TURNS) {
    const surface = surfaceWith(text, Object.fromEntries(places));
    surface.turnTo(turn, true);
    const { pane } = surface;
    surface.view = { x: 1600, y: 2700, zoom: 0.8 };
    surface.take(names);
    look(surface, { do: "size", way: 1, to: 700 });
    const shown = surface.plan?.ghosts.map(({ page }) => page) ?? [];
    const isIn = (name: string, seen: (at: Point) => Point): boolean => {
      const { x, y, wide, high } = rectOn(surface.sheetNamed(name) as Sheet);
      const parts = [0, 0.25, 0.5, 0.75, 1];
      return parts.some((across) =>
        parts.some((down) => {
          const [left, top] = seen([x + wide * across, y + high * down]);
          return left > 0 && left < pane.wide && top > 0 && top < pane.high;
        }),
      );
    };
    const inSight = names.filter((name) => {
      return isIn(name, (at) => surface.seen(at, faceOf(surface, name)));
    });
    expect(shown, turn.join()).toEqual(expect.arrayContaining(inSight));
    // Those that nobody sees cost nothing.
    expect(shown.length).toBeLessThan(names.length / 2);
    const flat = names.filter((name) => isIn(name, (at) => onPane(surface.view, pane, at)));
    missed += inSight.filter((name) => !flat.includes(name)).length;
  }
  expect(missed).toBeGreaterThan(0);
});

it("still shows what lies on top of a page that gets another name", () => {
  const surface = surfaceWith(`Home: screen, 390 x 844
  Sure: 300 x 200, over Home, middle
    Yes: button
`);
  surface.pick("Home.Sure.Yes");
  const sheet = surface.sheetNamed("Home") as Sheet;
  const [ghost] = changed([sheet], [{ do: "rename", box: "Home", name: "Start" }]);
  const { page, part } = ghost?.laid ?? sheet.laid;
  expect(part.isThere[numberOf(page, "Start.Sure.Yes")]).toBe(true);
});

it("changes all of them in one step, and they stay selected also under another name", () => {
  const { surface } = new Two();
  surface.make([
    { do: "add", into: "Me", box: { name: "Ada", kind: "text", words: "Ada" } },
    { do: "add", into: "Me", box: { name: "Ben", kind: "text", words: "Ben" } },
    { do: "add", into: "Me", box: { name: "Text", kind: "text", words: "Warden" } },
  ]);
  const before = writeText(surface.copy.shown);
  surface.take(["Me.Ada", "Me.Ben", "Me.Text"]);
  set(surface, { do: "flag", flag: "example" });
  const after = writeText(surface.copy.shown);
  expect(after.match(/Text.*example/g)).toEqual([
    'Text 2: text "Ada", example',
    'Text 3: text "Ben", example',
    'Text: text "Warden", example',
  ]);
  expect(surface.several).toEqual(["Me.Text 2", "Me.Text 3", "Me.Text"]);
  surface.undo();
  expect(writeText(surface.copy.shown)).toBe(before);
  expect(surface.several).toEqual(["Me.Ada", "Me.Ben", "Me.Text"]);
});

it("keeps to all of that with random hands, while somebody else draws", async () => {
  for (let seed = 1; seed <= 200; seed++) {
    const [two, dice] = [new Two(), new Dice(seed)];
    const { surface } = two;
    const all = ["Home", "Shop", "Cart", "Me", '"a', '"b'];
    surface.take(dice.shuffle(all).slice(0, 2 + dice.below(4)));
    const by = [Math.round(dice.from(-2500, 2500)), Math.round(dice.from(-2500, 2500))] as const;
    const their = dice.pick([
      () => two.theyDelete(dice.pick(["Home", "Me", "Cart", "Shop"])),
      () => two.theirs([{ do: "rename", box: "Home", name: "Start" }]),
      () => two.theirs([{ do: "set", box: "Me", facts: { wide: 1280, high: 800 } }]),
      () => two.theirs([], { notes: [{ id: "a", says: null }] }),
      () => two.theirs([], { places: { Shop: [600, 3000] } }),
    ]);
    carry(two, by, their);
    const sheets = surface.sheets.all.map((sheet) => ({ name: sheet.name, ...rectOn(sheet) }));
    for (const [k, one] of sheets.entries()) {
      for (const other of sheets.slice(k + 1)) {
        const isApart =
          one.x + one.wide <= other.x ||
          other.x + other.wide <= one.x ||
          one.y + one.high <= other.y ||
          other.y + other.high <= one.y;
        expect(isApart, `${seed}: ${one.name} and ${other.name}`).toBe(true);
      }
    }
    // It lies there for everybody.
    expect(Object.keys(await two.places()).sort()).toEqual(sheets.map(({ name }) => name).sort());
  }
});
