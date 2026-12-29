// A chart that lives on a page: what is on its way when code gives something else, when somebody does something, and that
// nothing runs when nothing changes.
import { expect, it } from "vitest";
import { chart as chartOf } from "#chart/chart";
import { addedUp, diceWith, givenOf, lanesWith } from "#chart/fixture";
import type { ChartOptions, ChartView } from "#chart/given";
import { Lights } from "#engine/lights";
import type { Heard, Live, Placing, SketchRoom } from "#engine/sketch";
import { bones } from "#skin/bones";
import { inside } from "#sketch/fixture";

const chart = inside(chartOf);

type Labels = ReadonlyMap<
  string,
  { readonly at: readonly [number, number]; readonly much: number }
>;
/** A page with nothing on it but a chart. Its clock only goes on when somebody says so. */
class Page {
  time = 1000;
  isCalm = false;
  wide = 900;
  high = 460;
  readonly shapes = new Lights();
  labels: Labels = new Map();
  given: ChartOptions;
  /** What code has given last. */
  chart: ReturnType<typeof chart>;
  live: Live;
  wakes = 0;
  constructor(given: ChartOptions) {
    [this.given, this.chart] = [given, chart(given)];
    this.live = this.chart.open(() => (this.wakes += 1));
  }
  private room(
    labels = new Map<string, { at: readonly [number, number]; much: number }>(),
  ): SketchRoom {
    const { time, isCalm, wide, high } = this;
    const place: SketchRoom["place"] = (name, at, { id = "", much = 1 }: Placing = {}) =>
      labels.set(`${name} ${id}`, { at, much });
    return {
      ...{ wide, high, time, isCalm, isFlat: isCalm, paper: bones.paper },
      rectOf: (name) => (name === "Stage" ? { x: 200, y: 60, wide: 500, high: 340 } : undefined),
      place,
      sizeOf: () => undefined,
    };
  }
  /** One more picture. Says whether it wants to have another one. */
  draw(after = 16): boolean {
    this.time += after;
    const labels = new Map<string, { at: readonly [number, number]; much: number }>();
    const next = this.live.draw(this.shapes, this.room(labels));
    this.labels = labels;
    return next !== undefined;
  }
  /** Draws until it's at rest, and says how long that took. */
  rest(): number {
    const start = this.time;
    while (this.draw()) {
      if (this.time - start > 5000) {
        throw new Error("It never rests");
      }
    }
    return this.time - start;
  }
  html(): string {
    return this.live.html(this.room());
  }
  give(more: Partial<ChartOptions>): boolean | undefined {
    this.given = { ...this.given, ...more };
    this.chart = chart(this.given);
    return this.live.take(this.chart);
  }
  hear(heard: Heard): boolean {
    return this.live.hear?.(heard) === true;
  }
  /** Where all of it is right now, as the engine gets it. */
  get camera(): readonly number[] {
    return this.shapes.camera ?? [];
  }
}
/** Where somebody is, as long as the chart remembers that by itself. */
const viewIn = (page: Page): ChartView => (page.live.place?.() ?? {}) as ChartView;
/** Somebody presses the name of this lane. */
function press({ names: { items = [], row, shared } }: ReturnType<typeof chart>, id: string): void {
  for (const item of items.filter((one) => one.id === id)) {
    row(item, shared as never).onPress();
  }
}
const [ONE, OTHER] = [lanesWith(4, diceWith(1)), lanesWith(3, diceWith(2), "other")];
const key = (name: string): Heard => ({ does: "key", key: name, isShift: false, isAlt: false });

it("stands in its depth at once, and then nothing runs", () => {
  const page = new Page(givenOf(ONE));
  expect(page.draw()).toBe(false);
  expect(page.shapes.count).toBeGreaterThan(400);
  const { turn } = page.shapes;
  // A picture that somebody else wants costs no new lines.
  expect([page.draw(), page.draw()]).toEqual([false, false]);
  expect(page.shapes.turn).toBe(turn);
  expect(page.wakes).toBe(0);
});

