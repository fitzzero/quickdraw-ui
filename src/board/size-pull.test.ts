// Whether a box that somebody pulls roughly gets exactly as large as something: as one beside it, as all of its room, half of
// that or a third, or as a finger needs it. And whether what one reads beside it is true.
import { describe, expect, it, vi } from "vitest";
import { changesFor } from "#board/adjust";
import { guidesBeside, isAsLarge, type Sized } from "#board/as-large";
import { layFirst, pageOf } from "#board/fixture";
import { homeAt } from "#board/home";
import { cellAt, type Laid, numberOf, pathOf, rectOf } from "#board/lay";
import { size, start, stretch, type Way } from "#board/rect";
import { gripsOf } from "#board/resize";
import { Dice, tidyPage, treeOf } from "#board/robot";
import { SizePull } from "#board/size-pull";
import { offBy } from "#board/snap";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import type { Box } from "#bones/tree";

vi.setConfig({ testTimeout: 60_000 });

const OFF = offBy(8, 1);
const LAID = pageOf(`Page: screen, 390 x 844
  Head: 60 high
  Row: row, 80 high
    Save: button "Save now", 120 wide
    Cancel: button "No", 88 wide
  Photo: picture, 200 high
  List: rest
`);
interface Pulled {
  readonly by?: SizePull;
  /** Somebody holds the key that lets go of everything. */
  readonly isLoose?: boolean;
}
/** Pulls the right or the lower edge of a box so far that it would be this large. */
function pull(
  laid: Laid,
  box: string,
  way: Way,
  long: number,
  { by = new SizePull(), isLoose = false }: Pulled = {},
): Sized | undefined {
  const rect = rectOf(laid.part, numberOf(laid.page, box));
  const first = start(rect, way);
  const pulled = { rect: stretch(rect, way, first, first + long), ways: [way] };
  return by.pull(laid, box, { ...pulled, off: isLoose ? undefined : [OFF, OFF] });
}
const says = (sized: Sized | undefined, way: Way): string | undefined =>
  sized && guidesBeside(sized, [way], 9)[0]?.says;
/** What the drawing says about its size. */
function drawnOf(sized: Sized | undefined, way: Way): number | "rest" | undefined {
  const { after, box = "" } = sized?.reading ?? {};
  const facts: Partial<Box> = (after && entryAt(after.tree, box)?.box) ?? {};
  return facts.rest ? "rest" : facts[way === 0 ? "wide" : "high"];
}

describe("a box that somebody pulls", () => {
  it.each([
    ["as wide as the one beside it", "Row.Save", 0, 92, "88 as No", 88],
    ["half as wide as its room", "Row.Save", 0, 181, "178 · half", 178],
    ["a third as wide", "Row.Cancel", 0, 111, "115 · a third", 115],
    ["as wide as a finger needs it", "Row.Cancel", 0, 47, "44", 44],
    ["as high as one below it", "Head", 1, 195, "200 as Photo", 200],
    ["as wide as all of its room", "Head", 0, 360, "fills", undefined],
    ["as wide as whatever the others leave", "Row.Cancel", 0, 231, "rest", "rest"],
    ["as large as the hand has it, in small steps", "Head", 1, 131, "132", 132],
  ] as const)("gets %s", (_, box, way, long, said, drawn) => {
    const sized = pull(LAID, `Page.${box}`, way, long);
    expect([says(sized, way), drawnOf(sized, way)]).toEqual([said, drawn]);
  });
  it("has a line below it, and there is one below the box that it's as large as", () => {
    const sized = pull(LAID, "Page.Row.Save", 0, 90);
    const [own, theirs] = sized ? guidesBeside(sized, [0], 9) : [];
    const long = [own, theirs].map((one) => one && one.to[0] - one.from[0]);
    expect([long, theirs?.says]).toEqual([[88, 88], ""]);
  });
  it("gets as large as one that stands in a row or a column that nobody drew", () => {
    const laid = pageOf(`Page: screen, 390 x 844
  Row: row
    "One": 100 high
    Column: 200 wide
      "Two": 60 high
      "Three": 80 high
`);
    expect(says(pull(laid, "Page.Row.One", 1, 82), 1)).toBe("80 as Three");
    // A finger needs less than both of them.
    expect(says(pull(laid, "Page.Row.One", 1, 39), 1)).toBe("44");
  });
  it("isn't as large as one that only takes the rest beside it", () => {
    const laid = pageOf(`Page: screen, 390 x 844
  Row: row
    "One": 100 x 60
    "Two": rest, 60 high
`);
    // Both would be equally wide then, but one says why by the room and not by the other one.
    expect(says(pull(laid, "Page.Row.One", 0, 180), 0)).toBe("178 · half");
    // And before that, nothing else is as wide as the other one was.
    expect(says(pull(laid, "Page.Row.One", 0, 253), 0)).toBe("252");
  });
  it("gets as large as the hand has it while somebody holds the key for that", () => {
    const sized = pull(LAID, "Page.Row.Save", 0, 91, { isLoose: true });
    expect([says(sized, 0), sized?.as]).toEqual(["91", [undefined, undefined]]);
  });
});

