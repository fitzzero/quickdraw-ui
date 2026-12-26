// Somebody else draws between the moment when my hand goes down and the moment when it lets go. What I do
// arrives all the same, and where I meant it: as if they had drawn before me.
import { expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { nameIn } from "#bones/address";
import { writeText } from "#bones/text";
import { type Box, entries } from "#bones/tree";
import { MEANS, widths } from "#board/fixture";
import type { Point } from "#board/rect";
import { Dice, tidyPage, treeOf } from "#board/robot";
import { Room } from "#board/room";
import type { Start, Stroke, Wire } from "#board/wire";
import type { Act } from "#web/board/act";
import { seenRect } from "#web/board/aim";
import { Carry } from "#web/board/carry";
import { writeIn } from "#web/board/changes";
import { DrawBox } from "#web/board/draw-box";
import { gripsFor } from "#web/board/grips";
import { PlacePage } from "#web/board/place";
import type { Sheet } from "#web/board/sheets";
import { Stretching } from "#web/board/stretch";
import { Surface } from "#web/board/surface";

vi.setConfig({ testTimeout: 60_000 });

const [ME, BEN] = ["me", "Ben"].map((name) => ({ id: name, name })) as [Who, Who];
type Who = Parameters<Room["take"]>[1];

/** My board, and somebody else at the same one. */
class Two {
  readonly said: string[] = [];
  readonly refused: string[] = [];
  readonly surface: Surface;
  private readonly room: Room;
  private heard: (item: Start | Stroke) => void = () => {};
  private count = 0;

  constructor(text: string) {
    this.room = new Room({ n: 0, text, beside: { places: { Page: [100, 50] } } });
    const wire: Wire = {
      page: "mine",
      follow: (heard) => {
        this.heard = heard;
        heard(this.room.start());
        return () => {};
      },
      send: (sent) => {
        const { stroke, wrong } = this.room.take(sent, ME);
        this.refused.push(...wrong);
        if (stroke) {
          this.heard(stroke);
        }
        return Promise.resolve({ ...(stroke && { n: stroke.n }), wrong });
      },
      hand: () => {},
      hands: () => () => {},
    };
    const nothing = (): void => {};
    this.surface = new Surface(
      wire,
      { ...MEANS, wideOf: widths },
      { wake: nothing, refresh: nothing, follow: nothing, say: (what) => this.said.push(what) },
    );
    this.surface.pane = { wide: 1400, high: 900, top: 46, bottom: 78, side: 24 };
    this.surface.strokes.open();
  }
  theirs(changes: readonly Change[]): void {
    this.count += 1;
    const sent = { id: `theirs:${this.count}`, page: "theirs", at: this.room.n, changes };
    const { stroke, wrong } = this.room.take(sent, BEN);
    expect(wrong).toEqual([]);
    if (stroke) {
      this.heard(stroke);
    }
  }
  get page(): Sheet {
    return this.surface.sheets.all[0] as Sheet;
  }
  get text(): string {
    expect(this.refused).toEqual([]);
    expect(writeText(this.surface.copy.shown)).toBe(writeText(this.room.tree));
    return writeText(this.room.tree);
  }
}
/** What somebody else does in the same moment: rename a page or a box, draw one, or take one somewhere else. */
function theirChange(page: Box, dice: Dice, but?: string): Change {
  const all = entries(treeOf(page)).filter(({ path }) => path !== but);
  const inside = all.filter(({ path }) => path.includes("."));
  const open = all.filter(({ box }) => box.inside);
  const any = dice.pick(inside).path;
  const what = dice.next();
  if (what < 0.25) {
    return { do: "rename", box: page.name, name: "Start" };
  }
  if (what < 0.5) {
    return { do: "rename", box: dice.pick(open).path, name: "Theirs" };
  }
  if (what < 0.75) {
    return {
      do: "add",
      into: dice.pick(open).path,
      box: { name: "Theirs", high: 60 },
      place: "first",
    };
  }
  return { do: "move", box: any, into: page.name, place: "last" };
}
/** The hand goes to this point of the page in a few steps, somebody else draws, and it lets go. */
function pull(act: Act, surface: Surface, way: readonly Point[], meanwhile: () => void): void {
  surface.act = act;
  way.forEach((at) => act.move(at));
  meanwhile();
  act.move(way.at(-1) as Point);
  surface.act = undefined;
  act.end();
}
const seeds = [1, 101, 201];

it.each(seeds)("draws a box where the hand meant it, as if they had drawn before: %i", (first) => {
  for (let seed = first; seed < first + 100; seed++) {
    const page = tidyPage(seed);
    const [now, before] = [new Dice(seed), new Dice(seed)].map((dice) => ({
      dice,
      two: new Two(writeText(treeOf(page))),
    }));
    const texts = [now, before].map((one) => {
      const { dice, two } = one as NonNullable<typeof now>;
      const change = theirChange(page, dice);
      if (one === before) {
        two.theirs([change]);
      }
      const { surface, page: sheet } = two;
      const [wide = 0, high = 0] = [page.wide, page.high];
      const [x, y] = [100 + dice.from(5, wide - 100), 50 + dice.from(5, high - 120)];
      const to: Point = [x + dice.from(40, 300), y + dice.from(24, 160)];
      const act = new DrawBox(surface, sheet, [x, y], 9);
      pull(act, surface, [[(x + to[0]) / 2, (y + to[1]) / 2], to], () => {
        if (one === now) {
          two.theirs([change]);
        }
      });
      expect(two.said, `seed ${seed}`).toEqual([]);
      return two.text;
    });
    expect(texts[0], `seed ${seed}`).toBe(texts[1]);
    expect(texts[0]).toContain("Box");
  }
});

it.each(seeds)(
  "carries a box and pulls its edge, whatever they do to those around it: %i",
  (first) => {
    for (let seed = first; seed < first + 100; seed++) {
      const dice = new Dice(seed);
      const page = tidyPage(seed);
      const two = new Two(writeText(treeOf(page)));
      const { surface } = two;
      const inside = entries(treeOf(page)).filter(({ path }) => path.includes("."));
      const { path, box } = dice.pick(inside);
      const rect = seenRect(surface, path);
      if (!rect) {
        continue;
      }
      surface.pick(path);
      const change = theirChange(page, dice, path);
      const from: Point = [rect.x + rect.wide / 2, rect.y + rect.high / 2];
      const by: Point = [dice.from(-150, 150), dice.from(-200, 200)];
      const isCarried = dice.next() < 0.5;
      const act = isCarried
        ? new Carry(surface, two.page, path, from, 9)
        : new Stretching(surface, two.page, gripsFor(surface).slice(0, 1), from);
      const to: Point = [from[0] + by[0], from[1] + by[1]];
      pull(act, surface, [to], () => two.theirs([change]));
      expect(two.said, `seed ${seed}`).toEqual([]);
      const all = entries(surface.copy.shown).filter((one) => one.box.name === box.name);
      expect(all.length, `seed ${seed}: ${two.text}`).toBe(1);
      // It's still the one that is selected.
      expect(nameIn(surface.picked ?? ""), `seed ${seed}`).toBe(box.name);
    }
  },
);

const PAGE = `Page: screen, 390 x 844
  Card: 200 high
    Photo: 80 x 80
`;
it("types into a box while they rename what is around it, and moves a page that has a new name", () => {
  const two = new Two(PAGE);
  const { surface } = two;
  surface.pick("Page.Card.Photo");
  two.theirs([
    { do: "rename", box: "Page", name: "Home" },
    { do: "rename", box: "Home.Card", name: "Plant" },
  ]);
  expect(surface.picked).toBe("Home.Plant.Photo");
  writeIn(surface, surface.picked ?? "", "Leaf");
  expect(two.text).toContain("    Leaf: 80 x 80");
  surface.view = { x: 700, y: 500, zoom: 0.5 };
  const act = new PlacePage(surface, two.page, [110, 45]);
  pull(act, surface, [[710, 245]], () =>
    two.theirs([{ do: "rename", box: "Home", name: "Start" }]),
  );
  expect(two.text).toContain("Start: screen");
  expect(surface.copy.places.get("Start")).toEqual([700, 250]);
});

it("says so when the box that a hand had to do with is gone", () => {
  const acts: Record<string, (surface: Surface, page: Sheet) => Act> = {
    Photo: (surface, page) => new Carry(surface, page, "Page.Card.Photo", [150, 100], 9),
    Page: (surface, page) => new DrawBox(surface, page, [120, 400], 9),
  };
  for (const [name, newAct] of Object.entries(acts)) {
    const two = new Two(PAGE);
    const { surface, page } = two;
    const act = newAct(surface, page);
    const gone = name === "Page" ? "Page" : "Page.Card.Photo";
    pull(act, surface, [[300, 600]], () => two.theirs([{ do: "remove", box: gone }]));
    expect(two.said).toEqual([`"${name}" was deleted by someone else.`]);
    expect(two.text).not.toContain(name);
  }
});
