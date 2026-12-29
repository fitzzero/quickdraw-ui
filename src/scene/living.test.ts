// A scene on a page: what stays as it is, how things come and go, and what a hand does with it. `browser/scene.spec.ts` does the
// same in a real page.
import { afterEach, expect, it, vi } from "vitest";
import type { Id } from "#engine/list";
import { type Point, Shapes } from "#engine/shape";
import { HARBOUR, Page } from "#scene/fixture";
import type { SceneOptions } from "#scene/given";
import { toldFor } from "#scene/told";

const [FIRST] = HARBOUR.things;
/** How many shapes were made anew since the last time that somebody asked. */
function newShapes(): () => number {
  const spy = vi.spyOn(Shapes.prototype, "next");
  let before = 0;
  return () => {
    const { length } = spy.mock.calls;
    const own = length - before;
    before = length;
    return own;
  };
}
afterEach(() => {
  vi.restoreAllMocks();
});
const without = (id: Id): SceneOptions["things"] => HARBOUR.things.filter((one) => one.id !== id);
const middleOf = (page: Page, id: Id): Point => {
  // Its name stands beside its line, and that begins in the middle of its roof.
  const { at = [0, 0], from } = page.names.get(id) ?? {};
  return [at[0] + (from === "right" ? 6 : -6), at[1] + 30];
};

it("makes no shape anew while only the camera moves", () => {
  const page = new Page({ ...HARBOUR, canTurn: true, chosen: "ferry" }).pass(3000);
  const made = newShapes();
  expect(page.shapes.count).toBeGreaterThan(100);
  // It leans toward the mouse, beside everything that stands there. All names stay where they are.
  for (let k = 0; k < 30; k++) {
    page.point([20 + k * 3, 590 - k]).pass(32);
  }
  expect(made()).toBe(0);
  // All sides of a tower are there already. So that's also right for a flight to the other side, and when a hand pulls it.
  const bare = new Page({ ...HARBOUR, canTurn: true, named: 0 }).pass(3000);
  made();
  const before = bare.shapes.camera?.join();
  bare.give({ canTurn: true, named: 0, stand: { around: 150, above: 45 } });
  bare.pass(1300);
  const after = bare.shapes.camera?.join();
  expect(after).not.toBe(before);
  bare.hear({ does: "down", id: 1, isMouse: true, at: [5, 5] });
  for (let k = 0; k < 60; k++) {
    bare.hear({ does: "move", id: 1, isMouse: true, at: [5 + k * 9, 5 + k] });
    bare.pass(16);
  }
  expect(bare.shapes.camera?.join()).not.toBe(after);
  expect(made()).toBe(0);
});

it("rests when everything has arrived, and draws nothing", () => {
  const page = new Page(HARBOUR).pass(2500);
  expect(page.next).toBeUndefined();
  const { turn } = page.shapes;
  page.draw().draw();
  expect(page.shapes.turn).toBe(turn);
  // The same once more is no reason for a picture, and other numbers are.
  expect(page.give({})).toBe(false);
  expect(page.give({ things: without("shed") })).toBe(true);
});

it("changes only what is different", () => {
  const page = new Page(HARBOUR).pass(2500);
  const made = newShapes();
  page.pass(100);
  expect(made()).toBe(0);
  const things = HARBOUR.things.map((one) => (one.id === "shed" ? { ...one, high: 6 } : one));
  page.give({ things });
  page.pass(16);
  // One tower with what shines below it, and its name. All others are copied.
  expect(made()).toBeGreaterThan(10);
  page.pass(16);
  expect(made()).toBeLessThan(80);
});

it("lets things rise and sink, and remembers for a minute where one was", () => {
  const page = new Page(HARBOUR).pass(2500);
  expect([...page.names.keys()].sort()).toEqual(["crane 1", "crane 2", "ferry", "night boat"]);
  page.give({ things: without("crane 1") });
  page.pass(1500);
  expect(page.names.has("crane 1")).toBe(false);
  // Its outline gets paler every three seconds, and nothing runs in between.
  expect(page.next).toBeGreaterThan(100);
  expect(page.next).toBeLessThanOrEqual(3000);
  const { count } = page.shapes;
  for (let k = 0; k < 30 && page.next !== undefined; k++) {
    page.time += page.next;
    page.draw();
  }
  expect(page.time).toBeGreaterThan(60_000);
  expect(page.time).toBeLessThan(66_000);
  expect(page.next).toBeUndefined();
  expect(page.shapes.count).toBeLessThan(count);
});