it("stays as large while the hand trembles, and gets away when the hand goes on", () => {
  const by = new SizePull();
  const at = (long: number): string | undefined =>
    says(pull(LAID, "Page.Row.Save", 0, long, { by }), 0);
  const as = "88 as No";
  expect([70, 79, 81, 79, 77, 95, 99, 101, 97, 95].map(at)).toEqual([
    ...["72", "80", as, as, as, as, as, "100", "100", as],
  ]);
});

const [PULLS, PAGES] = [2000, 100];
/** Pages as people make them, and what somebody can pull there. */
const pages = Array.from({ length: PAGES }, (_, seed) => {
  const laid = layFirst(treeOf(tidyPage(seed)));
  return { laid, inside: laid.page.cells.filter(({ up, isBare }) => up >= 0 && !isBare) };
});
it(`is exactly as large as what one reads beside it, ${PULLS} times`, () => {
  const dice = new Dice(12);
  const seen = { as: 0, part: 0, all: 0, finger: 0, step: 0 };
  for (let turn = 0; turn < PULLS; turn++) {
    const { laid, inside } = dice.pick(pages);
    const box = pathOf(laid.page, dice.pick(inside).at);
    const [{ way }, goal] = [dice.pick(gripsOf(laid, box)), dice.pick(inside)];
    // Mostly about as large as something else, and otherwise anything.
    const long = dice.next() < 0.6 ? size(rectOf(laid.part, goal.at), way) : dice.from(10, 700);
    const sized = pull(laid, box, way, Math.max(8, long + dice.from(-7, 7)));
    if (sized) {
      const text = `turn ${turn}: ${box} ${writeText(sized.reading.after.tree)}`;
      const kind = kindOf(sized, way);
      expect(wrongWith(sized, way, kind), text).toBe("");
      seen[kind]++;
    }
  }
  expect(Math.min(...Object.values(seen)), JSON.stringify(seen)).toBeGreaterThan(20);
});
it("says the same as the editor when a box gets as wide as its room", () => {
  let count = 0;
  for (const { laid, inside } of pages.slice(0, 40)) {
    for (const { at, up } of inside) {
      const box = pathOf(laid.page, at);
      const sized = pull(laid, box, 0, 3000);
      if (sized?.as[0]?.key === "all") {
        const to = homeAt(laid, up).along === 0 ? "rest" : "fill";
        const { tree } = change(laid.tree, changesFor(laid, box, { do: "size", way: 0, to }));
        expect(writeText(sized.reading.after.tree), box).toBe(writeText(tree));
        count++;
      }
    }
  }
  expect(count).toBeGreaterThan(200);
});
it("never goes back and forth on any page while the hand trembles by two pixels", () => {
  const dice = new Dice(21);
  for (let turn = 0; turn < 200; turn++) {
    const { laid, inside } = dice.pick(pages);
    const box = pathOf(laid.page, dice.pick(inside).at);
    const [{ way }, goal, by] = [dice.pick(gripsOf(laid, box)), dice.pick(inside), new SizePull()];
    const long = Math.max(20, size(rectOf(laid.part, goal.at), way) + dice.from(-12, 12));
    const said = Array.from(
      { length: 12 },
      () => says(pull(laid, box, way, long + dice.from(-2, 2), { by }), way) ?? "",
    );
    const changes = said.filter((one, k) => k > 0 && one !== said[k - 1]);
    expect(new Set(said).size, `turn ${turn}: ${said.join(", ")}`).toBe(changes.length + 1);
  }
});
type Kind = "as" | "part" | "all" | "finger" | "step";
function kindOf({ as }: Sized, way: Way): Kind {
  const { key, of, says: part } = as[way] ?? {};
  return key === undefined ? "step" : of ? "as" : part ? "part" : key === "all" ? "all" : "finger";
}
/** What isn't true about it, by how large it has really become on the page. */
function wrongWith(sized: Sized, way: Way, kind: Kind): string {
  const [is, drawn] = [size(sized.reading.rect, way), drawnOf(sized, way)];
  const said = says(sized, way) ?? "";
  // Some say it with a word, and others need their number for that.
  const word = typeof drawn === "number" ? String(Math.round(is)) : (drawn ?? "fills");
  const isRight = {
    as: () => isAsOther(sized, way) && said.startsWith(`${word} as `),
    part: () => isPart(sized, way) && said.startsWith(`${word} · `),
    all: () => said === word,
    finger: () => drawn === 44 && said === "44",
    step: () => said === word && (typeof drawn !== "number" || drawn % 4 === 0),
  }[kind]();
  return isRight ? "" : `${kind}: ${said}, but ${drawn} in the drawing and ${is} on the page`;
}
function isAsOther({ reading, as }: Sized, way: Way): boolean {
  const { after, rect } = reading;
  const like = rectOf(after.part, numberOf(after.page, as[way]?.of ?? ""));
  return Math.abs(size(like, way) - size(rect, way)) <= 0.5 && isAsLarge(reading, as[way], way);
}
/** Two halves have room beside each other, and so do three thirds. Larger ones wouldn't. */
function isPart({ reading, as }: Sized, way: Way): boolean {
  const { after, rect, box } = reading;
  const { inner, gap } = homeAt(after, cellAt(after.page, numberOf(after.page, box)).up, way);
  const count = as[way]?.key === "half" ? 2 : 3;
  const free = size(inner, way) - gap * (count - 1) - size(rect, way) * count;
  return free >= 0 && free < count;
}
