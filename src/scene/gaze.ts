// From where somebody looks at a scene right now: from where code wants it, from where their hand has pulled it, or on the way
// between the two. All of the floor fits into the room that there is, and it stays as large while they go around it.
import type { Id } from "#engine/list";
import type { Point, Rect, Spot } from "#engine/shape";
import type { Passing, SketchRoom, Stance } from "#engine/sketch";
import { cameraOf, type Eye, eyeFrom, seenAt, stanceOf } from "#scene/eye";
import { NAMES } from "#scene/flags";
import type { SceneOptions, SceneStand } from "#scene/given";
import { DEEP, TALL, WIDE } from "#scene/plots";
import type { Sight } from "#scene/seen";
import { eased, Way } from "#sketch/way";

/** From here one sees both numbers of a tower, and what stands behind it. */
export const HOME: SceneStand = { around: -34, above: 37 };
/** From right above, all of it is a flat plan. */
export const FRONT: SceneStand = { around: 0, above: 90 };
/** So far away one stands. From above, that's so much further, and then no side of a tower shows. */
const [FAR, FLAT] = [1520, 100_000];
/** From here on, it gets flatter and flatter up to the top. */
const STEEP = 68;
/** What one looks at is a bit above the floor. */
const RISE = 50;
/** Nobody gets lower than this, so one always sees each roof from above. */
const [LOW, LOWEST] = [18, 13];
/** So much of the highest tower is sure to have room. Hardly any is as high as that, and those stand in the back. */
const ROOF = 0.72;

const mix = (from: number, to: number, part: number): number => from + (to - from) * part;
const flatIn = (above: number): number =>
  eased(Math.max(0, Math.min(1, (above - STEEP) / (90 - STEEP))));

/** All that has to have room: the floor from here to there, or a circle around it, and as high as a tower may be. */
function cornersIn(isRound: boolean): readonly Spot[] {
  const around: readonly Point[] = isRound
    ? Array.from({ length: 16 }, (_, k): Point => {
        const far = Math.hypot(WIDE, DEEP) / 2;
        return [far * Math.cos((k * Math.PI) / 8), far * Math.sin((k * Math.PI) / 8)];
      })
    : [-1, 1].flatMap((x) => [-1, 1].map((z): Point => [(x * WIDE) / 2, (z * DEEP) / 2]));
  return around.flatMap(([x, z]) => [0, TALL * ROOF].map((y): Spot => [x, y, z]));
}
/** How large all of that can be in this room, and where its middle is then. */
function fitted(eye: Eye, corners: readonly Spot[], room: Rect): Fit {
  const camera = cameraOf(eye);
  const seen = corners.map((spot) => seenAt(camera, spot));
  const [xs, ys] = [seen.map(([x]) => x), seen.map(([, y]) => y)];
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  // However near one looks, all of it only gets larger by that.
  const grows = Math.max(
    0.02,
    Math.min(room.wide / (right - left || 1), room.high / (bottom - top || 1)),
  );
  return {
    grows,
    middle: [
      room.x + (room.wide - (left + right) * grows) / 2,
      room.y + (room.high - (top + bottom) * grows) / 2,
    ],
  };
}
interface Fit {
  readonly grows: number;
  readonly middle: Point;
}
/** The eye for that, with all of the scene in this part of the page. */
export function eyeFor({ around, above }: SceneStand, room: Rect, isTurned: boolean): Eye {
  const flat = flatIn(above);
  const far = 1 / mix(1 / FAR, 1 / FLAT, flat);
  const bare: Eye = { turn: around, above, far, at: [0, RISE, 0], middle: [0, 0], lens: far };
  const close = fitted(bare, cornersIn(false), room);
  // What goes all the way around looks the same from every side. So nothing trembles while somebody turns it. As a flat plan, it
  // takes all the room that there is.
  const wide = isTurned ? fitted({ ...bare, turn: 0 }, cornersIn(true), room) : close;
  const [x, y] = [0, 1].map((k) => mix(wide.middle[k] ?? 0, close.middle[k] ?? 0, flat));
  return { ...bare, lens: far * mix(wide.grows, close.grows, flat), middle: [x ?? 0, y ?? 0] };
}

/** How high the names in a scene are. Nobody knows that where a browser draws the page, and then it's 0. */
export function nameHigh(
  { words = {}, plots = [], things }: SceneOptions,
  { sizeOf }: Pick<SketchRoom, "sizeOf">,
): number {
  const highIn = (box: string, all: readonly { readonly id: Id }[]): number => {
    for (const { id } of all) {
      const size = sizeOf(box, id);
      if (size) {
        return size.high;
      }
    }
    return 0;
  };
  const { plot = NAMES.plot, thing = NAMES.thing } = words;
  return Math.max(highIn(plot, plots), highIn(thing, things));
}
/** So much room the names of the highest towers have above them, and the names of the plots below. In a small one, that's less. */
const [ABOVE, BELOW, BESIDE] = [44, 26, 10];
/** That's for names of this height, as each look of ours has them. With larger letters, they need so many times more. */
const NAME = 22;
function besideNames({ x, y, wide, high }: Rect, name: number): Rect {
  const by = Math.max(1, name / NAME);
  const [top, bottom] = [Math.min(ABOVE, high / 8) * by, Math.min(BELOW, high / 12) * by];
  const side = Math.min(BESIDE, wide / 30);
  return { x: x + side, y: y + top, wide: wide - 2 * side, high: high - top - bottom };
}

