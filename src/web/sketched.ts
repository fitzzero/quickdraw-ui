// The sketches on a page: what code draws into its boxes, and behind it. Somebody who looks after them comes along with the
// first one, so a page without any only has these few lines. While the engine draws the page, a sketch is a list of shapes.
// Otherwise it's an SVG in its box.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Program } from "#engine/shader";
import type { Point } from "#engine/shape";
import {
  type Heard,
  type Moment,
  type OwnSketch,
  type Sketch,
  type Sketches,
  sketchOf,
} from "#engine/sketch";
import { Behind } from "#web/behind";
import { listenTo, listenToKeys } from "#web/fingers";
import { dropFrames, rectOn, type Told, writeFrames } from "#web/frames";
import { goTo, listenToWords, tellIn, thingIn } from "#web/telling";
import type { Change, Spot, Twin } from "#web/twin";

/** The page that they are on. While the first one is still being written, it has no twin yet. */
export interface Host {
  readonly twin: Twin;
  /** Brings the page in line with its state, if that has changed. */
  readonly update: () => void;
  /** There has to be another picture, though no box looks different. */
  readonly refresh: () => void;
  /** From here on, the painter needs this as well. */
  readonly light: (program: Program) => void;
}
/** In no smaller steps does a browser count where something is. */
const STEP = 1 / 64;
/** A finger can go beyond the edge of what it has come down on. Then it's at the nearest place that is still inside. */
const within = ([x, y]: Point, wide: number, high: number): Point => [
  Math.max(0, Math.min(x, wide - STEP)),
  Math.max(0, Math.min(y, high - STEP)),
];
/** A timer never rings right with a picture of the screen. So it rings a bit before that. */
const SOON = 8;

export class Sketched {
  /** Whoever looks after them, once there is one. */
  own: Sketches | undefined;
  private readonly host: Host;
  private program: Program | undefined;
  private isBehind = false;
  private readonly behind: Behind;
  /** The one that the mouse is on. */
  private pointed: Spot | undefined;
  /** Every element that code has given a place, and what it was told for that. Who brings them there says so. */
  placed: Told = new Map();
  private isWritten = false;
  /** The boxes whose fingers and keys go to a sketch. */
  private readonly heard = new WeakSet<HTMLElement>();
  private timer = 0;
  /** Until the page is over, somebody can use them. */
  private readonly over = new AbortController();
  constructor(host: Host) {
    this.host = host;
    const { signal } = this.over;
    this.behind = new Behind({
      ...{ signal, twin: () => host.twin },
      hear: (heard) =>
        this.say({ part: host.twin.part, at: 0 }, heard, (name) => this.behind.go(name)),
      told: () => this.own?.toldIn(host.twin.part, 0),
    });
  }

  // --- what code gives