it("gives something that comes back its old place, and moves nobody for it", () => {
  const page = new Page(HARBOUR).pass(2500);
  const placesOf = (): Record<string, Point> =>
    Object.fromEntries([...page.names].map(([id, { at }]) => [id, at]));
  const before = placesOf();
  page.give({ things: without("crane 1") });
  page.pass(2000);
  page.give({ things: [...without("crane 1"), ...(FIRST ? [FIRST] : [])] });
  page.pass(2500);
  expect(placesOf()).toEqual(before);
});

it("is there at once for whoever wants less motion, right from above", () => {
  const page = new Page(HARBOUR);
  [page.isCalm, page.isFlat] = [true, true];
  page.draw();
  expect(page.next).toBeUndefined();
  expect(page.names.size).toBeGreaterThan(2);
  const { count, turn } = page.shapes;
  page.point([300, 300]).draw();
  expect([page.shapes.count, page.shapes.turn > turn]).toEqual([count, false]);
  // From there, no wall shows: all four edges of the floor are straight.
  const camera = page.shapes.camera ?? [];
  expect(Math.abs((camera[9] ?? 1) / (camera[11] ?? 1))).toBeLessThan(1e-4);
});

it("lights what somebody points at with one picture, when nothing may move", () => {
  const page = new Page(HARBOUR);
  [page.isCalm, page.isFlat] = [true, true];
  page.draw();
  const made = newShapes();
  page.point(middleOf(page, "ferry")).draw();
  // All others get paler, and all of that is there already.
  expect(made()).toBeGreaterThan(40);
  expect(page.next).toBeUndefined();
  page.draw();
  expect(made()).toBe(0);
  // Where something was stays for a minute here as well: that's no motion.
  page.point(undefined).give({ things: without("crane 1") });
  page.draw();
  expect(page.names.has("crane 1")).toBe(false);
  expect(page.next).toBeGreaterThan(100);
  page.time += 61_000;
  page.draw();
  expect(page.next).toBeUndefined();
});

it("lights the same for a browser that draws it", () => {
  // A name stays where it was for as long as it can. So this is about everything else.
  const bare = { ...HARBOUR, named: 0 };
  const page = new Page(bare);
  page.isCalm = true;
  // Each picture has names of its own for its colors.
  const html = (): string => page.live.html(page.room).replaceAll(/qd-k\d+/g, "");
  const before = html();
  expect(before).toContain("<svg");
  page.give({ named: 0, chosen: "ferry" });
  expect(html() === before).toBe(false);
  page.give(bare);
  expect(html() === before).toBe(true);
  // Nobody has a clock there. So there's no trace of something that is gone.
  page.give({ named: 0, things: without("train") });
  expect(html().length).toBeLessThan(before.length - 1000);
  expect(html()).not.toContain("NaN");
});

it("keeps at which thing somebody is with the keys, for the way back", () => {
  const page = new Page(HARBOUR).pass(2500);
  page.key("ArrowUp");
  const place = page.live.place?.();
  expect(place).toEqual({ at: expect.any(String) });
  const next = new Page(HARBOUR);
  next.live.goTo?.(JSON.parse(JSON.stringify(place)));
  expect(next.live.told?.()).toBe(page.live.told?.());
  // What isn't there any more is nothing to go back to.
  next.live.goTo?.({ at: "a ship that has left" });
  expect(next.live.told?.()).toBeUndefined();
});

