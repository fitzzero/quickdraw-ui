// The sketches on a page: what code draws into its boxes, and behind it. Somebody who looks after them comes along with the
// first one, so a page without any only has these few lines. While the engine draws the page, a sketch is a list of shapes.
// Otherwise it's an SVG in its box.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import { hasBox } from "#engine/part";
import type { Program } from "#engine/shader";
import type { Point } from "#engine/shape";
import { type Heard, type Moment, type Sketch, type Sketches, sketchOf } from "#engine/sketch";
import { frameOf, isApart, tableHtml, TOLD } from "#twin/html";
import { listenTo } from "#web/fingers";
import { setAll } from "#web/rows";
import type { Change, Spot, Twin } from "#web/twin";

/** The page that they are on. */
export interface Host {
  readonly twin: Twin;
  /** There has to be another picture, though no box looks different. */
  readonly refresh: () => void;
  /** From here on, the painter needs this as well. */
  readonly light: (program: Program) => void;
}
/** A timer never rings right with a picture of the screen. So it rings a bit before that. */
const SOON = 8;
/** What stands in a box while the browser draws the page. */
const FRAMES = ".qd-sketch";
/** What somebody can use, and what lies over a whole page. */
const USED = "button,a,input,textarea,dialog,[data-press]";

export class Sketched {
  /** Whoever looks after them, once there is one. */
  own: Sketches | undefined;
  private readonly host: Host;
  private program: Program | undefined;
  private isBehind = false;
  /** The one that the mouse is on. */
  private pointed: Spot | undefined;
  /** Every element that code has given a place. Who brings them there says so. */
  placed: Pick<ReadonlyMap<Element, unknown>, "has"> = new Map();
  private isWritten = false;
  /** The boxes whose fingers and keys go to a sketch. */
  private readonly heard = new WeakSet<HTMLElement>();
  private timer = 0;
  constructor(host: Host) {
    this.host = host;
  }

  // --- what code gives