  /** Code has given something to this box, or once more. Says whether that's a sketch. */
  follow(part: Part, cell: Cell, box: HTMLElement): boolean {
    const [{ at }, sketch] = [cell, sketchOf(part, cell)];
    if (sketch) {
      const isOther = this.ownFor(sketch).follow(part, at, sketch);
      if (sketch.isUsed && !this.heard.has(box)) {
        this.heard.add(box);
        const [hear, { signal }] = [(heard: Heard) => this.tell(box, heard), this.over];
        listenTo(box, hear, signal);
        listenToKeys(box, hear, signal);
        listenToWords(box, hear, signal);
      }
      if (isOther) {
        this.renew();
      }
      this.wake();
    }
    if (sketch ?? this.own) {
      tellIn(box, sketch?.table?.(), () => this.own?.toldIn(part, at));
    }
    return sketch !== undefined;
  }
  /** Somebody does something with the one in this box. */
  private tell(box: HTMLElement, heard: Heard): boolean {
    const spot = this.host.twin.boxAt(box);
    return spot !== undefined && this.say(spot, heard, (name) => goTo(box, name));
  }
  /** `go` brings the focus to one of its words. */
  private say({ part, at }: Spot, heard: Heard, go: (name: string | undefined) => void): boolean {
    const isFor = this.own?.hear(part, at, heard) === true;
    if (isFor) {
      // What a press has changed is on the page before the event is over.
      this.host.update();
      this.renew();
    }
    if (isFor && heard.does === "key") {
      go(this.own?.toldIn(part, at));
    }
    return isFor;
  }
  private ownFor({ kit }: OwnSketch): Sketches {
    if (!this.own) {
      this.own = kit.newSketches({
        page: () => (this.host as Partial<Host>).twin?.part,
        rowWith: (part, at, id) => {
          const list = this.host.twin.listAt(part, at);
          return list?.there.get(list.numberOf(id));
        },
        report: (error) => reportError(error),
        refresh: () => this.renew(),
        rectIn: (part, at) => rectOn(this.host.twin, part, at),
      });
      this.program = kit.program;
      this.host.light(this.program);
    }
    return this.own;
  }
  /** What lies behind the page from here on. When that begins or ends, the page itself looks different. */
  lie(given: Sketch | undefined, change?: Change): void {
    const behind = given as OwnSketch | undefined;
    if (this.isBehind !== (behind !== undefined)) {
      this.isBehind = behind !== undefined;
      change?.parts.add(this.host.twin.part);
    }
    const own = behind ? this.ownFor(behind) : this.own;
    if (own) {
      const isOther = own.lie(behind);
      this.behind.lie(behind);
      if (change) {
        this.stand();
      }
      if (isOther) {
        this.renew();
      }
    }
  }
  /** What lies behind the page right now, for whoever watches it. */
  get lies(): OwnSketch | undefined {
    return this.behind.sketch;
  }
  /** The page is there, and what lies behind it gets its element in there. `at` says where somebody was on it before. */
  stand(at?: { readonly behind?: unknown } | "start"): void {
    if (this.own) {
      this.behind.stand();
      if (typeof at === "object" && at.behind !== undefined) {
        this.own.goTo(at.behind);
      }
    }
  }
  /** Where the focus belongs in one of them: at the thing that somebody was at with the keys, or at all of it. */
  entryIn({ part, at }: Spot): Element | undefined {
    const { twin } = this.host;
    const isBehind = part === twin.part && at === 0;
    const box = isBehind ? this.behind.group : twin.elementAt(part, at);
    return box && (thingIn(box, this.own?.toldIn(part, at)) ?? box);
  }
  /** All of them are drawn anew. */
  readonly redraw = (): void => {
    if (this.own) {
      this.own.redraw();
      this.renew();
    }
  };
  /** A new painter draws the page. */
  begin(light: Host["light"]): void {
    if (this.program) {
      light(this.program);
    }
  }
  /** One of them looks different by now. The engine asks each of them when it wants a picture, and a browser writes them anew. */
  private renew(): void {
    if (this.isWritten) {
      this.host.refresh();
    } else {
      this.wake();
    }
  }
  /** Asks for the next picture as soon as somebody wants one. Until then, nothing runs. */
  private wake(): void {
    clearTimeout(this.timer);
    const after = this.own?.wait(performance.now()) ?? Number.POSITIVE_INFINITY;
    if (after < SOON) {
      this.host.refresh();
    } else if (after < Number.POSITIVE_INFINITY) {
      this.timer = window.setTimeout(this.host.refresh, after - SOON);
    }
  }
  /** Whether code draws into this box, or behind the page whose box it is. */
  isIn(part: Part, cell: Cell): boolean {
    return this.own?.sketchIn(part, cell) !== undefined;
  }

  // --- in the HTML