/** So far one sees around it with the mouse, in degrees, and so quickly that follows. */
const [LEANS, FOLLOWS] = [[6, 4], 140] as const;
/** So far a hand turns it, in degrees for each pixel. */
const PULLS = [0.32, 0.22] as const;
const LITTLE = 0.002;
const isSame = (one: SceneStand, other: SceneStand): boolean =>
  one.around === other.around && one.above === other.above;
const within = (above: number): number => Math.max(LOW, Math.min(90, above));

export class Gaze {
  private from: SceneStand;
  private to: SceneStand;
  private readonly way = new Way(1);
  private lean: Point = [0, 0];
  /** Which room it had, and in which it will be when it has arrived. */
  private rooms: readonly [from: Rect, to: Rect] | undefined;
  private readonly moves = new Way(1);
  /** How high a name is. */
  private name = 0;
  constructor(stand: SceneStand) {
    [this.from, this.to] = [stand, stand];
  }

  /** Where it wants to be. */
  get aim(): SceneStand {
    return this.to;
  }
  /** Where it is, without leaning. */
  get now(): SceneStand {
    const { from, to } = this;
    const part = eased(this.way.at);
    return { around: mix(from.around, to.around, part), above: mix(from.above, to.above, part) };
  }
  /** Flies there, by the shorter way around. Whoever is on a way already goes on from where they are. */
  fly(to: SceneStand, isAtOnce = false): void {
    if (!isAtOnce && isSame(to, this.to)) {
      return;
    }
    const { now } = this;
    const turns = Math.round((now.around - to.around) / 360);
    this.from = { ...now, around: now.around - turns * 360 };
    this.to = { around: to.around, above: within(to.above) };
    [this.way.at, this.way.to] = [isAtOnce ? 1 : 0, 1];
  }
  /** A hand pulls all of it along by so many pixels. */
  pull([across, down]: Point): void {
    const { around, above } = this.now;
    this.fly({ around: around - across * PULLS[0], above: within(above + down * PULLS[1]) }, true);
  }
  /** The room that it has from here on, with all of its names, each so high. Within the same window, it goes there. */
  move(all: Rect, isAtOnce: boolean, name = 0): void {
    this.name = name;
    const to = besideNames(all, name);
    const [, last] = this.rooms ?? [];
    const isLike =
      last && ["x", "y", "wide", "high"].every((side) => last[side as "x"] === to[side as "x"]);
    if (!last || isAtOnce) {
      [this.rooms, this.moves.at] = [[to, to], 1];
    } else if (!isLike) {
      [this.rooms, this.moves.at] = [[this.room, to], 0];
      this.moves.to = 1;
    }
  }
  private get room(): Rect {
    const [from, to] = this.rooms ?? [NOWHERE, NOWHERE];
    const part = eased(this.moves.at);
    return {
      ...{ x: mix(from.x, to.x, part), y: mix(from.y, to.y, part) },
      ...{ wide: mix(from.wide, to.wide, part), high: mix(from.high, to.high, part) },
    };
  }
  /** So much time has gone by. `hand` says where the mouse is, from -1 to 1. Says whether anything still moves. */
  advance(after: number, hand: Point): boolean {
    const isFlying = this.way.go(after);
    const isMoving = this.moves.go(after);
    const part = 1 - Math.exp(-after / FOLLOWS);
    const [x, y] = this.lean;
    const next: Point = [x + (hand[0] - x) * part, y + (hand[1] - y) * part];
    const isThere = Math.hypot(hand[0] - next[0], hand[1] - next[1]) < LITTLE;
    this.lean = isThere ? hand : next;
    return isFlying || isMoving || !isThere;
  }
  /** All of it has arrived, and nothing leans. */
  settle(): void {
    this.way.settle();
    this.moves.settle();
    this.lean = [0, 0];
  }
  /**
   * From where one sees it right now, and how much of it. On the way from one page to the next, that's what the way says. When a
   * hand can turn it, `isTurned` says so.
   */
  sight(isTurned: boolean, passing?: Passing): Pick<Sight, "eye" | "much"> {
    const eye = this.eye(isTurned);
    return { eye: passing ? eyeFrom(eye, passing) : eye, much: passing?.much ?? 1 };
  }
  /** The same for others, in this room and while nothing leans. */
  stance(room: Rect, isTurned: boolean): Stance {
    return stanceOf(eyeFor(this.now, besideNames(room, this.name), isTurned));
  }
  eye(isTurned: boolean): Eye {
    const { now, lean } = this;
    const eye = eyeFor(now, this.room, isTurned);
    // From right above, it lies there like a plan, and a plan doesn't lean.
    const much = 1 - flatIn(now.above);
    return {
      ...eye,
      turn: eye.turn + lean[0] * LEANS[0] * much,
      above: Math.max(LOWEST, eye.above - lean[1] * LEANS[1] * much),
    };
  }
}
const NOWHERE: Rect = { x: 0, y: 0, wide: 0, high: 0 };
