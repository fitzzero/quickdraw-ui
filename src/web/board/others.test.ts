// The hands of everybody else, as they come from a server. That can be another version, or one that doesn't look at them.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Point, Rect } from "#board/rect";
import { FRONT, TURNS } from "#board/turn";
import type { Hand, Who } from "#board/wire";
import { surfaceWith } from "#web/board/fixture";
import { faceOf, type High } from "#web/board/lifted";
import { Other } from "#web/board/other";
import { Others } from "#web/board/others";
import type { Over } from "#web/board/over";
import { seenRect } from "#web/board/sheets";

const ADA: Who = { id: "ada", name: "Ada" };
const nothing = (): void => {};
/** Where in the window the pointers of others have been put, the last one last. */
const put: string[] = [];
class Style {
  readonly setProperty = nothing;
  get translate(): string {
    return put.at(-1) ?? "";
  }
  set translate(to: string) {
    put.push(to);
  }
}
/** As much of an element as a name on the board asks for. */
const element = (): unknown => ({
  ...{ style: new Style(), classList: { add: nothing, toggle: nothing } },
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
function board(text = "Home: screen, 390 x 844\n  Save: button\n") {
  const surface = surfaceWith(text);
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
    ...{ surface, others, heard, tell: (hand: object) => tell(hand) },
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
    ...[{ on: 123 }, { on: null }, { on: "Home..Save" }].map((on) => ({ at: [3, 4], ...on })),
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

/** From the side: a page that floats, a point in the middle of it, and where one sees that on something so high. */
function besideTip() {
  const all = board("Home: 300 x 300\nTip: 300 x 300, 400 in front of Home\n");
  const { surface } = all;
  surface.turnTo(TURNS[1] ?? FRONT, true);
  const { x, y } = seenRect(surface, "Tip") as Rect;
  const at: Point = [x + 150, y + 150];
  const seen = (high: High): string => surface.seen(at, high).map(inPixels).join(" ");
  const [ground, onTip] = [seen(0), seen(faceOf(surface, "Tip"))];
  expect(ground).not.toBe(onTip);
  return { ...all, at, seen, ground, onTip };
}
const inPixels = (one: number): string => `${Math.round(one)}px`;

it("shows a pointer on what its hand says, also once that has another name", () => {
  const { surface, others, tell, picture, at, seen, ground, onTip } = besideTip();
  const shown = (): string | undefined => {
    picture();
    return put.at(-1);
  };
  tell({ at, on: "" });
  expect(shown()).toBe(ground);
  // An older page says nothing about that.
  tell({ at });
  expect(shown()).toBe(onTip);
  tell({ at, on: "Tip" });
  expect(shown()).toBe(onTip);
  tell({ at, on: "Old" });
  others.follow((path) => (path === "Old" ? "Home" : path));
  expect(shown()).toBe(seen(faceOf(surface, "Home")));
  // The board itself has no name that could change.
  tell({ at, on: "" });
  others.follow((path) => (path === "" ? "Tip" : path));
  expect(shown()).toBe(ground);
});

it("shows an agent that draws on whatever lies there, and not where its hand was before", () => {
  const { surface, at, ground, onTip } = besideTip();
  const agent = new Other({ ...ADA, isAgent: true }, surface, element() as HTMLElement);
  agent.hear({ at, on: "" });
  for (const [pen, where] of [
    [undefined, ground],
    [at, onTip],
    [undefined, ground],
  ] as const) {
    agent.draw(pen);
    agent.step(1);
    agent.place(0);
    expect(put.at(-1)).toBe(where);
  }
});
