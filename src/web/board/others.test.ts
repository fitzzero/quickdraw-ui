// The hands of everybody else, as they come from a server. That can be another version, or one that doesn't look at them.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Hand, Who } from "#board/wire";
import { surfaceWith } from "#web/board/fixture";
import { Others } from "#web/board/others";
import type { Over } from "#web/board/over";

const ADA: Who = { id: "ada", name: "Ada" };
const nothing = (): void => {};
/** As much of an element as a name on the board asks for. */
const element = (): unknown => ({
  ...{ style: { setProperty: nothing }, classList: { add: nothing, toggle: nothing } },
  ...{ append: nothing, setAttribute: nothing, remove: nothing, lastElementChild: null },
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", { createElement: element });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A board on which others are, and what it has heard of them. */
function board() {
  const surface = surfaceWith("Home: screen, 390 x 844\n  Save: button\n");
  const heard: Hand[] = [];
  let tell: (hand: object) => void = nothing;
  const wire = {
    ...{ page: "mine", follow: () => nothing, send: () => Promise.resolve({ wrong: [] }) },
    hand: nothing,
    hands: (hear: (hand: Hand & { by: Who; page: string }) => void) => {
      tell = (hand) => hear({ by: ADA, page: "hers", ...hand });
      return nothing;
    },
  };
  const others = new Others(wire, surface, {
    ...{ come: nothing, people: nothing, isComing: () => false },
    hand: (_by, hand) => heard.push(hand),
  });
  const seen: unknown[] = [];
  const over = {
    ...{ view: surface.view, box: nothing },
    spans: (all: NonNullable<Hand["lines"]>) => seen.push(...all.map(([x, y]) => [x, y])),
  } as unknown as Over;
  return {
    ...{ others, heard, tell: (hand: object) => tell(hand) },
    /** All that one picture asks of them. */
    picture: (): void => {
      others.step(16);
      others.place();
      others.mark(() => over);
    },
  };
}

it("passes over what isn't a hand, and still draws those that are", () => {
  const { others, heard, tell, picture } = board();
  tell({ at: [1, 2] });
  const odd = [
    ...[{ at: "here" }, { at: 7 }, { at: {} }, { draft: 1 }, { lines: 5 }, { lines: [null] }],
    ...[{ box: 5 }, { box: {} }, { does: "types", box: 3 }, { does: 4 }, { words: [] }],
  ];
  for (const one of odd) {
    tell(one);
    expect(picture, JSON.stringify(one)).not.toThrow();
  }
  expect(heard).toEqual([{ at: [1, 2] }]);
  expect(others.people).toEqual([{ who: ADA, isAway: false }]);
});

it("hears of a newer version's hand what it knows itself", () => {
  const { heard, tell, picture } = board();
  tell({ at: [1, 2], box: "Home.Save", glows: true });
  tell({ does: "juggles", box: "Home.Save" });
  expect(picture).not.toThrow();
  expect(heard).toEqual([{ at: [1, 2], box: "Home.Save" }, { box: "Home.Save" }]);
});
