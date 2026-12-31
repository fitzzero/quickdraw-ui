// What the others hear of me: where I point, what I have selected, what I'm doing, and from which side I look. It goes out
// a few times a second at most, and only when it's something else than before.
import type { Point, Span } from "#board/rect";
import { FRONT, isSameTurn, type Turn } from "#board/turn";
import type { Hand, Wire } from "#board/wire";
import type { Field } from "#web/board/field";
import { faceOf, pointOn } from "#web/board/lifted";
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
  /** The board itself. Whoever is at the die or at a bar over it points at nothing on the board. */
  private readonly canvas: HTMLElement;
  private readonly signal: AbortSignal;
  /** Where the mouse is, or the one finger that is down, in the window. And from which side one looked when it got there. */
  private at: Point | undefined;
  private side: Turn = FRONT;
  private readonly fingers = new Set<number>();
  private said = "";
  private when = Number.NEGATIVE_INFINITY;
  private soon = 0;
  private again = 0;

  constructor(
    wire: Wire,
    surface: Surface,
    field: Field,
    canvas: HTMLElement,
    signal: AbortSignal,
  ) {
    [this.wire, this.surface] = [wire, surface];
    [this.field, this.canvas, this.signal] = [field, canvas, signal];
    for (const name of ["down", "move", "up", "cancel", "leave"] as const) {
      canvas.addEventListener(`pointer${name}`, (event) => this.follow(name, event), {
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
    this.side = this.surface.angle.goal;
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
    // Once the board has turned, something else is below a mouse that nobody has moved since.
    const at = isSameTurn(this.side, angle.goal) ? this.at : undefined;
    return {
      ...(at && this.pointedAt(at)),
      ...(box !== undefined && { box }),
      does,
      ...(draft && { draft: draft.map(round) as [number, number, number, number] }),
      ...(lines.length > 0 && { lines: lines.map(rounded) }),
      // Where a turn is going to end. So whoever follows gets there as quickly.
      ...(angle.isAside && { turn: [round(angle.goal[0]), round(angle.goal[1])] }),
    };
  }
  /** The point where the mouse is, and on what that is. */
  private pointedAt([x, y]: Point): Pick<Hand, "at" | "on"> {
    const { surface } = this;
    const { hovered, isByName, sign, turning, camera } = surface;
    const { left, top } = this.canvas.getBoundingClientRect();
    // The word for a state stands on the edge of its box, and a sign does, too. But that of a page lies on the board.
    const state = turning?.path.includes(".") ? turning.path : undefined;
    const at: Point = [x - left, y - top];
    const inside = isByName ? undefined : hovered;
    const box = inside ?? sign ?? state;
    // From the side, a box is higher than the board. The others see the point where the mouse is on it, wherever they look from.
    const [onX, onY] =
      inside === undefined
        ? surface.pointAt(at, faceOf(surface, box))
        : pointOn(surface, inside, at);
    // At the front, a hand that pulls or makes something hovers over nothing, and can still be on a page.
    const isKnown = camera !== undefined || (hovered ?? sign ?? turning) !== undefined;
    // Sentences and arrows lie on the board.
    const on = box !== undefined && surface.has(box) ? box : "";
    return { at: [round(onX), round(onY)], ...(isKnown && { on }) };
  }
  /** This page goes. That's the last thing that the others hear of it. */
  close(): void {
    clearTimeout(this.soon);
    clearTimeout(this.again);
    this.wire.hand({});
  }
}
