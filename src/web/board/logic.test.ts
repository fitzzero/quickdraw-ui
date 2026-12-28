// What one reads beside a row or a column on the board, and what a press there does.
import { expect, it } from "vitest";
import { widths } from "#board/fixture";
import { layPage } from "#board/lay";
import type { Point } from "#board/rect";
import { bones } from "#skin/bones";
import type { Act } from "#web/board/act";
import { FINGER, MOUSE } from "#web/board/aim";
import { surfaceWith } from "#web/board/fixture";
import { find } from "#web/board/find";
import { edgeOf, logicIn } from "#web/board/logic";
import { markLogic } from "#web/board/mark-logic";
import { Offer } from "#web/board/offer";
import type { Over } from "#web/board/over";
import { measureOf } from "#web/board/paint";
import type { Desk } from "#web/board/press";
import { type Rule, ruleAt } from "#web/board/rules";
import type { Surface } from "#web/board/surface";

const SHOP = `Shop: screen, 390 x 844
  Bar: row, 80 high
    Face: picture, 40 x 40
    Name: title "Ada", rest
    Go: button "Go"
  Ends: row, 60 high
    Left: button "Left", 70 wide
    Right: button "Right", right
  Full: row, 60 high
    One: 220 wide
    Two: 200 wide
  List: rest
`;
const HAND = 0x111111ff;
/** One hundred percent, and all of the page is in the window. */
function open(text = SHOP): Surface {
  const surface = surfaceWith(text);
  surface.view = { x: 195, y: 422, zoom: 1 };
  return surface;
}
/** All words that are drawn over the page, and how many springs. Those in the ink of the hand have a star. */
function drawn(surface: Surface): readonly string[] {
  const all: string[] = [];
  let strokes = 0;
  const over: Partial<Over> = {
    tint: { hand: HAND, raised: 0xffffffff, ink: 0x222222ff } as Over["tint"],
    view: surface.view,
    pane: surface.pane,
    wideOf: (words, letters) => widths(words, letters),
    words: (says, _letters, _at, ink) => all.push(ink === HAND ? `${says}*` : says),
    part: () => strokes++,
    ...{ patch: () => undefined, box: () => undefined, thin: () => undefined },
    name: () => undefined,
  };
  markLogic(over as Over, surface, bones.words);
  return strokes > 0 ? [...all, "strokes"] : all;
}
/** The point of the window on the line beside this box, while something in its row is selected. */
function lineOf(surface: Surface, path: string): Point {
  const sheet = surface.sheetNamed("Shop");
  const logic = sheet && logicIn(surface, sheet, sheet.laid, surface.picked ?? "");
  const one = logic?.why.ones.find(({ kid }) => kid.path === path);
  if (!logic || !one) {
    return [0, 0];
  }
  const at = [
    logic.axes.along((one.from + one.to) / 2),
    logic.axes.across(edgeOf(logic.why)) + 3,
  ] as const;
  return logic.axes.way === 0 ? at : [at[1], at[0]];
}
const rule = (surface: Surface, path: string, reach = MOUSE): Rule | undefined =>
  ruleAt(surface, lineOf(surface, path), reach);

it("says a number where there is one, and what sticks out", () => {
  const surface = open();
  expect(drawn(surface)).toEqual([]);
  surface.pick("Shop.Bar");
  expect(drawn(surface)).toEqual(["40", "strokes"]);
  // The line of a selected box is in its ring, and so it's in the ink of the hand.
  surface.pick("Shop.Ends.Left");
  expect(drawn(surface)).toEqual(["70*", "strokes"]);
  surface.pick("Shop.Full.Two");
  expect(drawn(surface)).toEqual(["220", "88 too wide", "200*"]);
  // A column says how high its boxes are.
  surface.pick("Shop.List");
  expect(drawn(surface)).toEqual(["80", "60", "60", "strokes"]);
});

it("marks what goes on below a screen, as long as one sees any of that", () => {
  const surface = open(`Shop: screen, 390 x 844
  One: 500 high
  Two: 400 high
`);
  surface.pick("Shop");
  expect(drawn(surface)).toEqual(["500", "400", "90 too high"]);
  // Somebody looks at its upper half.
  surface.view = { x: 195, y: 100, zoom: 2 };
  expect(drawn(surface)).toEqual(["500"]);
});

