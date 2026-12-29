// Where the words around a chart stand: the name of each lane at its end, the times below, the scale at the side, and at the
// plane the moment and the value of the chosen lane. Nothing ever lies on anything else, and what is worth less gives way.
import type { Place } from "#bones/tree";
import { acrossAt, heightAt, type Scene, wallOf } from "#chart/draw";
import { MOMENT, type Tick, VALUE } from "#chart/given";
import type { Heights } from "#chart/side";
import { type Around, type Size, topOf } from "#chart/stage";
import type { Id } from "#engine/list";
import type { Camera } from "#engine/places";
import type { Point, Spot } from "#engine/shape";
import { seenAt } from "#scene/eye";

/** A word with its place, from the corner of the chart. */
export interface Label {
  readonly id: Id;
  /** Which of the two boxes it stands in. */
  readonly box: "lane" | "mark";
  readonly at: Point;
  readonly from: Place;
  readonly much: number;
}
export interface Asked {
  readonly scene: Omit<Scene, "pen" | "lifts">;
  readonly camera: Camera;
  /** The size of all of it, and how much of that belongs to the words around it. */
  readonly size: Size;
  readonly edges: Around;
  readonly sizeOf: (box: Label["box"], id: Id) => Size;
  /** Each with its place from the middle of the chart. */
  readonly times: readonly Tick[];
  readonly levels: readonly Tick[];
  /** The names belong to the lanes that one sees right now. */
  readonly hasNames: boolean;
}

/** What stands below each other gets so far apart that nothing touches, and nothing goes further than it has to. */
export function spread(
  wanted: readonly number[],
  apart: number,
  [from, to]: readonly [number, number],
): readonly number[] {
  const order = wanted.map((at, n) => [at, n] as const).sort(([a, n], [b, m]) => a - b || m - n);
  const groups: { sum: number; readonly all: number[] }[] = [];
  /** Where the first one of a group stands, so that all of them together are as near to their places as they can be. */
  const startOf = ({ sum, all }: (typeof groups)[number]): number =>
    Math.max(from, Math.min(to - (all.length - 1) * apart, sum / all.length));
  for (const [at, n] of order) {
    let own = { sum: at, all: [n] };
    for (;;) {
      const last = groups.at(-1);
      if (!last || startOf(last) + last.all.length * apart <= startOf(own)) {
        break;
      }
      groups.pop();
      const more = own.all.length * last.all.length * apart;
      own = { sum: last.sum + own.sum - more, all: [...last.all, ...own.all] };
    }
    groups.push(own);
  }
  const found = [...wanted];
  for (const group of groups) {
    for (const [k, n] of group.all.entries()) {
      found[n] = startOf(group) + k * apart;
    }
  }
  return found;
}

/** So far a word stands from what it belongs to, and so much room is between two of them. */
const [BESIDE, ROOM] = [10, 2];
/** A thin line leads to a name that doesn't stand right at its end. So that is a bit further away. */
const [THREAD, MOVED] = [18, 3];
interface Named {
  readonly labels: readonly Label[];
  /** By so much each name stands above the end of its line, in the pixels of the chart. */
  readonly lifts: readonly number[];
}
/**
 * The names of all lanes. When there's no room for all of them, the last ones and the longest ones aren't there. The chosen one always
 * is: it stands above its own line then.
 */
export function namesFor(asked: Asked): Named {
  const { scene, camera, size, edges, sizeOf, hasNames } = asked;
  const { side, laid, stage, pose, chosen, much } = scene;
  const { lanes } = side.given;
  if (!hasNames || much < 0.02) {
    return { labels: [], lifts: [] };
  }
  const ends = lanes.map(({ id }, n) => {
    const { top = [], foot = [] } = laid.lanes[n] ?? {};
    const y = top.at(-1) ?? foot.at(-1) ?? 0;
    const spot: Spot = [stage.wide / 2, y, n * stage.gap * pose.apart];
    return { n, id, spot, seen: seenAt(camera, spot), ...sizeOf("lane", id) };
  });
  const apart = Math.max(...ends.map(({ high }) => high)) + ROOM;
  const most = Math.max(1, Math.floor(size.high / apart));
  const shown = ends
    .filter(({ id }) => edges.named.has(id))
    .sort((one, other) => Number(other.n === chosen) - Number(one.n === chosen))
    .slice(0, most);
  const places = spread(
    shown.map(({ seen }) => seen[1]),
    apart,
    [apart / 2, size.high - apart / 2],
  );
  const lifts = lanes.map(() => 0);
  const labels = shown.map(({ n, id, spot, seen: [x, y], wide }, k): Label => {
    const at = places[k] ?? y;
    const isMoved = Math.abs(at - y) > MOVED;
    if (isMoved) {
      const [, above] = seenAt(camera, [spot[0], spot[1] + 1, spot[2]]);
      lifts[n] = (at - y) / (above - y);
    }
    const own = much * (chosen === undefined || chosen === n ? 1 : pose.others);
    // One still has to be able to read them beside a chosen one.
    const seen = Math.min(own, 1) ** 0.5;
    // While it turns, some of them would stick out for a moment.
    const left = Math.min(x + (isMoved ? THREAD : BESIDE), size.wide - wide);
    return { id, box: "lane", at: [left, at], from: "left", much: seen };
  });
  const own = ends.find(({ n, id }) => n === chosen && !edges.named.has(id));
  if (!own) {
    return { labels, lifts };
  }
  const taken = labels.map((label) => areaOf(label, sizeOf("lane", label.id)));
  return { labels: [...labels, besideAll(aboveIts(own, size, much), own, taken)], lifts };
}

