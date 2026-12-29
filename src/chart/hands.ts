// What a hand does with a chart: where somebody is in it afterwards, whichever way they went there. The mouse, the keys and
// fingers all lead to the same few things, and none of them knows how a chart is drawn.
import type { View } from "#chart/given";
import type { Window } from "#chart/series";
import type { Id } from "#engine/list";
import type { Point } from "#engine/shape";
import type { Heard, Pressed } from "#engine/sketch";

/** What a chart is asked and told. All times are in seconds. */
export interface Reach {
  /** Where somebody is right now. */
  readonly view: () => View;
  /** All of the time that there is, and the part of it that one sees. */
  readonly all: () => Window;
  readonly window: () => Window;
  readonly step: () => number;
  readonly lanes: () => readonly Id[];
  readonly isFront: () => boolean;
  /** Which moment stands at a point of the chart, and which lane. */
  readonly momentAt: (at: Point) => number | undefined;
  readonly laneAt: (at: Point) => Id | undefined;
  readonly change: (view: View) => void;
  /** Goes into a lane, or out of this chart. Says whether it can. */
  readonly open: (id: Id) => boolean;
  readonly back: () => boolean;
}

const [HOUR, DAY] = [3600, 86_400];
/** At least so many values one always sees. */
const LEAST = 12;
/** What a press of a key, and one pixel of the wheel, brings closer. */
const [CLOSER, WHEEL] = [0.8, 0.0012];
/** A press goes nowhere. A finger trembles more than a mouse. */
const [STILL, STILL_FINGER] = [4, 10];

/** The same part of the time, moved into all that there is. The whole of it needs no numbers. */
function within([from, to]: Window, [first, last]: Window): Window | undefined {
  const long = Math.min(to - from, last - first);
  const start = Math.max(first, Math.min(last - long, from));
  return long >= (last - first) * 0.9999 ? undefined : [start, start + long];
}
/** Closer to a moment, or further away from it. That stays where it is. */
export function closer(
  [from, to]: Window,
  all: Window,
  at: number,
  by: number,
  least: number,
): Window | undefined {
  const long = to - from;
  const next = Math.max(Math.min(least, all[1] - all[0]), Math.min(all[1] - all[0], long * by));
  const start = at - ((at - from) / (long || 1)) * next;
  return within([start, start + next], all);
}

/** Two fingers, or one of them, or the mouse with its button down. */
interface Finger {
  readonly from: Point;
  at: Point;
  readonly isMouse: boolean;
}
export class Hands {
  private readonly reach: Reach;
  private readonly fingers = new Map<number, Finger>();
  /** The time below the hand when it came down, and what one saw of it. */
  private held: { readonly at: number; readonly wide: number; readonly window: Window } | undefined;
  /** It has gone somewhere since then, so it's no press. */
  private isPull = false;
  constructor(reach: Reach) {
    this.reach = reach;
  }
  /** Whether fingers are down. One of them only points, as a mouse does. */
  get isBusy(): boolean {
    return (
      this.isPull &&
      [...this.fingers.values()].some(({ isMouse }) => isMouse || this.fingers.size > 1)
    );
  }
  /** Says whether it was for the chart. */
  hear(heard: Exclude<Heard, { does: "point" | "told" }>): boolean {
    if (heard.does === "key") {
      return this.key(heard);
    }
    if (heard.does === "wheel") {
      this.look(heard.at, Math.exp(heard.by * WHEEL));
      return true;
    }
    this.finger(heard);
    return true;
  }

  // --- time

  private to(view: Partial<View>): boolean {
    this.reach.change({ ...this.reach.view(), ...view });
    return true;
  }
  /** Looks closer at what is at this point, or at the plane. */
  private look(at: Point | undefined, by: number): boolean {
    const { reach } = this;
    const around = (at && reach.momentAt(at)) ?? reach.view().at ?? reach.window()[1];
    const least = LEAST * reach.step();
    return this.to({ window: closer(reach.window(), reach.all(), around, by, least) });
  }
  /** Goes along the time, by so many seconds. */
  private along(by: number): boolean {
    const [from, to] = this.reach.window();
    return this.to({ window: within([from + by, to + by], this.reach.all()) });
  }
  /** The plane goes to another moment, and what one sees goes along. */
  private read(by: number): boolean {
    const { reach } = this;
    const [first, last] = reach.all();
    const [from, to] = reach.window();
    const step = reach.step();
    const start = reach.view().at;
    const next =
      first + Math.round(((start ?? to) - first) / step) * step + (start === undefined ? 0 : by);
    const at = Math.min(last, Math.max(first, next));
    const shift = at < from ? at - from : at > to ? at - to : 0;
    return this.to({
      at,
      ...(shift !== 0 && { window: within([from + shift, to + shift], [first, last]) }),
    });
  }

