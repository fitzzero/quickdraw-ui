// Walking through a board without a browser: hands, the view, and what others draw meanwhile.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { asNotes, MEANS, widths } from "#board/fixture";
import { FRONT, TURNS } from "#board/turn";
import { lookAt, type View } from "#board/view";
import type { Step } from "#board/walk";
import { alone } from "#board/wire";
import { Hand } from "#web/board/hand";
import { measureOf } from "#web/board/paint";
import type { Desk } from "#web/board/press";
import { rectOn } from "#web/board/sheets";
import { Surface } from "#web/board/surface";
import { Walk } from "#web/board/walk";

const TEXT = Array.from(
  { length: 6 },
  (_, k) => `P${k}: screen, 390 x 844\n  Card: 200 high\n    Save: button\n  Foot: 60 high`,
).join("\n");
const STEPS: readonly Step[] = [
  { id: "a", n: 1, says: "All of it.", looks: [""] },
  { id: "b", n: 2, says: "One.", looks: ["P1"] },
  { id: "c", n: 3, says: "Its card.", shows: ["P1.Card"], looks: ["P1.Card"] },
  { id: "d", n: 4, says: "Far away.", shows: ["P5.Card", "P5.Foot"], looks: ["P5"] },
  { id: "e", n: 5, says: "Right beside it.", looks: ["P4"] },
];
class Canvas extends EventTarget {
  readonly style = { cursor: "" };
  setPointerCapture(): void {}
  getBoundingClientRect(): { left: number; top: number } {
    return { left: 0, top: 0 };
  }
}
let time = 0;
beforeEach(() => {
  time = 0;
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout: () => 0 }));
  vi.stubGlobal("WheelEvent", { DOM_DELTA_LINE: 1 });
  vi.spyOn(performance, "now").mockImplementation(() => time);
});
function open(steps = STEPS) {
  const nothing = (): void => {};
  const wire = alone({
    n: 0,
    text: TEXT,
    beside: {
      places: Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [`P${k}`, [k * 480, 0] as const])),
      notes: asNotes(steps),
    },
  });
  let walk: Walk | undefined;
  const heard: string[] = [];
  const surface = new Surface(
    wire,
    { ...MEANS, wideOf: widths },
    {
      ...{ wake: nothing, follow: nothing, say: nothing },
      refresh: () => walk?.check(),
      turnStep: (by) => walk?.go(walk.at + by),
    },
  );
  surface.pane = { wide: 1400, high: 900, top: 46, bottom: 78, side: 24 };
  // The words take some of the window away, and it comes back after that.
  const room = (): void => {
    const bottom = walk?.isOn ? 150 : 78;
    if (bottom !== surface.pane.bottom) {
      surface.pane = { ...surface.pane, bottom };
      walk?.check();
    }
  };
  walk = new Walk(surface, {
    onTurn: nothing,
    onChange: () => {
      room();
      heard.push(`${walk?.at}${walk?.isOn ? "" : " off"}${walk?.hasLeft ? " left" : ""}`);
    },
  });
  surface.strokes.open();
  const canvas = new Canvas();
  const desk = {
    measure: () => measureOf({ skin: MEANS.skin, wideOf: widths }, surface.view.zoom),
    finish: nothing,
    menu: () => heard.push("menu"),
    say: nothing,
    sayOnce: nothing,
    made: nothing,
  } as unknown as Desk;
  const hand = new Hand(
    canvas as unknown as HTMLElement,
    surface,
    desk,
    new AbortController().signal,
  );
  /** So many pictures, or until everything rests. */
  const pass = (count = 400): number => {
    for (let k = 0; k < count; k++) {
      time += 16;
      hand.step();
      const moves = [
        (walk as Walk).step(16),
        surface.move(16),
        surface.angle.step(16),
        ...surface.sheets.all.map(({ glide }) => glide.step(16)),
      ];
      if (!moves.includes(true)) {
        return k;
      }
    }
    return count;
  };
  const say = (name: string, x: number, y: number, more: object = {}): void => {
    canvas.dispatchEvent(
      Object.assign(new Event(name, { cancelable: true }), {
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        clientX: x,
        clientY: y,
        shiftKey: false,
        ...more,
      }),
    );
  };
  const pull = (
    from: readonly [number, number],
    to: readonly [number, number],
    more: object = {},
    pictures = 6,
  ): void => {
    say("pointerdown", ...from, more);
    for (let k = 1; k <= pictures; k++) {
      say(
        "pointermove",
        from[0] + ((to[0] - from[0]) * k) / pictures,
        from[1] + ((to[1] - from[1]) * k) / pictures,
        more,
      );
      pass(1);
    }
    say("pointerup", ...to, more);
  };
  const click = (more: object = {}): void => {
    say("pointerdown", 600, 300, more);
    say("pointerup", 600, 300, more);
  };
  return { surface, walk: walk as Walk, pass, say, pull, click, wire, heard };
}
const isIn = (surface: Surface, page: string): boolean => {
  const sheet = surface.sheetNamed(page);
  const { x, y, wide, high } = rectOn(sheet as never);
  return [
    [x, y],
    [x + wide, y + high],
  ].every((at) => {
    const [left, top] = surface.seen(at as unknown as readonly [number, number]);
    return left > 0 && left < 1400 && top > 0 && top < 900;
  });
};
const TOUCH = { pointerType: "touch" };

