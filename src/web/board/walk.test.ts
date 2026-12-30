// Walking through a board without a browser: hands, the view, and what others draw meanwhile.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FRONT, TURNS } from "#board/turn";
import type { View } from "#board/view";
import type { Step } from "#board/walk";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { clock, newWindow, type Places, type Walked, walkOn, WHEEL } from "#web/board/walk-fixture";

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
const PLACES = Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [`P${k}`, [k * 480, 0] as const]));
const open = (steps = STEPS, text = TEXT, places: Places = PLACES): Walked =>
  walkOn(text, places, steps);
beforeEach(() => {
  clock.time = 0;
  vi.stubGlobal("window", newWindow());
  vi.stubGlobal("WheelEvent", WHEEL);
  vi.spyOn(performance, "now").mockImplementation(() => clock.time);
});
const isIn = (surface: Surface, page: string): boolean => {
  const { x, y, wide, high } = rectOn(surface.sheetNamed(page) as never);
  const corners = [
    [x, y],
    [x + wide, y + high],
  ] as const;
  return corners.every((at) => {
    const [left, top] = surface.seen(at);
    return left > 0 && left < surface.pane.wide && top > 0 && top < surface.pane.high;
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
describe("other hands", () => {
  it("only push the board with another button, and a press with that is nothing", () => {
    const { walk, pass, click, pull, heard } = open();
    walk.go(1);
    pass();
    click({ button: 2 });
    click({ button: 1 });
    pass();
    expect([walk.at, walk.hasLeft, heard.includes("menu")]).toEqual([1, false, false]);
    pull([700, 400], [600, 300], { button: 2 });
    pass();
    expect([walk.at, walk.hasLeft]).toEqual([1, true]);
  });
  it("don't stop a flight with a press, but with a pull, and with two fingers", () => {
    const { surface, walk, pass, say, pull } = open();
    walk.go(1);
    pass();
    walk.go(3);
    pass(10);
    say("pointerdown", 600, 300);
    pass(2);
    expect(surface.goal).toBeDefined();
    say("pointerup", 600, 300);
    expect(walk.at).toBe(4);
    pass(4);
    pull([700, 400], [640, 400]);
    const { view } = surface;
    pass();
    expect([surface.view, walk.hasLeft, walk.at]).toEqual([view, true, 4]);
    walk.go(0);
    pass(6);
    say("pointerdown", 500, 300, TOUCH);
    say("pointerdown", 700, 300, { ...TOUCH, pointerId: 2 });
    say("pointermove", 760, 300, { ...TOUCH, pointerId: 2 });
    const pinched = surface.view;
    pass();
    expect([surface.view, surface.goal, walk.hasLeft]).toEqual([pinched, undefined, true]);
    say("pointerup", 760, 300, { ...TOUCH, pointerId: 2 });
    say("pointerup", 500, 300, TOUCH);
    expect([walk.at, walk.isOn]).toEqual([0, true]);
  });
  it("swipe across the window also from the side", () => {
    const { surface, walk, pass, pull, say } = open();
    walk.go(1);
    pass();
    surface.turnTo(TURNS[1] ?? FRONT);
    pass();
    const { view } = surface;
    const seen = (): number => surface.seen([480 + 195, 422])[1];
    const before = seen();
    say("pointerdown", 600, 300, TOUCH);
    say("pointermove", 550, 300, TOUCH);
    pass(1);
    expect(surface.view).not.toBe(view);
    // It goes along to the side, and neither up nor down.
    expect(Math.abs(seen() - before)).toBeLessThan(1);
    clock.time += 1000;
    say("pointerup", 550, 300, TOUCH);
    pass();
    expect([surface.view, walk.hasLeft, walk.at]).toEqual([view, false, 1]);
    // Nobody has moved the view with that. So the way back to the front ends where it began.
    const front = walk.viewOf(1);
    surface.turnTo(FRONT);
    pass();
    expect([surface.view, walk.hasLeft]).toEqual([front, false]);
    surface.turnTo(TURNS[1] ?? FRONT);
    pass();
    // Whoever has looked around stays there after a short one.
    say("wheel", 600, 300, { deltaX: 0, deltaY: 200, deltaMode: 0 });
    pass();
    const around = surface.view;
    pull([600, 300], [580, 300], TOUCH, 80);
    pass();
    expect([surface.view, walk.hasLeft, walk.at]).toEqual([around, true, 1]);
    pull([600, 300], [480, 300], TOUCH);
    expect(walk.at).toBe(2);
  });
  it("stay with what they have while the page moves away below them, and then the view goes there", async () => {
    const { surface, walk, pass, say, wire } = open();
    walk.go(1);
    pass();
    const ada = wire.seat({ id: "ada", name: "Ada" });
    say("pointerdown", 600, 300, TOUCH);
    say("pointermove", 570, 300, TOUCH);
    pass(1);
    const { view } = surface;
    const places = { P1: [480, 5000] } as const;
    await ada.send({ id: "x", page: ada.page, at: 0, changes: [], beside: { places } });
    pass(4);
    expect([surface.view, surface.goal, isIn(surface, "P1")]).toEqual([view, undefined, false]);
    clock.time += 1000;
    say("pointerup", 570, 300, TOUCH);
    pass();
    expect([walk.at, walk.hasLeft, isIn(surface, "P1")]).toEqual([1, false, true]);
  });
});
describe("what is around a walk", () => {
  const CHAT = `Ada: screen, 390 x 844
  List: rest
    Row: 60 high, only in filled, many
    Hint: text "Nothing yet", only in empty
  Ask: 200 wide, over Ada, middle
Ben: screen, 390 x 844`;
  const steps: readonly Step[] = [
    { id: "a", n: 1, says: "All.", looks: [""] },
    { id: "b", n: 2, says: "Empty.", looks: ["Ada.List.empty"] },
    { id: "c", n: 3, says: "A question.", shows: ["Ada.Ask"], looks: ["Ada.Ask"] },
    { id: "d", n: 4, says: "Ben.", looks: ["Ben"] },
    { id: "e", n: 5, says: "And all of it.", looks: [""] },
  ];
  it("is the same again after it: which states one looks at, and all that is there", async () => {
    const { surface, walk, pass, wire, heard } = open(steps, CHAT, { Ada: [0, 0], Ben: [600, 0] });
    surface.choose("Ada.List", "empty");
    surface.pick("Ada.List.Hint");
    const { states } = surface;
    walk.go(0);
    expect([surface.selected, [...surface.states]]).toEqual([undefined, []]);
    expect(heard[0]).toBe("begins");
    // Somebody gives the box another name meanwhile.
    const ben = wire.seat({ id: "ben", name: "Ben" });
    const changes = [{ do: "rename", box: "Ada", name: "Eva" }] as const;
    await ben.send({ id: "x", page: ben.page, at: 0, changes });
    walk.go(2);
    pass();
    expect(surface.looks.over).toBe("Eva.Ask");
    walk.leave();
    expect(heard.filter((one) => one === "begins" || one === "ends")).toEqual(["begins", "ends"]);
    expect([...surface.states]).toEqual([["Eva.List", [...states.values()][0]]]);
    expect([surface.looks.over, surface.canDraw, surface.goal]).toEqual([
      undefined,
      true,
      undefined,
    ]);
  });
  it("begins with the whole board, and ends with it, also where two pages look as large as one", () => {
    const { surface, walk, pass } = open(steps, CHAT, { Ada: [0, 0], Ben: [1250, 0] });
    surface.pane = { wide: 1120, high: 700, top: 46, bottom: 78, side: 24 };
    for (const k of [0, 1, 2, 3]) {
      walk.go(k);
      pass();
    }
    expect([isIn(surface, "Ada"), isIn(surface, "Ben")]).toEqual([false, true]);
    walk.go(4);
    pass();
    expect([isIn(surface, "Ada"), isIn(surface, "Ben")]).toEqual([true, true]);
  });
  it("takes no words along that nobody has written: without steps, nothing begins", () => {
    const { walk, heard } = open([]);
    walk.go(0);
    walk.next();
    walk.leave();
    expect([walk.isOn, heard]).toEqual([false, []]);
  });
  it("begins from the front, wherever one looked from", () => {
    const { surface, walk, pass } = open();
    surface.turnTo(TURNS[2] ?? FRONT);
    pass();
    walk.go(1);
    pass();
    expect([surface.camera, isIn(surface, "P1"), walk.hasLeft]).toEqual([undefined, true, false]);
  });
});
describe("what leads the eye", () => {
  const LED = `${TEXT}\nP1.Card.Save -> P2.Card: goes on\nP2.Card -> P3: ends`;
  const [ONE, TWO] = ["P1.Card.Save -> P2.Card", "P2.Card -> P3"];
  const steps: readonly Step[] = [
    { id: "a", n: 1, says: "All.", looks: [""] },
    { id: "b", n: 2, says: "A card.", looks: ["P1.Card"] },
    { id: "c", n: 3, says: "More about it." },
    { id: "d", n: 4, says: "Its button.", looks: ["P1.Card.Save"] },
    { id: "e", n: 5, says: "Where it leads.", shows: ["P2.Card", ONE, TWO] },
    { id: "f", n: 6, says: "All of it again.", looks: [""] },
  ];
  /** Picture by picture until everything rests: how much there is of the ring and of both arrows. */
  const watch = ({ walk, pass }: Walked): readonly (readonly number[])[] => {
    const all = [];
    do {
      all.push([walk.ring, walk.drawnOf(ONE), walk.drawnOf(TWO)]);
    } while (pass(1) > 0);
    return [...all, [walk.ring, walk.drawnOf(ONE), walk.drawnOf(TWO)]];
  };
  /** Whether it only gets more, from nothing to all of it, and not in one go. */
  const grows = (all: readonly (number | undefined)[]): boolean =>
    all[0] === 0 &&
    all.at(-1) === 1 &&
    all.every((one, k) => k === 0 || (one ?? 0) >= (all[k - 1] ?? 0)) &&
    new Set(all).size > 8;

  it("is a ring that closes around the one box, while the view arrives", () => {
    const walked = open(steps, LED);
    const { surface, walk, pass } = walked;
    walk.go(0);
    pass();
    expect(surface.playing?.marks).toBeUndefined();
    walk.go(1);
    expect(surface.playing?.marks).toBe("P1.Card");
    const rings: number[] = [];
    while (surface.goal) {
      rings.push(walk.ring);
      pass(1);
    }
    expect(rings[0]).toBe(0);
    // It has begun before the view is there, and doesn't end long after that.
    expect(walk.ring).toBeGreaterThan(0.3);
    expect(pass()).toBeLessThan(20);
    expect(walk.ring).toBe(1);
    // It's still about the same box, so the ring stays. Around another one, it closes anew.
    walk.go(2);
    expect([walk.ring, surface.playing?.marks]).toEqual([1, "P1.Card"]);
    pass();
    walk.go(3);
    expect(grows(watch(walked).map(([ring]) => ring))).toBe(true);
  });
  it("is an arrow that draws itself once its boxes are open, and then the next one", () => {
    const walked = open(steps, LED);
    const { surface, walk, pass } = walked;
    walk.go(3);
    pass();
    walk.go(4);
    const all = watch(walked);
    expect([1, 2].map((at) => grows(all.map((one) => one[at])))).toEqual([true, true]);
    // The second one only begins when the first is there.
    expect(all.filter(([, one = 0, two = 0]) => two > 0 && one < 1)).toEqual([]);
    const card = surface.sheetNamed("P2")?.glide;
    expect(card?.isWaiting).toBe(false);
    // It's there for whoever comes back to that step, and draws itself again after the one before.
    walk.go(5);
    pass();
    walk.go(4);
    expect([walk.drawnOf(ONE), walk.drawnOf(TWO)]).toEqual([1, 1]);
    walk.go(3);
    pass();
    walk.go(4);
    expect([walk.drawnOf(ONE), walk.drawnOf(TWO)]).toEqual([0, 0]);
    // Whoever goes on meanwhile has all of it.
    pass(3);
    walk.go(5);
    expect([walk.drawnOf(ONE), walk.drawnOf(TWO)]).toEqual([1, 1]);
  });
  it("doesn't move for whoever opens the board there, or wants no motion", () => {
    const { walk, pass } = open(steps, LED);
    const all = (): readonly number[] => [walk.ring, walk.drawnOf(ONE), walk.drawnOf(TWO)];
    walk.go(4, true);
    expect(all()).toEqual([1, 1, 1]);
    expect(pass()).toBeLessThan(2);
    for (const step of [1, 3, 4]) {
      walk.go(step);
      expect(walk.step(Number.POSITIVE_INFINITY)).toBe(false);
      expect(all()).toEqual([1, 1, 1]);
    }
    // On the board, everything is there again.
    walk.go(3);
    walk.go(4);
    walk.leave();
    expect(all()).toEqual([1, 1, 1]);
  });
  it("is the view, too: it goes where a new arrow leads, as long as one can still read there", () => {
    const far = `${TEXT}\nP1.Card.Save -> P4.Card: goes far`;
    const own: readonly Step[] = [
      { id: "a", n: 1, says: "A page.", looks: ["P1"] },
      { id: "b", n: 2, says: "Its card.", shows: ["P1.Card"] },
      { id: "c", n: 3, says: "Far away.", shows: ["P1.Foot", "P1.Card.Save -> P4.Card"] },
    ];
    const both = ({ surface, walk, pass }: Walked): readonly (readonly boolean[])[] =>
      [1, 2].map((step) => {
        walk.go(step);
        pass();
        return [isIn(surface, "P1"), isIn(surface, "P4")];
      });
    expect(both(open(own, far))).toEqual([
      [true, false],
      [true, true],
    ]);
    // On a phone, one could read nothing any more with both of them in sight. So it stays, and the arrow leads out.
    const phone = open(own, far);
    phone.size(390, 844);
    phone.walk.go(1);
    phone.pass();
    const { view } = phone.surface;
    expect(both(phone)[1]).toEqual([true, false]);
    expect(phone.surface.view).toBe(view);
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
  it("takes no picture at rest, and one for each step without motion", () => {
    const { surface, walk, pass } = open();
    walk.go(3);
    pass();
    expect(pass()).toBe(0);
    const now = Number.POSITIVE_INFINITY;
    for (const [k, page] of [
      [1, "P1"],
      [3, "P5"],
    ] as const) {
      walk.go(k);
      const glides = surface.sheets.all.map(({ glide }) => glide);
      expect([walk.step(now), surface.move(now)]).toEqual([false, false]);
      // A box says that it has moved. That there is no picture after this one during a walk, the stage says.
      glides.forEach((one) => one.step(now));
      expect([isIn(surface, page), glides.some(({ isWaiting }) => isWaiting)]).toEqual([
        true,
        false,
      ]);
      expect(pass()).toBe(0);
    }
  });
});