it("begins at its front on a phone, and for whoever wants less motion", () => {
  const isFlat = ({ camera }: Page): boolean =>
    camera.slice(8, 11).every((one, k) => k === 2 || one === 0);
  const [desk, phone, calm] = [0, 1, 2].map(() => new Page(givenOf(ONE))) as [Page, Page, Page];
  phone.wide = 380;
  calm.isCalm = true;
  expect([desk, phone, calm].map((page) => [page.draw(), isFlat(page)])).toEqual([
    [false, false],
    [false, true],
    [false, true],
  ]);
  // They can still see it in its depth.
  calm.hear(key("f"));
  expect([calm.draw(), isFlat(calm)]).toEqual([false, false]);
});

it("goes on from the front where a browser has shown that, and turns around in about a second", () => {
  const page = new Page(givenOf(ONE));
  expect(page.html()).toContain("<svg");
  expect(page.draw()).toBe(true);
  const first = page.camera[4] ?? 1;
  expect(Math.abs(first)).toBeLessThan(0.01);
  const took = page.rest();
  expect(took).toBeGreaterThan(900);
  expect(took).toBeLessThan(1300);
  const deep = page.camera;
  // Halfway, somebody wants to go back. From there on it does, without a jump.
  page.hear(key("f"));
  for (let k = 0; k < 40; k++) {
    page.draw();
  }
  const half = page.camera;
  page.hear(key("f"));
  page.draw();
  page.camera.forEach((one, k) => expect(Math.abs(one - (half[k] ?? 0))).toBeLessThan(12));
  page.rest();
  expect(page.camera).toEqual(deep);
});

it("leans toward the mouse, and draws no line anew for that", () => {
  const page = new Page(givenOf(ONE));
  page.rest();
  const still = page.camera;
  page.hear({ does: "point", at: [880, 30] });
  page.rest();
  const leaned = page.camera;
  expect(leaned).not.toEqual(still);
  page.hear({ does: "point", at: undefined });
  page.draw();
  const { turn } = page.shapes;
  page.rest();
  // Only the eye has moved. The plane stays where somebody has read last.
  expect(page.shapes.turn).toBe(turn);
  page.camera.forEach((one, k) => expect(one).toBeCloseTo(still[k] ?? 0, 6));
});

it("goes into a lane and out of it, and turns around on the way", () => {
  const parts = lanesWith(3, diceWith(8), "part");
  const lane = { id: "it", name: "It", of: addedUp(parts.map(({ of }) => of)) };
  const lanes = [...ONE.slice(0, 2), lane];
  const page = new Page(givenOf(lanes, { path: [] }));
  page.rest();
  const [outer, still] = [page.camera, page.shapes.count];
  page.give({ lanes: parts, path: ["it"] });
  expect(page.draw()).toBe(true);
  // At first, one still sees where the lane is.
  page.camera.forEach((one, k) => expect(Math.abs(one - (outer[k] ?? 0))).toBeLessThan(2));
  expect([...page.labels.keys()].filter((name) => name.startsWith("Lane"))).toEqual([]);
  expect(page.rest()).toBeLessThan(1300);
  expect([...page.labels.keys()].filter((name) => name.startsWith("Lane"))).toHaveLength(3);
  const inner = page.camera;
  // Out again, and in again halfway.
  page.give({ lanes, path: [] });
  for (let k = 0; k < 30; k++) {
    page.draw();
  }
  const half = page.camera;
  page.give({ lanes: parts, path: ["it"] });
  page.draw();
  page.camera.forEach((one, k) => expect(Math.abs(one - (half[k] ?? 0))).toBeLessThan(12));
  expect(page.rest()).toBeLessThan(700);
  expect(page.camera).toEqual(inner);
  page.give({ lanes, path: [] });
  page.rest();
  expect([page.camera, page.shapes.count]).toEqual([outer, still]);
});

it("lets one chart go and another one come when they have nothing to do with each other", () => {
  const page = new Page(givenOf(ONE, { path: ["a"] }));
  page.rest();
  const names = (): readonly number[] =>
    [...page.labels].flatMap(([name, { much }]) => (name.startsWith("Lane") ? [much] : []));
  page.give({ lanes: OTHER, path: ["b"], depth: "days" });
  const seen: number[] = [];
  while (page.draw()) {
    seen.push(Math.max(0, ...names()));
  }
  // Its names come after the others have gone.
  expect(seen[5]).toBe(0);
  expect(seen).toEqual([...seen].sort((one, other) => one - other));
  expect(names()).toHaveLength(3);
});