  /**
   * The page is as it should be. `isDrawn` says that the engine draws it, `isFlat` that nothing shows any depth, and `isPaper` that
   * it goes onto paper right now.
   */
  show(isDrawn: boolean, time: number, isFlat: boolean, isPaper = false): void {
    const [{ twin }, { own }] = [this.host, this];
    if (!own) {
      return;
    }
    if (!isDrawn) {
      own.begin();
      // Nothing moves by itself here.
      const now: Moment = { paper: twin.page.skin.paper, time, isCalm: true, isFlat };
      this.placed = writeFrames(twin, own, { now, isPlaced: !isPaper }, this.placed);
      this.isWritten = true;
    } else if (this.isWritten) {
      this.isWritten = false;
      dropFrames(twin, this.placed);
    }
    this.wake();
  }

  // --- hands

  /** The mouse is here now, or a finger. Without anything, both are gone. */
  point(event?: PointerEvent): void {
    if (!this.own) {
      return;
    }
    const [next, at] = (event && (this.under(event) ?? this.stillIn(event))) ?? [];
    const { pointed } = this;
    if (pointed && (pointed.part !== next?.part || pointed.at !== next.at)) {
      this.hear(pointed, undefined);
    }
    this.pointed = next;
    if (next) {
      this.hear(next, at);
    }
  }
  private hear({ part, at }: Spot, point: Point | undefined): void {
    if (this.own?.hear(part, at, { does: "point", at: point })) {
      this.renew();
    }
  }
  /**
   * The name of a line belongs to its chart. So while the mouse is on that, it's still in there. Otherwise the chart would go
   * back to its place, and take the name away from below the mouse.
   */
  private stillIn({ target, clientX, clientY }: PointerEvent): readonly [Spot, Point] | undefined {
    const { twin } = this.host;
    for (let one = target instanceof Element ? target : null; one; one = one.parentElement) {
      const home = one instanceof HTMLElement && this.placed.has(one) && this.homeOf(one);
      if (home) {
        const { left, top } = twin.elementAt(home.part, home.at).getBoundingClientRect();
        return [home, [(clientX - left) / twin.zoom, (clientY - top) / twin.zoom]];
      }
    }
    return undefined;
  }
  /** Which sketch has given this one its place. */
  private homeOf(placed: HTMLElement): Spot | undefined {
    const { twin } = this.host;
    const own = twin.boxAt(placed);
    const list = own?.at === 0 ? twin.homeOf(own.part) : undefined;
    const { part, at } = list ?? own ?? {};
    if (!part || at === undefined) {
      return undefined;
    }
    const id = list && own && twin.listAt(part, at)?.idOf(own.part);
    const seat = this.own?.seatOf(part, at, id);
    return seat ? { part, at: seat.by } : undefined;
  }
  /** On which of them that is, and where in it. */
  private under(event: PointerEvent): readonly [Spot, Point] | undefined {
    const { twin } = this.host;
    const { target } = event;
    if (!(target instanceof HTMLElement)) {
      return undefined;
    }
    const { part, at = 0 } = twin.boxAt(target.closest("[data-picture]")) ?? {};
    const cell = part?.list.cells[at];
    if (part && cell && sketchOf(part, cell)) {
      // It counts from the edge of what the mouse is on, also when that leans. That can stand a step further in.
      const box = twin.elementAt(part, at);
      const [left, top] = box === target ? [0, 0] : [target.offsetLeft, target.offsetTop];
      const [x, y] = [event.offsetX + target.clientLeft, event.offsetY + target.clientTop];
      return [{ part, at }, within([x + left, y + top], box.offsetWidth, box.offsetHeight)];
    }
    if (!this.isBehind || this.behind.isCovered(target)) {
      return undefined;
    }
    const { width, height } = twin.root.getBoundingClientRect();
    const place = this.behind.placeOf(event);
    return [{ part: twin.part, at: 0 }, within(place, width / twin.zoom, height / twin.zoom)];
  }

  close(): void {
    this.over.abort();
    this.show(false, performance.now(), true);
    clearTimeout(this.timer);
  }
}