/** A name that has no room beside its line stands above it, at its end. */
function aboveIts(
  { id, seen: [x, y], wide, high }: Size & Pick<Label, "id"> & { readonly seen: Point },
  size: Size,
  much: number,
): Label {
  const at: Point = [
    Math.max(wide, Math.min(size.wide, x)),
    Math.max(high / 2, y - BESIDE - high / 2),
  ];
  return { id, box: "lane", at, from: "right", much };
}

type Area = readonly [left: number, top: number, right: number, bottom: number];
/** What a word covers. */
function areaOf({ at: [x, y], from }: Pick<Label, "at" | "from">, { wide, high }: Size): Area {
  const left = from === "left" ? x : from === "right" ? x - wide : x - wide / 2;
  return [left, y - high / 2, left + wide, y + high / 2];
}
const touches = ([a, b, c, d]: Area, [e, f, g, h]: Area): boolean =>
  a < g && e < c && b < h && f < d;

/** The times and the scale are only there for whoever looks for them. */
const QUIET = 0.72;
/** All of them, every second one, or fewer still: as many as stand beside each other. A round one is worth more. */
function fewer<T extends { readonly nth: number }>(
  all: readonly T[],
  hasRoom: (one: T, next: T) => boolean,
): readonly T[] {
  for (const every of [1, 2, 3, 4, 6, 8]) {
    const some = all.filter(({ nth }) => nth % every === 0);
    if (some.every((one, k) => k === 0 || hasRoom(some[k - 1] as T, one))) {
      return some;
    }
  }
  return [];
}
/** While a chart turns, some of its words would stick out for a moment. */
const inside = (at: number, wide: number, size: Size): number =>
  Math.max(wide / 2, Math.min(size.wide - wide / 2, at));
function timesFor({ scene, camera, size, times, sizeOf }: Asked): readonly Label[] {
  const { stage, pose } = scene;
  const [near, much] = [-stage.edge * (1 - pose.front), QUIET * scene.much];
  const all = times.map(({ id, at, nth }) => {
    const [x, y] = seenAt(camera, [at, 0, near]);
    const { wide, high } = sizeOf("mark", id);
    return { id, nth, x: inside(x, wide, size), y: y + 6 + high / 2, wide };
  });
  return fewer(all, (one, next) => next.x - one.x > (one.wide + next.wide) / 2 + 6).map(
    ({ id, x, y }): Label => ({ id, box: "mark", at: [x, y], from: "middle", much }),
  );
}
/** The scale stands at the end of the wall, and from the front on the left, where no names are. */
function levelsFor({ scene, camera, size, levels, sizeOf, edges }: Asked): readonly Label[] {
  const { stage, pose, high } = scene;
  if (!edges.hasScale) {
    return [];
  }
  const isNear = pose.front < 0.5;
  const much = QUIET * scene.much * Math.abs(1 - 2 * pose.front);
  const all = levels.map(({ id, at, nth }) => {
    const end = (isNear ? stage.wide : -stage.wide) / 2;
    const [x, y] = seenAt(camera, [end, at * high, wallOf(scene)]);
    // The most that there can be is worth more than what is below it.
    return { id, nth: nth + 1, x, y, ...sizeOf("mark", id) };
  });
  return fewer(all, (one, next) => Math.abs(next.y - one.y) >= (one.high + next.high) / 2).map(
    ({ id, x, y, wide }): Label => {
      const by = (BESIDE + wide / 2) * (isNear ? 1 : -1);
      return { id, box: "mark", at: [inside(x + by, wide, size), y], from: "middle", much };
    },
  );
}
/** So far the moment stands above the plane. */
const LIFT = 5;
/** How far up a line goes between two places of the picture, also where none of its points is. */
function topIn(line: readonly Point[], from: number, to: number): number {
  let top = Number.POSITIVE_INFINITY;
  for (let k = 1; k < line.length; k++) {
    const before = line[k - 1] as Point;
    const next = line[k] as Point;
    if (next[0] >= from && before[0] <= to) {
      const steep = (next[1] - before[1]) / Math.max(1e-6, next[0] - before[0]);
      const start = before[1] + (Math.max(from, before[0]) - before[0]) * steep;
      const end = before[1] + (Math.min(to, next[0]) - before[0]) * steep;
      top = Math.min(top, start, end);
    }
  }
  return top;
}
/** So far the value stands from the plane, and so far above the line of its lane. */
const [ASIDE, OVER] = [14, 6];
/**
 * The value of a lane stands beside the plane, and never on its own line, which is the brightest thing there. Where that goes up on
 * the right, the value stands on the left, and between two peaks above both of them. When it gets up to the moment, it stands beside
 * that.
 */