it("lets a new value flow in, and all of the time goes along", () => {
  const page = new Page(givenOf(ONE));
  page.rest();
  const longer = ONE.map((lane) => ({ ...lane, of: [...lane.of, 3, 3, 3, 3, 3, 3] }));
  expect(page.give({ lanes: longer })).toBe(true);
  expect(page.draw()).toBe(true);
  const took = page.rest();
  expect(took).toBeGreaterThan(300);
  expect(took).toBeLessThan(600);
});

it("draws nothing anew for the same numbers, also when an app has made them once more", () => {
  const page = new Page(givenOf(ONE));
  page.rest();
  const again = ONE.map((lane) => ({ ...lane, of: [...lane.of] }));
  expect(page.give({ lanes: again })).toBe(false);
  expect(page.give({ lanes: again.map((lane) => ({ ...lane, kind: "crane" })) })).toBe(true);
  expect(page.live.take({ ...chart(page.given), of: {} })).toBeUndefined();
});

it("remembers by itself where somebody is, when no code does", () => {
  const page = new Page(givenOf(ONE));
  page.rest();
  press(page.chart, "lane-0");
  expect(page.wakes).toBeGreaterThan(0);
  page.rest();
  // All others are pale now.
  const much = (name: string): number => page.labels.get(`Lane ${name}`)?.much ?? 0;
  expect(much("lane-0")).toBe(1);
  expect(much("lane-1")).toBeLessThan(0.7);
  expect(page.hear(key("Escape"))).toBe(true);
  page.rest();
  expect(much("lane-1")).toBe(1);
  // It can't go any further out. So the page gets the key.
  expect(page.hear(key("Escape"))).toBe(false);
});

it("does what code says, and nothing else, when that keeps where somebody is", () => {
  const all: ChartView[] = [];
  const opened: unknown[] = [];
  const page = new Page(
    givenOf(ONE, {
      ...{ view: {}, onView: (view) => all.push(view), onOpen: (id) => opened.push(id) },
    }),
  );
  page.rest();
  page.hear(key("ArrowUp"));
  expect(all).toEqual([{ chosen: "lane-0" }]);
  page.rest();
  expect(page.labels.get("Lane lane-1")?.much).toBe(1);
  expect(page.give({ view: { chosen: "lane-0" } })).toBe(true);
  page.rest();
  expect(page.labels.get("Lane lane-1")?.much).toBeLessThan(0.7);
  page.hear(key("Enter"));
  expect(opened).toEqual(["lane-0"]);
});

it("loses nothing when several keys come before code has answered", () => {
  const all: ChartView[] = [];
  const page = new Page(givenOf(ONE, { view: {}, onView: (view) => all.push(view) }));
  page.rest();
  for (const name of ["ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowUp", "+", "+"]) {
    page.hear(key(name));
  }
  const { at, chosen, window: [from = 0, to = 0] = [] } = all.at(-1) ?? {};
  expect([at, chosen]).toEqual([(288 - 2) * 300, "lane-0"]);
  expect(to - from).toBeCloseTo(288 * 300 * 0.64, 6);
  // Code has the last word. From here on, it goes on from there.
  page.give({ view: { at: 600 } });
  page.hear(key("ArrowRight"));
  expect(all.at(-1)).toEqual({ at: 900 });
});

it("says which moment is below the mouse only when that is another one", () => {
  const all: (number | undefined)[] = [];
  const page = new Page(givenOf(ONE, { view: {}, onView: ({ at }) => all.push(at) }));
  page.rest();
  const point = (x: number): void => {
    page.hear({ does: "point", at: [x, 200] });
    page.give({ view: { at: all.at(-1) } });
    page.draw(0);
  };
  for (let x = 300; x < 312; x += 0.5) {
    point(x);
  }
  expect(all.length).toBeGreaterThan(2);
  expect(all.length).toBeLessThan(10);
  // What was measured has a time of its own, and it's always one of those.
  expect(all.every((at) => (at ?? 1) % 300 === 0)).toBe(true);
  expect(page.labels.has("Mark moment")).toBe(true);
});