  /** Code has given this to a box, or once more. Without anything, that box has no sketch any more. */
  follow(part: Part, at: number, sketch: Sketch | undefined, box: HTMLElement): void {
    if (sketch) {
      const isOther = this.ownFor(sketch).follow(part, at, sketch);
      if (sketch.isUsed && !this.heard.has(box)) {
        this.heard.add(box);
        listenTo(box, (heard) => this.tell(box, heard));
      }
      if (isOther) {
        this.renew();
      }
      this.wake();
    }
    if (sketch ?? this.own) {
      tellIn(box, sketch?.table?.());
    }
  }
  /** Somebody does something with the one in this box. */
  private tell(box: HTMLElement, heard: Heard): boolean {
    const { part, at = 0 } = this.host.twin.boxAt(box) ?? {};
    const isFor = part !== undefined && this.own?.hear(part, at, heard) === true;
    if (isFor) {
      this.renew();
    }
    return isFor;
  }
  private ownFor({ kit }: Sketch): Sketches {
    if (!this.own) {
      this.own = kit.newSketches({
        page: () => this.host.twin.part,
        rowWith: (part, at, id) => {
          const list = this.host.twin.listAt(part, at);
          return list?.there.get(list.numberOf(id));
        },
        report: (error) => reportError(error),
        refresh: () => this.renew(),
      });
      this.program = kit.program;
      this.host.light(this.program);
    }
    return this.own;
  }
  /** What lies behind the page from here on. When that begins or ends, the page itself looks different. */
  lie(behind: Sketch | undefined, change?: Change): void {
    if (this.isBehind !== (behind !== undefined)) {
      this.isBehind = behind !== undefined;
      change?.parts.add(this.host.twin.part);
    }
    if (behind ?? this.own) {
      (behind ? this.ownFor(behind) : this.own)?.lie(behind);
      this.wake();
    }
  }
  /** All of them are drawn anew. */
  readonly redraw = (): void => {
    this.own?.redraw();
    this.wake();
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

  /** The page is as it should be. `isDrawn` says that the engine draws it. */
  show(isDrawn: boolean, time: number): void {
    if (!this.own) {
      return;
    }
    if (!isDrawn) {
      this.own.begin();
      // Nothing moves by itself here.
      this.write({ paper: this.host.twin.page.skin.paper, time, isCalm: true });
    } else if (this.isWritten) {
      this.isWritten = false;
      for (const frame of this.host.twin.root.querySelectorAll(FRAMES)) {
        frame.remove();
      }
    }
    this.wake();
  }
  private write(now: Moment): void {
    const { twin } = this.host;
    this.isWritten = true;
    const left = new Set(twin.root.querySelectorAll(FRAMES));
    const boxes = [twin.elementAt(twin.part, 0), ...twin.root.querySelectorAll("[data-picture]")];
    // All of them are measured first, or the browser would lay out the page again for each one.
    const all = boxes.map((box) => [box, box.getBoundingClientRect()] as const);
    for (const [box, { width, height }] of all) {
      const { part, at = 0 } = twin.boxAt(box) ?? {};
      const size = { wide: width / twin.zoom, high: height / twin.zoom };
      const html =
        part && width * height > 0 ? this.own?.htmlIn(part, at, { ...size, ...now }) : undefined;
      if (part && html !== undefined) {
        const isBehind = at === 0 && part === twin.part;
        left.delete(frameIn(box, html, isBehind));
        if (isBehind && box instanceof HTMLElement) {
          box.style.isolation = isApart(part, part.list.cells[0] as Cell) ? "isolate" : "";
        }
      }
    }
    for (const frame of left) {
      frame.remove();
    }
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
    const { pointed, placed } = this;
    for (let one = target instanceof Element ? target : null; one; one = one.parentElement) {
      if (pointed && placed.has(one)) {
        const { twin } = this.host;
        const { left, top } = twin.elementAt(pointed.part, pointed.at).getBoundingClientRect();
        return [pointed, [(clientX - left) / twin.zoom, (clientY - top) / twin.zoom]];
      }
    }
    return undefined;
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
      const inside =
        twin.elementAt(part, at) === target ? [0, 0] : [target.offsetLeft, target.offsetTop];
      const [x = 0, y = 0] = [event.offsetX + target.clientLeft, event.offsetY + target.clientTop];
      return [{ part, at }, [x + (inside[0] ?? 0), y + (inside[1] ?? 0)]];
    }
    if (!this.isBehind || this.isCovered(target)) {
      return undefined;
    }
    const { left, top } = twin.root.getBoundingClientRect();
    const place = [(event.clientX - left) / twin.zoom, (event.clientY - top) / twin.zoom] as const;
    return [{ part: twin.part, at: 0 }, place];
  }
  /** Whether something lies here between a hand and what is behind the page: a box that one sees, or that somebody can use. */
  private isCovered(target: Element): boolean {
    const { twin } = this.host;
    const page = twin.elementAt(twin.part, 0);
    for (let box: Element | null = target; box && box !== page; box = box.parentElement) {
      const { part, at = 0 } = twin.boxAt(box) ?? {};
      const cell = part?.list.cells[at];
      if (box.matches(USED) || (part && cell && hasBox(part, cell))) {
        return true;
      }
    }
    return false;
  }

  close(): void {
    clearTimeout(this.timer);
    this.show(false, performance.now());
    clearTimeout(this.timer);
  }
}

/** The frame in a box with this inside. It only changes when that does. */
function frameIn(box: Element, html: string, isBehind: boolean): Element {
  // In a page that a build wrote, there can be one already, and one more for the night.
  const known = isBehind ? box.querySelector(`:scope>${FRAMES}`) : box.querySelector(FRAMES);
  const frame = known ?? document.createElement("div");
  setAll(frame, frameOf(isBehind));
  if (!known) {
    (isBehind ? box : insideOf(box)).append(frame);
  }
  if (known === null || written.get(frame) !== html) {
    frame.innerHTML = html;
    written.set(frame, html);
  }
  return frame;
}
/** Where a box shares the rest, what it shows stands one step further in. */
const insideOf = (box: Element): Element => box.querySelector(":scope>.in") ?? box;
/** What a browser gives back isn't what somebody wrote. */
const written = new WeakMap<Element, string>();
/** Brings the table in a box in line with this, or takes it away. */
function tellIn(box: Element, table: string | undefined): void {
  const known = box.querySelector(`.${TOLD.class}`);
  if (table === undefined) {
    known?.remove();
  } else if (!known) {
    insideOf(box).insertAdjacentHTML("beforeend", tableHtml(table));
  } else if (written.get(known) !== table) {
    known.innerHTML = table;
    written.set(known, table);
  }
}