describe("hands", () => {
  it("go on with a click, also three times in a row, and it flies once", () => {
    const { surface, walk, pass, click, heard } = open();
    walk.go(0);
    pass();
    click();
    expect(walk.at).toBe(1);
    pass(6);
    const { view } = surface;
    click();
    // No stop in between: it's still on its way.
    expect(surface.goal).toBeDefined();
    click();
    expect(walk.at).toBe(3);
    pass(1);
    expect(surface.view).not.toBe(view);
    pass();
    expect([walk.at, walk.hasLeft, isIn(surface, "P5")]).toEqual([3, false, true]);
    expect(surface.sheetNamed("P5")?.glide.isWaiting).toBe(false);
    expect(heard).not.toContain("menu");
  });
  it("turn a page with a swipe, and go back to where they were with a short one", () => {
    const { surface, walk, pass, pull } = open();
    walk.go(1);
    pass();
    const { view } = surface;
    pull([700, 400], [500, 410], TOUCH);
    expect(walk.at).toBe(2);
    pass();
    pull([500, 400], [700, 410], TOUCH);
    expect(walk.at).toBe(1);
    pass();
    expect(surface.view).toBe(view);
    pull([500, 400], [525, 402], TOUCH, 40);
    expect(walk.at).toBe(1);
    pass();
    expect([surface.view, walk.hasLeft]).toEqual([view, false]);
  });
  it("look around with a mouse or a wheel, and the next step goes on from there", () => {
    const { surface, walk, pass, pull, say } = open();
    walk.go(1);
    pass();
    pull([700, 400], [500, 300]);
    pass();
    expect([walk.at, walk.hasLeft, walk.isOn]).toEqual([1, true, true]);
    walk.go(walk.at);
    pass();
    expect(walk.hasLeft).toBe(false);
    say("wheel", 600, 300, { deltaX: 0, deltaY: 120, deltaMode: 0 });
    pass(2);
    expect(walk.hasLeft).toBe(true);
    walk.next();
    pass();
    expect([walk.at, walk.hasLeft]).toEqual([2, false]);
    expect(surface.goal).toBeUndefined();
  });
  it("stop the flight where a wheel comes in between", () => {
    const { surface, walk, pass, say } = open();
    walk.go(1);
    pass();
    walk.go(3);
    pass(10);
    say("wheel", 600, 300, { deltaX: 0, deltaY: 120, deltaMode: 0 });
    const { view } = surface;
    pass();
    expect(surface.view).toBe(view);
    expect(walk.hasLeft).toBe(true);
    // What the step brings has opened all the same.
    expect(surface.sheetNamed("P5")?.glide.isWaiting).toBe(false);
  });
  it("have their tool again once somebody draws", () => {
    const { surface, walk, pass } = open();
    surface.tools.choose(surface.tools.chosen);
    walk.go(1);
    pass();
    expect([surface.tools.now.does, surface.canTake]).toEqual(["walk", false]);
    walk.leave();
    expect([surface.tools.now.does, surface.canTake]).toEqual(["select", true]);
    expect(surface.sheets.all.every(({ glide }) => glide.part.isThere.every(Boolean))).toBe(true);
  });
});
describe("the board", () => {
  it("can be turned, and one is still at the step", () => {
    const { surface, walk, pass } = open();
    walk.go(1);
    pass();
    const { view } = surface;
    surface.turnTo(TURNS[1] ?? FRONT);
    pass();
    expect([walk.hasLeft, isIn(surface, "P1")]).toEqual([false, true]);
    walk.go(3);
    pass();
    expect([walk.hasLeft, isIn(surface, "P5"), surface.angle.at]).toEqual([false, true, TURNS[1]]);
    walk.go(1);
    pass();
    surface.turnTo(FRONT);
    pass();
    expect([walk.hasLeft, surface.view]).toEqual([false, view]);
  });
  it("stays where it is while others draw elsewhere, and goes along when the page moves", async () => {
    const { surface, walk, pass, wire } = open();
    walk.go(1);
    pass();
    const { view } = surface;
    const ada = wire.seat({ id: "ada", name: "Ada" });
    let n = 0;
    const draw = async (changes: readonly object[], beside?: object): Promise<void> => {
      await ada.send({
        id: `x${n}`,
        page: ada.page,
        at: n++,
        changes: changes as never,
        ...(beside && { beside }),
      });
    };
    await draw([{ do: "add", into: "P1", box: { name: "New", high: 40 } }]);
    pass();
    expect([surface.view, walk.hasLeft, walk.at]).toEqual([view, false, 1]);
    // What comes later is still away.
    expect(surface.sheetNamed("P1")?.glide.part.isThere.filter(Boolean).length).toBe(3);
    await draw([], { places: { P1: [480, 5000] } });
    pass();
    expect([walk.hasLeft, isIn(surface, "P1")]).toEqual([false, true]);
    await draw([{ do: "rename", box: "P1", name: "First" }]);
    pass();
    expect([walk.hasLeft, isIn(surface, "First"), walk.steps[walk.at]?.looks]).toEqual([
      false,
      true,
      ["First"],
    ]);
    // The step that one is at is gone. Then it's the one before.
    await draw([], { notes: [{ id: "b", says: null }] });
    pass();
    expect([walk.at, walk.steps[walk.at]?.id, walk.isOn]).toEqual([0, "a", true]);
  });
  it("shows the same to whoever opens it at a step as to whoever walks there", () => {
    const [one, two] = [open(), open()];
    for (const k of [0, 1, 2, 3, 4]) {
      one.walk.go(k);
      one.pass();
    }
    two.walk.go(4, true);
    const { x, y, zoom }: View = two.surface.view;
    expect(one.surface.view).toEqual({ x, y, zoom });
    // The page beside the last one was in sight already. So nothing has moved.
    expect(two.pass()).toBeLessThan(2);
  });
  it("takes no picture at rest", () => {
    const { walk, pass } = open();
    walk.go(3);
    pass();
    expect(pass()).toBe(0);
    expect(lookAt).toBeDefined();
  });
});
