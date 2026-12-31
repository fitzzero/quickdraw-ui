// The editor opens at the left, and what it's about comes clear of that, from wherever one looks.
import { expect, it } from "vitest";
import { type Turn, TURNS } from "#board/turn";
import { Aside } from "#web/board/aside";
import { surfaceWith } from "#web/board/fixture";
import type { Surface } from "#web/board/surface";
import { whereSeen, whereSelected } from "#web/board/where-seen";

const TEXT = `Page: screen, 390 x 844
  Head: 64 high
  Card: 300 high
    Save: button "Save"
`;
/** So far from the left a box is clear of the editor: that covers so much, and there is some room beside it. */
const [COVERED, CLEAR] = [290, 290 + 24];
/** One looks from there, and the page begins near the left edge of the window. */
function lookFrom(turn: Turn): Surface {
  const surface = surfaceWith(TEXT);
  surface.turnTo(turn, true);
  surface.pane = { ...surface.pane, left: COVERED };
  surface.view = { x: 620, y: 430, zoom: 1 };
  return surface;
}
/** How far to the left one sees it, once the view has got to where it goes. */
function leftOf(surface: Surface, path: string): number {
  [surface.view, surface.goal] = [surface.goal ?? surface.view, undefined];
  return whereSeen(surface, path)?.x ?? Number.NaN;
}

it("brings a box out from below the editor, and no further, from each side", () => {
  for (const turn of TURNS) {
    for (const path of ["Page", "Page.Card", "Page.Card.Save"]) {
      const surface = lookFrom(turn);
      const { view } = surface;
      expect(leftOf(surface, path), `${path} from ${turn.join()}`).toBeLessThan(COVERED);
      new Aside(surface).go([path], false);
      expect(surface.goal).toBeDefined();
      expect(leftOf(surface, path)).toBeCloseTo(CLEAR, 6);
      expect(surface.view.zoom).toBe(view.zoom);
      // Once it's clear, it stays where it is.
      const { view: there } = surface;
      surface.view = { ...there, x: there.x - 20 };
      new Aside(surface).go([path], false);
      expect(surface.goal).toBeUndefined();
    }
  }
});

it("brings a box out also when it stands turned, whichever of its edges is nearer", () => {
  // From behind, one sees nothing but the page itself, and the other face of its slab. That's a few pixels away from this one.
  const inside = ["Page.Card", "Page.Card.Save"];
  for (const [words, paths, most] of [
    ["40 left", ["Page", ...inside], 0.001],
    ["40 right", ["Page", ...inside], 0.001],
    ["150 left", ["Page"], 12],
  ] as const) {
    for (const turn of TURNS) {
      for (const path of paths) {
        // The card on that page is turned as well, a bit back again. So one sees its front from each side.
        const back = words.endsWith("left") ? "right" : "left";
        const text = TEXT.replace("300 high", `300 high, turned 25 ${back}`);
        const surface = surfaceWith(text.replace("390 x 844", `390 x 844, turned ${words}`));
        surface.turnTo(turn, true);
        surface.pane = { ...surface.pane, left: COVERED };
        surface.view = { x: 650, y: 430, zoom: 1 };
        new Aside(surface).go([path], false);
        const [where, left] = [`${path} from ${turn.join()}`, leftOf(surface, path)];
        expect(Math.abs(left - CLEAR), where).toBeLessThan(most);
      }
    }
  }
});

it("does the same for several, as long as there is room for all of them", () => {
  for (const turn of TURNS) {
    const surface = lookFrom(turn);
    const names = ["Page", "Next"];
    surface.make([{ do: "add", box: { name: "Next", kind: "screen", wide: 390, high: 844 } }], {
      places: { Page: [0, 0], Next: [430, 0] },
      notes: [{ id: "one", says: "1 Buy", at: [-120, 0] }],
    });
    surface.view = { x: 1100, y: 430, zoom: 0.5 };
    const { view, pane } = surface;
    new Aside(surface).go([...names, '"one'], false);
    expect(surface.goal, turn.join()).toBeDefined();
    // The sentence lies furthest to the left. From the side, what is nearer moves further. So whatever moves least comes to there.
    surface.take([...names, '"one']);
    [surface.view, surface.goal] = [surface.goal ?? view, undefined];
    const { x = 0 } = whereSelected(surface) ?? {};
    expect(Math.abs(x - CLEAR), turn.join()).toBeLessThan(0.001);
    // In a window where they have no room beside it, moving would only hide others of them.
    [surface.view, surface.pane] = [view, { ...pane, wide: 600 }];
    new Aside(surface).go(names, false);
    expect(surface.goal).toBeUndefined();
  }
});