it("takes only the room of one box when it lies behind a page, and hears a hand there", () => {
  const page = new Page({ ...givenOf(ONE), within: "Stage", view: { isFront: true } });
  page.rest();
  const places = [...page.labels.values()].map(({ at }) => at);
  expect(places.length).toBeGreaterThan(6);
  for (const [x, y] of places) {
    expect(x).toBeGreaterThan(200);
    expect(x).toBeLessThan(700);
    expect(y).toBeGreaterThan(60);
    expect(y).toBeLessThan(400);
  }
  // The same chart in a box as large as that one, and a hand at the same place of it.
  const own = new Page({ ...givenOf(ONE), view: { isFront: true } });
  own.wide = 500;
  own.high = 340;
  own.rest();
  expect([...own.labels.keys()]).toEqual([...page.labels.keys()]);
  const moments = [own, page].map((one, k) => {
    const by = k * 200;
    one.hear({ does: "point", at: [250 + by, 170 + k * 60] });
    one.rest();
    return [...one.labels].map(([name, { at }]) => [name, Math.round(at[0] - by)] as const);
  });
  expect(moments[1]).toEqual(moments[0]);
});

it("knows from where one sees it, and goes back to where somebody was", () => {
  const page = new Page(givenOf(ONE));
  page.rest();
  expect(page.live.place?.()).toBeUndefined();
  page.hear(key("ArrowUp"));
  page.hear(key("f"));
  page.rest();
  const place = page.live.place?.();
  expect(place).toMatchObject({ isFront: true });
  const next = new Page(givenOf(ONE));
  next.live.goTo?.(JSON.parse(JSON.stringify(place)));
  next.rest();
  expect(next.camera).toEqual(page.camera);
  // What nobody understands is where everybody begins.
  const [usual, lost] = [new Page(givenOf(ONE)), new Page(givenOf(ONE))];
  lost.live.goTo?.("somewhere");
  usual.rest();
  lost.rest();
  expect(lost.camera).toEqual(usual.camera);
});

it("stands where code says, also when code doesn't want to hear of anything else", () => {
  const momentAt = (page: Page): number | undefined => page.labels.get("Mark moment")?.at[0];
  const page = new Page(givenOf(ONE, { view: { at: 36_000, isFront: true } }));
  page.rest();
  const before = momentAt(page) ?? 0;
  page.give({ view: { at: 72_000, isFront: true } });
  page.rest();
  const fresh = new Page(page.given);
  fresh.rest();
  expect(momentAt(page)).toBeCloseTo(momentAt(fresh) ?? 0, 6);
  expect(momentAt(page)).toBeGreaterThan(before + 200);
  // The word above the plane says what code says. So a hand doesn't take the plane away from there.
  page.hear({ does: "point", at: [200, 200] });
  page.rest();
  expect(momentAt(page)).toBeCloseTo(momentAt(fresh) ?? 0, 6);
  // What code leaves out is up to whoever uses it.
  page.live.hear?.(key("ArrowUp"));
  page.rest();
  const [first, second] = ["lane-0", "lane-1"].map((id) => page.labels.get(`Lane ${id}`)?.much);
  expect(first).toBeGreaterThan(second ?? 1);
  // And when code says nothing any more, they are still there.
  page.hear({ does: "point", at: undefined });
  page.give({ view: {} });
  page.rest();
  page.live.hear?.(key("ArrowLeft"));
  expect(page.live.place?.()).toEqual({ at: 72_000 - 300, isFront: true, chosen: "lane-0" });
});