it("is gone from afar, and while somebody does something", () => {
  const surface = open();
  surface.pick("Shop.Bar");
  surface.view = { ...surface.view, zoom: 0.5 };
  expect(drawn(surface)).toEqual([]);
  surface.view = { ...surface.view, zoom: 1 };
  const nothing = (): void => undefined;
  const act: Act = { move: nothing, end: nothing, ghosts: [], show: nothing, cursor: "" };
  surface.act = act;
  expect(drawn(surface)).toEqual([]);
  // But whoever carries a box over a row sees how it works there.
  const sheet = surface.sheetNamed("Shop");
  if (sheet) {
    const laid = layPage(sheet.laid.tree, "Shop", sheet.laid.means);
    const ghosts = [{ page: "Shop", laid, box: "Shop.Ends.Left" }];
    surface.act = { ...act, ghosts, held: sheet };
    expect(drawn(surface)).toEqual(["70", "strokes"]);
    // While they pull an edge of it, the hand says that number itself.
    surface.act = { ...act, ghosts };
    expect(drawn(surface)).toEqual(["strokes"]);
  }
});

it("takes one thing after another with each press, and leaves out what can't be", () => {
  const surface = open();
  surface.pick("Shop.Bar");
  const press = (path: string): readonly string[] => {
    const found = rule(surface, path);
    if (found) {
      new Offer(surface).take(found);
    }
    return found?.says ?? [];
  };
  expect(press("Shop.Bar.Go")).toEqual(["as its words", "takes the rest"]);
  expect(press("Shop.Bar.Go")).toEqual(["takes the rest", expect.stringMatching(/^\d+ wide$/)]);
  expect(press("Shop.Bar.Go")).toEqual([expect.stringMatching(/^\d+ wide$/), "as its words"]);
  expect(rule(surface, "Shop.Bar.Go")?.to).toBe("rest");
  // A picture has no size by itself.
  expect(rule(surface, "Shop.Bar.Face")?.says).toEqual(["40 wide", "takes the rest"]);
  // In a column it's about how high they are.
  surface.pick("Shop.List");
  expect(rule(surface, "Shop.Bar")?.says).toEqual(["80 high", "as its content"]);
});

it("has a line for a press beside each box but the selected one, and only for a mouse", () => {
  const surface = open();
  surface.pick("Shop.Bar.Go");
  expect(rule(surface, "Shop.Bar.Go")).toBeUndefined();
  expect(rule(surface, "Shop.Bar.Face")?.path).toBe("Shop.Bar.Face");
  expect(rule(surface, "Shop.Bar.Face", FINGER)).toBeUndefined();
  const [x, y] = lineOf(surface, "Shop.Bar.Face");
  for (const [dx, dy] of [
    [0, -6],
    [0, 6],
    [-30, 0],
  ] as const) {
    expect(ruleAt(surface, [x + dx, y + dy], MOUSE)).toBeUndefined();
  }
  // Whoever may only look sees them all the same.
  surface.let(false);
  expect(rule(surface, "Shop.Bar.Face")).toBeUndefined();
  expect(drawn(surface)).toEqual(["40", "strokes"]);
});

it("has no line where words hang out of a box", () => {
  const surface = open(`Shop: screen, 390 x 844
  Bar: row, 40 high
    Face: picture, 40 x 40
    Says: text "Each tap counts five times, for 30 seconds, and then it stops", 90 wide
    Go: button "Go"
`);
  surface.pick("Shop.Bar");
  expect(drawn(surface)).toEqual(["40"]);
  expect(rule(surface, "Shop.Bar.Says")).toBeUndefined();
  expect(rule(surface, "Shop.Bar.Go")?.to).toBe("rest");
});

it("means one more box with Shift, and isn't there with several", () => {
  const surface = open();
  const desk = { measure: () => measureOf(surface.looks, 1) } as Desk;
  surface.pick("Shop.Bar.Name");
  const at = lineOf(surface, "Shop.Bar.Go");
  expect(find(at, MOUSE, surface, desk).rule?.path).toBe("Shop.Bar.Go");
  const more = find(at, MOUSE, surface, desk, true);
  expect([more.rule, more.isAdding]).toEqual([undefined, true]);
  surface.take(["Shop.Bar.Name", "Shop.Bar.Go"]);
  expect(drawn(surface)).toEqual([]);
  expect(find(at, MOUSE, surface, desk).rule).toBeUndefined();
});