  // --- keys

  private key({ key, isShift, isAlt }: Extract<Heard, { does: "key" }>): boolean {
    const { reach } = this;
    const step = reach.step();
    // With Shift, it's the next larger thing that a clock or a calendar has.
    const far = step < HOUR ? HOUR : step < DAY ? DAY : 7 * DAY;
    const [from, to] = reach.window();
    const sideways = (way: 1 | -1): boolean =>
      isAlt ? this.along((way * (to - from)) / 8) : this.read(way * (isShift ? far : step));
    const keys: Record<string, () => boolean> = {
      ArrowLeft: () => sideways(-1),
      ArrowRight: () => sideways(1),
      ArrowUp: () => this.choose(1),
      ArrowDown: () => this.choose(-1),
      Enter: () => {
        const { chosen } = reach.view();
        return chosen !== undefined && reach.open(chosen);
      },
      "+": () => this.look(undefined, CLOSER),
      "=": () => this.look(undefined, CLOSER),
      "-": () => this.look(undefined, 1 / CLOSER),
      f: () => this.to({ isFront: !reach.isFront() }),
      F: () => this.to({ isFront: !reach.isFront() }),
      Escape: () =>
        reach.view().chosen === undefined ? reach.back() : this.to({ chosen: undefined }),
    };
    return keys[key]?.() ?? false;
  }
  /** The next lane behind this one, or before it. */
  private choose(by: 1 | -1): boolean {
    const lanes = this.reach.lanes();
    const { chosen } = this.reach.view();
    const at = chosen === undefined ? -1 : lanes.indexOf(chosen);
    const next = at < 0 ? (by > 0 ? 0 : lanes.length - 1) : at + by;
    return this.to({ chosen: lanes[Math.min(lanes.length - 1, Math.max(0, next))] });
  }
  /** The first press on a lane chooses it, and the second one goes into it. */
  press(id: Id | undefined): boolean {
    const isAgain = id !== undefined && this.reach.view().chosen === id;
    return (isAgain && this.reach.open(id)) || this.to({ chosen: isAgain ? undefined : id });
  }

  // --- fingers

  private finger({ does, at, id, isMouse }: Pressed): void {
    const { fingers } = this;
    const own = fingers.get(id);
    if (does === "down") {
      fingers.set(id, { from: at, at, isMouse });
      this.isPull = fingers.size > 1;
      this.hold();
    } else if (own && does === "move") {
      own.at = at;
      const [x, y] = own.from;
      this.isPull ||= Math.hypot(at[0] - x, at[1] - y) > (isMouse ? STILL : STILL_FINGER);
      this.pull();
    } else if (own) {
      fingers.delete(id);
      if (does === "up" && !this.isPull && fingers.size === 0) {
        this.press(this.reach.laneAt(at));
      }
      this.hold();
    }
  }
  /** Where all fingers are together, and how far from each other. */
  private grip(): readonly [at: Point, wide: number] {
    const all = [...this.fingers.values()].map(({ at }) => at);
    const middle = (way: 0 | 1): number => all.reduce((sum, at) => sum + at[way], 0) / all.length;
    const xs = all.map(([x]) => x);
    return [[middle(0), middle(1)], Math.max(...xs) - Math.min(...xs)];
  }
  /** From here on, whatever is below the hand goes along with it. */
  private hold(): void {
    this.held = undefined;
    if (this.fingers.size > 0) {
      const [at, wide] = this.grip();
      const moment = this.reach.momentAt(at);
      this.held =
        moment === undefined ? undefined : { at: moment, wide, window: this.reach.window() };
    }
  }
  private pull(): void {
    const { held, reach } = this;
    if (!held || !this.isBusy) {
      return;
    }
    const [at, wide] = this.grip();
    if (wide > 0 && held.wide > 0) {
      // Both fingers come together or go apart. The time between them stays between them.
      const window = closer(
        held.window,
        reach.all(),
        held.at,
        held.wide / wide,
        LEAST * reach.step(),
      );
      this.to({ window });
    }
    const now = reach.momentAt(at);
    if (now !== undefined && now !== held.at) {
      this.along(held.at - now);
    }
  }
}