function valueFor(
  { scene, camera, size, edges, sizeOf }: Asked,
  { top }: Heights,
  [plane, y, z]: Spot,
  { moment, names }: { readonly moment: Area; readonly names: readonly Area[] },
): Label {
  const { side, stage, much } = scene;
  const across = acrossAt(side, stage);
  const [x, line] = seenAt(camera, [plane, y, z]);
  const own = sizeOf("mark", VALUE);
  const seen = side.lines.moments.flatMap((at, k): readonly Point[] => {
    const high = top[k];
    return high === undefined ? [] : [seenAt(camera, [across(at), high, z])];
  });
  const standsAt = (from: "left" | "right", aside: number): Label => {
    const [near, far] = from === "left" ? [aside, aside + own.wide] : [-aside - own.wide, -aside];
    const above = Math.min(line, topIn(seen, x + near, x + far)) - OVER - own.high / 2;
    const at: Point = [from === "left" ? x + near : x + far, Math.max(own.high / 2, above)];
    return { id: VALUE, box: "mark", at, from, much };
  };
  const standsOn = (from: "left" | "right"): Label => {
    const near = standsAt(from, ASIDE);
    const past = from === "left" ? moment[2] - x : x - moment[0];
    return touches(areaOf(near, own), moment) ? standsAt(from, past + ROOM) : near;
  };
  const [right, left] = [standsOn("left"), standsOn("right")];
  const covers = areaOf(right, own);
  const hasNone =
    covers[2] > size.wide - edges.right || names.some((name) => touches(covers, name));
  // On the right as long as it's nearly the same, or it would jump to and fro over some noise.
  const isLower = left.at[0] >= own.wide && left.at[1] - right.at[1] > own.high;
  return hasNone || isLower ? left : right;
}
/** What stands at the plane: the moment above it, and beside its line the value of the lane that somebody has chosen. */
function readsFor(asked: Asked, names: readonly Area[]): readonly Label[] {
  const { scene, camera, size, sizeOf } = asked;
  const { plane, stage, pose, high, side, laid, chosen, much } = scene;
  if (plane === undefined) {
    return [];
  }
  const own = sizeOf("mark", MOMENT);
  const [near, top] = [-stage.edge * (1 - pose.front), topOf(high, pose.front)];
  const [px, py] = seenAt(camera, [plane, top, near]);
  const [qx, qy] = seenAt(camera, [plane, top, wallOf(scene)]);
  // The upper edge of the plane goes up from there, to the right or to the left. The moment stands beside it, and not on it.
  const [half, rises] = [own.wide / 2, (py - qy) / Math.max(1e-3, Math.abs(qx - px))];
  const beside = Math.max(0, half - LIFT / Math.max(1e-3, rises)) * (qx < px ? 1 : -1);
  const above: Label = {
    ...{ id: MOMENT, box: "mark", from: "middle", much },
    at: [
      Math.max(half, Math.min(size.wide - half, px + beside)),
      Math.max(own.high / 2, py - LIFT - own.high / 2),
    ],
  };
  const heights = laid.lanes[chosen ?? -1];
  const [from, to] = side.lines.window;
  const now = from + (plane / stage.wide + 0.5) * (to - from);
  const y = heights && heightAt(side, heights, now);
  if (!heights || y === undefined || chosen === undefined) {
    return [above];
  }
  const at: Spot = [plane, y, chosen * stage.gap * pose.apart];
  return [above, valueFor(asked, heights, at, { moment: areaOf(above, own), names })];
}

/** To the left of whatever it would lie on. All names stand on the right. */
function besideAll(label: Label, size: Size, taken: readonly Area[]): Label {
  const own = areaOf(label, size);
  const on = taken.filter((area) => touches(own, area)).map(([left]) => left);
  const by = on.length > 0 ? own[2] - Math.min(...on) + ROOM : 0;
  return by > 0 ? { ...label, at: [label.at[0] - by, label.at[1]] } : label;
}
/** All words that aren't names. Those that would lie on a name go out of its way, or aren't there. */
export function marksFor(asked: Asked, names: readonly Label[]): readonly Label[] {
  const areaIn = (label: Label): Area => areaOf(label, asked.sizeOf(label.box, label.id));
  const taken = names.filter(({ much }) => much > 0.3).map(areaIn);
  const reads = readsFor(asked, taken).map((label) =>
    besideAll(label, asked.sizeOf(label.box, label.id), taken),
  );
  const all = [...taken, ...reads.map(areaIn)];
  const free = [...levelsFor(asked), ...timesFor(asked)].filter((label) => {
    const own = areaIn(label);
    return !all.some((area) => touches(own, area));
  });
  return [...free, ...reads];
}