it("still hears its button and its names when a small one shows the same lanes", () => {
  const views: ChartView[] = [];
  const large = givenOf(ONE, { view: {}, onView: (view) => views.push(view) });
  const page = new Page(large);
  page.rest();
  // The tile stands further down on the page. So it's opened after the large one, and drawn again with each change.
  const small = chart({ ...large, isSmall: true }).open(() => undefined);
  small.take(chart({ ...large, isSmall: true }));
  page.chart.turn();
  expect(views).toEqual([{ isFront: true }]);
  press(page.chart, "lane-2");
  expect(views.at(-1)).toMatchObject({ chosen: "lane-2" });
});
it("makes nobody pale for a lane that isn't there, such as out of an old address", () => {
  const [usual, lost] = [
    new Page(givenOf(ONE)),
    new Page(givenOf(ONE, { view: { chosen: "gone" } })),
  ];
  usual.rest();
  lost.rest();
  expect([...lost.labels]).toEqual([...usual.labels]);
  expect([...lost.shapes.floats]).toEqual([...usual.shapes.floats]);
});
it("hears only its own names, also beside another one of the same lanes", () => {
  const [one, other] = [new Page(givenOf(ONE)), new Page(givenOf(ONE))];
  one.rest();
  other.rest();
  press(one.chart, "lane-1");
  expect([one, other].map(viewIn)).toEqual([{ chosen: "lane-1" }, {}]);
});
it("still hears a name whose row an older chart has made, because it says the same", () => {
  const views: ChartView[] = [];
  const page = new Page(givenOf(ONE, { view: {}, onView: (view) => views.push(view) }));
  const { chart: older } = page;
  // The same numbers in other objects, as an app makes them out of what a server sends each second.
  page.give({ lanes: ONE.map((lane) => ({ ...lane, of: [...lane.of] })) });
  expect(page.chart.names.items).toEqual(older.names.items);
  expect(page.chart.names.items?.every((item, k) => item === older.names.items?.[k])).toBe(true);
  press(older, "lane-1");
  older.turn();
  expect(views).toEqual([{ chosen: "lane-1" }, { isFront: true, chosen: "lane-1" }]);
});

it.each([
  ["the mouse", 1],
  ["two fingers", 2],
])(
  "%s pulls the time exactly as far as it goes, however few pictures there are on the way",
  (_, count) => {
    const page = new Page(givenOf(ONE));
    page.isCalm = true;
    page.rest();
    page.hear({ does: "wheel", at: [450, 200], by: -900 });
    page.rest();
    const timeAt = (): ReadonlyMap<string, number> =>
      new Map([...page.labels].map(([name, { at }]) => [name, at[0]]));
    const hands = Array.from({ length: count }, (_one, id) => ({ id, x: 400 + id * 100 }));
    const tell = (does: "down" | "move" | "up", x: number, id: number): boolean =>
      page.hear({ does, at: [x, 200], id, isMouse: count === 1 });
    for (const [way, by] of [
      ["to the left", -80],
      ["to the right", 60],
    ] as const) {
      const before = timeAt();
      hands.forEach(({ id, x }) => tell("down", x, id));
      // A browser tells of every finger by itself, and often several times before the next picture.
      for (let step = 1; step <= 10; step++) {
        hands.forEach(({ id, x }) => tell("move", x + (by * step) / 10, id));
        if (step % 3 === 0) {
          page.draw();
        }
      }
      page.rest();
      const now = timeAt();
      const shared = [...before.keys()].filter(
        (name) => name.startsWith("Mark t") && now.has(name),
      );
      expect(shared.length, way).toBeGreaterThan(1);
      for (const name of shared) {
        expect((now.get(name) ?? 0) - (before.get(name) ?? 0), `${name}, ${way}`).toBeCloseTo(
          by,
          6,
        );
      }
      hands.forEach(({ id, x }) => tell("up", x + by, id));
    }
  },
);