it("says what is below the hand, and what somebody presses", () => {
  const [pointed, pressed]: [(Id | undefined)[], Id[]] = [[], []];
  const page = new Page({
    ...HARBOUR,
    onPoint: (id) => pointed.push(id),
    onPress: (id) => pressed.push(id),
  }).pass(2500);
  const at = middleOf(page, "crane 1");
  page.point(at).pass(500);
  expect(pointed).toEqual(["crane 1"]);
  // While somebody points at one, only that one has its name. Whoever is on the name is still on the thing.
  expect([...page.names.keys()]).toEqual(["crane 1"]);
  const name = page.names.get("crane 1")?.at ?? [0, 0];
  page.point([name[0] + 12, name[1]]).pass(500);
  expect(pointed).toEqual(["crane 1"]);
  const press = { id: 1, isMouse: true, at: middleOf(page, "crane 1") } as const;
  page.hear({ does: "down", ...press });
  page.hear({ does: "up", ...press });
  expect(pressed).toEqual(["crane 1"]);
  page.point(undefined);
  expect(pointed).toEqual(["crane 1", undefined]);
  // Beside everything, there's nothing to press.
  page.hear({ does: "down", ...press, at: [5, 5] });
  page.hear({ does: "up", ...press, at: [5, 5] });
  expect(pressed).toHaveLength(1);
});

it("lets a hand pull it around, and stays there when new numbers come", () => {
  const pressed: Id[] = [];
  const onPress = (id: Id): void => void pressed.push(id);
  const page = new Page({ ...HARBOUR, canTurn: true, onPress }).pass(2500);
  const pull = (from: Point, to: Point): void => {
    page.hear({ does: "down", id: 1, isMouse: true, at: from });
    page.hear({ does: "move", id: 1, isMouse: true, at: to });
    page.hear({ does: "up", id: 1, isMouse: true, at: to });
  };
  const start = page.shapes.camera?.join();
  expect(page.live.place?.()).toBeUndefined();
  pull(middleOf(page, "ferry"), [100, 300]);
  page.pass(1500);
  const there = page.shapes.camera?.join();
  expect(there).not.toBe(start);
  expect(pressed).toEqual([]);
  page.give({ canTurn: true, onPress, things: without("shed") });
  page.pass(1500);
  expect(page.shapes.camera?.join()).toBe(there);
  // And somebody who comes back to the page is there again.
  const next = new Page({ ...HARBOUR, canTurn: true });
  next.live.goTo?.(JSON.parse(JSON.stringify(page.live.place?.())));
  next.pass(2500);
  expect(next.shapes.camera?.join()).toBe(there);
  // What an address says that nobody understands does no harm.
  next.live.goTo?.("somewhere");
  next.live.goTo?.({ around: "left" });
  expect(next.pass(100).shapes.camera?.join()).toBe(there);
});

it("goes from thing to thing with the arrows, and turns with Shift", () => {
  const [pointed, pressed]: [(Id | undefined)[], Id[]] = [[], []];
  const page = new Page({
    ...{ ...HARBOUR, canTurn: true },
    onPoint: (id) => pointed.push(id),
    onPress: (id) => pressed.push(id),
  }).pass(2500);
  const reached = new Set<Id>();
  for (const key of [
    "Up",
    "Left",
    "Left",
    "Left",
    "Down",
    "Right",
    "Right",
    "Right",
    "Right",
    "Up",
  ]) {
    expect(page.key(`Arrow${key}`)).toBe(true);
    page.pass(200);
    reached.add(pointed.at(-1) ?? "");
    expect(page.live.told?.()).toBe(JSON.stringify(pointed.at(-1)));
  }
  expect(reached.size).toBeGreaterThanOrEqual(5);
  const last = pointed.at(-1);
  expect(page.key("Enter")).toBe(true);
  expect(pressed).toEqual([last]);
  const before = page.shapes.camera?.join();
  expect(page.key("ArrowLeft", true)).toBe(true);
  page.pass(1500);
  expect(page.shapes.camera?.join()).not.toBe(before);
  expect(pointed.at(-1)).toBe(last);
  expect(page.key("Escape")).toBe(true);
  expect(pointed.at(-1)).toBeUndefined();
  // By now, that key is for the page.
  expect(page.key("Escape")).toBe(false);
  expect(page.key("Tab")).toBe(false);
});

it("can be used by its words, and they are the same as in the picture", () => {
  const [pointed, pressed]: [(Id | undefined)[], Id[]] = [[], []];
  const page = new Page({
    ...HARBOUR,
    onPoint: (id) => pointed.push(id),
    onPress: (id) => pressed.push(id),
  }).pass(2500);
  const name = toldFor("shed");
  page.hear({ does: "told", name, isPress: false });
  page.pass(300);
  expect([pointed, [...page.names.keys()]]).toEqual([["shed"], ["shed"]]);
  page.hear({ does: "told", name, isPress: true });
  expect(pressed).toEqual(["shed"]);
  page.hear({ does: "told", name: undefined, isPress: false });
  expect(pointed).toEqual(["shed", undefined]);
});

