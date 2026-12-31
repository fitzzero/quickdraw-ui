// What the others hear of me: where I point, what I have selected, what I'm doing, and from which side I look. It goes out
// a few times a second at most, and only when it's something else than before.
import type { Point, Span } from "#board/rect";
import type { Hand, Wire } from "#board/wire";
import type { Field } from "#web/board/field";
import { faceOf } from "#web/board/lifted";
import type { Surface } from "#web/board/surface";

/** Not more often than that, in milliseconds. */
const OFTEN = 50;
/** A server soon forgets who holds a box, in case that page has gone. So whoever holds one says it again. */
const AGAIN = 2000;
/** To a tenth of a pixel. */
const round = (value: number): number => Math.round(value * 10) / 10;
const rounded = ([x, y, toX, toY, says]: Span): Span => {
  const all = [round(x), round(y), round(toX), round(toY)] as const;
  return says === undefined ? all : [...all, says];
};

export class Teller {
  private readonly wire: Wire;
  private readonly surface: Surface;
  private readonly field: Field;
  private readonly board: HTMLElement;
  private readonly signal: AbortSignal;
  /** Where the mouse is, or the one finger that is down, in the window. */
  private at: Point | undefined;
  private readonly fingers = new Set<number>();
  private said = "";
  private when = Number.NEGATIVE_INFINITY;
  private soon = 0;
  private again = 0;

  constructor(wire: Wire, surface: Surface, field: Field, board: HTMLElement, signal: AbortSignal) {
    [this.wire, this.surface] = [wire, surface];
    [this.field, this.board, this.signal] = [field, board, signal];
    for (const name of ["down", "move", "up", "cancel", "leave"] as const) {
      board.addEventListener(`pointer${name}`, (event) => this.follow(name, event), {
        ...{ signal, passive: true },
      });
    }
  }
  private follow(
    name: "down" | "move" | "up" | "cancel" | "leave",
    { pointerId, pointerType, clientX, clientY }: PointerEvent,
  ): void {
    const { fingers } = this;
    const isTouch = pointerType === "touch";
    if (isTouch && name === "down") {
      fingers.add(pointerId);
    } else if (name !== "move") {
      fingers.delete(pointerId);
    }
    // Two fingers push the board. Nobody points at anything with those.
    const isThere = isTouch ? fingers.size === 1 && fingers.has(pointerId) : name !== "leave";
    this.at = isThere ? [clientX, clientY] : undefined;
    this.stir();
  }

  /** Something can be different now. */
  stir(): void {
    if (this.soon === 0 && !this.signal.aborted) {
      const wait = Math.max(0, this.when + OFTEN - performance.now());
      this.soon = window.setTimeout(() => this.tell(), wait);
    }
  }
  /** The board goes past below a mouse that nobody moves. So that one doesn't point at anything. */
  rest(): void {
    this.at = undefined;
    this.stir();
  }
  /** Somebody hasn't heard it yet, or can have forgotten it. */
  repeat(): void {
    this.said = "";
    this.stir();
  }
  private tell(): void {
    this.soon = 0;
    const hand = this.now;
    const said = JSON.stringify(hand);
    if (said === this.said) {
      return;
    }
    [this.said, this.when] = [said, performance.now()];
    this.wire.hand(hand);
    clearTimeout(this.again);
    if (hand.box !== undefined && (hand.does === "types" || hand.does === "carries")) {
      this.again = window.setTimeout(() => this.repeat(), AGAIN);
    }
  }
  private get now(): Hand {
    const { surface, field } = this;
    const { act, names, angle } = surface;
    // Of several, the others see the first one.
    const picked = names.find((name) => surface.has(name));
    const { does = "looks", box, draft, lines = [] } = act?.tells ?? field.tells ?? { box: picked };
    return {
      ...(this.at && { at: this.pointOf(this.at) }),
      ...(box !== undefined && { box }),
      does,
      ...(draft && { draft: draft.map(round) as [number, number, number, number] }),
      ...(lines.length > 0 && { lines: lines.map(rounded) }),
      // Where a turn is going to end. So whoever follows gets there as quickly.
      ...(angle.isAside && { turn: [round(angle.goal[0]), round(angle.goal[1])] }),
    };
  }
  private pointOf([x, y]: Point): Point {
    const { surface } = this;
    const { left, top } = this.board.getBoundingClientRect();
    // From the side, a box is higher than the board. The others see the point where the mouse is on it, wherever they look from.
    const [onX, onY] = surface.pointAt([x - left, y - top], faceOf(surface, surface.hovered));
    return [round(onX), round(onY)];
  }
  /** This page goes. That's the last thing that the others hear of it. */
  close(): void {
    clearTimeout(this.soon);
    clearTimeout(this.again);
    this.wire.hand({});
  }
}