/** One more value each second, and so many of them are kept. */
const minutes = (now: number, count = 180): Partial<ChartOptions> => ({
  ...{ from: now - count + 1, step: 1 },
  lanes: [
    { id: "a", name: "A", of: Array.from({ length: count }, (_, k) => 5 + ((now + k) % 7) / 9) },
  ],
});
it("goes along with new values when somebody looks closer at the newest ones", () => {
  const page = new Page(givenOf(ONE, minutes(1000)));
  page.isCalm = true;
  page.rest();
  page.hear({ does: "wheel", at: [890, 200], by: -900 });
  const { window, last = 0 } = viewIn(page);
  expect(window).toBeUndefined();
  expect(last).toBeGreaterThan(40);
  expect(last).toBeLessThan(80);
  for (let now = 1001; now <= 1400; now++) {
    page.give(minutes(now));
    page.rest();
    const names = [...page.labels.keys()].filter((name) => name.startsWith("Mark t"));
    const times = names.map((name) => Number(name.slice(6)));
    expect(Math.min(...times), `at ${now}`).toBeGreaterThanOrEqual(now - last);
    expect(Math.max(...times), `at ${now}`).toBeGreaterThan(now - 15);
  }
  expect(viewIn(page)).toEqual({ last });
});
it("goes there without a jump, although a hand has chosen that part of the time", () => {
  const page = new Page(givenOf(ONE, minutes(1000)));
  page.rest();
  page.hear({ does: "wheel", at: [700, 200], by: -600 });
  page.hear({ does: "down", at: [700, 200], id: 1, isMouse: true });
  page.hear({ does: "move", at: [100, 200], id: 1, isMouse: true });
  page.hear({ does: "up", at: [100, 200], id: 1, isMouse: true });
  page.hear({ does: "point", at: undefined });
  page.rest();
  expect(viewIn(page).last).toBeGreaterThan(20);
  page.give(minutes(1001));
  expect(page.rest()).toBeGreaterThan(200);
});
it("keeps on showing as much as before when the values that somebody looks at are gone", () => {
  const page = new Page(givenOf(ONE, { ...minutes(1000), view: { window: [900, 960] } }));
  page.isCalm = true;
  page.rest();
  const spread = (): number => {
    const all = [...page.labels].filter(([name]) => name.startsWith("Mark t"));
    const [[, one], [, other]] = [all[0], all[1]] as [(typeof all)[0], (typeof all)[0]];
    return other.at[0] - one.at[0];
  };
  const before = spread();
  for (const now of [1060, 1100, 1130, 1139, 1200]) {
    page.give(minutes(now));
    page.rest();
    expect(spread(), `at ${now}`).toBeCloseTo(before, 6);
  }
});

/** What the quickest ones of these pictures take, in milliseconds. A machine that does ten things at once is slower than it is. */
function quickOf(page: Page, change: (k: number) => void): number {
  const times = Array.from({ length: 40 }, (_, k) => {
    change(k);
    const start = performance.now();
    page.draw();
    return performance.now() - start;
  });
  return [...times].sort((one, other) => one - other)[4] ?? 0;
}
it("is quick enough for every picture", () => {
  const lanes = lanesWith(4, diceWith(3)).map((lane, n) => ({
    ...lane,
    of: Array.from({ length: 600 }, (_, k) => 6 + 5 * Math.sin(k / (17 + n * 5)) + (k % 7) / 9),
  }));
  const page = new Page(givenOf(lanes));
  page.rest();
  const quick = quickOf(page, (k) => {
    page.give({ lanes: lanes.map((lane) => ({ ...lane, of: [...lane.of.slice(1), k % 5] })) });
    page.live.hear?.({ does: "point", at: [200 + k * 9, 200] });
  });
  // Six milliseconds on a desk, with a new row for each of them and something that stands out every few values.
  expect(quick).toBeLessThan(12);
});
it("is quick enough for a month as well, in which every day stands out", () => {
  const [count, day, dice] = [35 * 288, 288, diceWith(4)];
  const lanes = lanesWith(4, dice).map((lane, n) => ({
    ...lane,
    of: Array.from(
      { length: count },
      (_, k) => 6 + 5 * Math.sin((k / day + n / 9) * 2 * Math.PI) + dice(),
    ),
  }));
  const page = new Page(givenOf(lanes, { step: 300 }));
  page.rest();
  const long = count * 300;
  const quick = quickOf(page, (k) => page.give({ view: { window: [k * 900, long - k * 1300] } }));
  // A sixth of that on a desk. When each of its values asks all around it where the line is, it's three times as much.
  expect(quick).toBeLessThan(60);
});