it("keeps somebody at the same thing while others come and go, and at none when theirs is gone", () => {
  const [pointed, pressed]: [(Id | undefined)[], Id[]] = [[], []];
  const page = new Page({
    ...HARBOUR,
    onPoint: (id) => pointed.push(id),
    onPress: (id) => pressed.push(id),
  }).pass(2500);
  const name = toldFor("shed");
  page.hear({ does: "told", name, isPress: false });
  const [, ...others] = HARBOUR.things;
  const come = { id: "kite", name: "Kite", on: "pier", floor: 1, high: 2 };
  for (const things of [others, [come, ...others], [come, ...HARBOUR.things].reverse()]) {
    page.give({ things });
    page.pass(300);
    expect([page.live.told?.(), page.key("Enter"), pressed.splice(0)]).toEqual([
      name,
      true,
      ["shed"],
    ]);
  }
  expect(pointed).toEqual(["shed"]);
  page.give({ things: others.filter(({ id }) => id !== "shed") });
  page.pass(300);
  expect([page.live.told?.(), page.key("Enter"), pressed]).toEqual([undefined, false, []]);
  expect(pointed).toEqual(["shed", undefined]);
});

it("makes nobody pale for something that isn't there: from an old address, or gone while somebody was at it", () => {
  // Each gradient has a name of its own in the document.
  const htmlOf = (page: Page): string =>
    page.live.html(page.room).replaceAll(/qd-k\d+/g, "gradient");
  const colorsOf = (page: Page): string =>
    page.shapes.floats.slice(0, page.shapes.count * 8).join();
  const stillWith = (given: SceneOptions): Page => {
    const page = new Page(given);
    page.isCalm = true;
    return page.draw().draw();
  };
  const usual = stillWith(HARBOUR);
  for (const chosen of ["a ship that has left", 0, ""]) {
    const page = stillWith({ ...HARBOUR, chosen });
    expect(page.names.size).toBe(4);
    expect(colorsOf(page)).toBe(colorsOf(usual));
    expect(htmlOf(page)).toBe(htmlOf(usual));
  }
  // One that is there still lights up.
  expect(colorsOf(stillWith({ ...HARBOUR, chosen: "ferry" }))).not.toBe(colorsOf(usual));
  // With the keys, somebody is at the first one, and then that goes.
  const page = stillWith(HARBOUR);
  page.hear({ does: "told", name: toldFor(FIRST?.id ?? ""), isPress: false });
  page.draw();
  expect(page.names.size).toBe(1);
  page.give({ things: without(FIRST?.id ?? "") });
  const left = stillWith({ ...HARBOUR, things: without(FIRST?.id ?? "") });
  expect([...page.draw().names.keys()]).toEqual([...left.names.keys()]);
});

it("turns to its front and back with one key", () => {
  const page = new Page(HARBOUR).pass(2500);
  const cameraOf = (): string | undefined =>
    page.shapes.camera?.map((one) => one.toFixed(6)).join();
  const deep = cameraOf();
  expect(page.key("f")).toBe(true);
  page.pass(1300);
  const front = cameraOf();
  expect(front).not.toBe(deep);
  page.key("f");
  page.pass(1300);
  expect(cameraOf()).toBe(deep);
  // The page can want everything flat, and that is the same front.
  page.isFlat = true;
  expect(page.pass(1300) && cameraOf()).toBe(front);
  page.isFlat = false;
  expect(page.pass(1300) && cameraOf()).toBe(deep);
});

it("draws what an app has of its own, as often as that wants it", () => {
  const times: number[] = [];
  const draw: SceneOptions["draw"] = (pen, { time, on }) => {
    times.push(time);
    pen.beam(on([0, 0, 0], "yard"), on([1, 0, 1], "yard"), { ink: 0xff0000ff });
    return times.length < 4 ? 500 : undefined;
  };
  const page = new Page({ ...HARBOUR, draw }).pass(2500);
  expect(times).toHaveLength(4);
  expect(page.next).toBeUndefined();
  page.pass(1000);
  expect(times).toHaveLength(4);
});
