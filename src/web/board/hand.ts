// Hands on the board: a mouse, a pen or fingers. There are no tools. Pulling draws in free room, and carries
// whatever can be seen. Two fingers always push the board and zoom, and never leave anything behind.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { edgesAt, FINGER, isFull, MOUSE, noteAt, targetAt } from "#web/board/aim";
import { CarryWords } from "#web/board/carry-words";
import { Pan } from "#web/board/pan";
import { actFor, type Desk, lift, type Press } from "#web/board/press";
import { cursorOf } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";
import { Zoom } from "#web/board/zoom";

/** Two presses in this time on the same box are one to write in it. */
const TWICE = 420;

export class Hand {
  private readonly canvas: HTMLElement;
  private readonly surface: Surface;
  private readonly desk: Desk;
  private readonly zoom: Zoom;
  private readonly fingers = new Map<number, Point>();
  private press: Press | undefined;
  /** Where the hand is now, until a picture has shown it. And where it was in the last one. */
  private next: Point | undefined;
  private at: Point = [0, 0];
  private clicked = { path: "", when: 0 };
  /** Somebody has read that two fingers push the board. */
  private isTold = false;

  constructor(canvas: HTMLElement, surface: Surface, desk: Desk, signal: AbortSignal) {
    [this.canvas, this.surface, this.desk] = [canvas, surface, desk];
    this.zoom = new Zoom(surface);
    const on = <K extends keyof HTMLElementEventMap>(
      name: K,
      then: (event: HTMLElementEventMap[K]) => void,
      isPassive = true,
    ): void => canvas.addEventListener(name, then, { signal, passive: isPassive });
    on("pointerdown", (event) => this.down(event));
    on("pointermove", (event) => this.move(event));
    on("pointerup", (event) => this.up(event));
    on("pointercancel", (event) => this.leave(event));
    on("pointerleave", () => this.hover(undefined));
    on("contextmenu", (event) => event.preventDefault(), false);
    on(
      "wheel",
      (event) => {
        event.preventDefault();
        this.zoom.wheel(event, this.pointOf(event));
      },
      false,
    );
    for (const name of ["gesturestart", "gesturechange", "gestureend"]) {
      canvas.addEventListener(name, (event) => this.gesture(event), { signal });
    }
  }
  /** Only Safari knows these. On a phone they come along with the fingers, and those are enough. */
  private gesture(event: Event): void {
    event.preventDefault();
    const { fingers, zoom } = this;
    if (fingers.size > 0) {
      return;
    }
    if (event.type === "gestureend") {
      zoom.end();
      return;
    }
    const { scale } = event as MouseEvent & { readonly scale: number };
    zoom.gesture(scale, this.pointOf(event as MouseEvent), event.type === "gesturestart");
  }
  private pointOf({ clientX, clientY }: MouseEvent): Point {
    const { left, top } = this.canvas.getBoundingClientRect();
    return [clientX - left, clientY - top];
  }
  /** Once for each picture: whatever the hand does, it's here now. */
  step(): void {
    const { surface, next } = this;
    const { act } = surface;
    if (act && (next || act.isBusy)) {
      this.at = next ?? this.at;
      this.next = undefined;
      act.move(surface.pointAt(this.at));
    }
  }
  /** Nothing comes of what the hand was about to do. */
  cancel(): void {
    this.settle();
    this.begin(undefined);
  }
  /** The press is over, or it has become something. */
  private settle(): void {
    clearTimeout(this.press?.timer);
    this.press = undefined;
    this.desk.wait();
  }
  private begin(act: Act | undefined): void {
    const { surface, canvas } = this;
    surface.act = act;
    surface.hovered = undefined;
    this.next = undefined;
    canvas.style.cursor = act?.cursor ?? "";
    surface.ears.refresh();
    surface.ears.wake();
  }

  private down(event: PointerEvent): void {
    const { surface, desk, canvas, fingers } = this;
    desk.finish();
    canvas.setPointerCapture(event.pointerId);
    const at = this.pointOf(event);
    fingers.set(event.pointerId, at);
    surface.goal = undefined;
    if (fingers.size > 1) {
      this.cancel();
      this.zoom.start([...fingers.values()]);
      return;
    }
    if (event.button > 0) {
      // Another button of the mouse pushes the board, wherever it is.
      this.begin(new Pan(surface, surface.pointAt(at)));
      return;
    }
    const reach = event.pointerType === "touch" ? FINGER : MOUSE;
    const timer = window.setTimeout(() => this.hold(), reach.patience);
    this.press = { ...this.find(at, reach), at, reach, timer, isHeld: false };
    if (reach === FINGER && this.canWait(this.press)) {
      desk.wait(at);
    }
  }
  /** Whether something comes of it when a hand waits here: it draws, or it lifts a box or a page. */
  private canWait({ target, noted, edges }: Press): boolean {
    const isFree = target === undefined && this.surface.sheets.all.length > 0;
    const isIn = target?.isName !== true && target?.path.includes(".") === true;
    const isAny = isFree || isIn || target?.isFar === true;
    return this.desk.canDraw && noted === undefined && edges.length === 0 && isAny;
  }
  /** The hand has waited without moving. That lifts a box with others in it, wherever it is on it. */
  private hold(): void {
    const { press, surface, desk } = this;
    if (!press || surface.act || !this.canWait(press)) {
      return;
    }
    const { target, reach, at } = press;
    navigator.vibrate?.(8);
    if (target && !target.isFar) {
      desk.wait();
      this.begin(lift(surface, target, surface.pointAt(at), reach.slack));
      this.next = at;
    } else {
      press.isHeld = true;
      if (reach === FINGER) {
        desk.wait(at, true);
      }
    }
  }

  private move(event: PointerEvent): void {
    const { fingers, press, surface, zoom, desk } = this;
    const at = this.pointOf(event);
    if (!fingers.has(event.pointerId)) {
      this.hover(event.pointerType === "touch" ? undefined : at);
      return;
    }
    fingers.set(event.pointerId, at);
    if (zoom.isPinching) {
      zoom.move([...fingers.values()]);
      return;
    }
    const isFar = press && Math.hypot(at[0] - press.at[0], at[1] - press.at[1]) > press.reach.still;
    if (press && !surface.act && isFar) {
      clearTimeout(press.timer);
      desk.wait();
      this.begin(this.actFor(press, at));
      this.tell(press);
    }
    this.next = at;
    surface.ears.wake();
  }
  private actFor(press: Press, to: Point): Act {
    const { surface, desk } = this;
    const words = desk.canDraw ? surface.sentences.named(press.noted) : undefined;
    return words
      ? new CarryWords(surface, words, surface.pointAt(press.at))
      : actFor(press, to, surface, desk);
  }
  /** On a phone, one page fills the window. Then nobody finds out alone how to push the board. */
  private tell({ reach, target }: Press): void {
    const { surface, desk } = this;
    if (!this.isTold && reach === FINGER && target && isFull(surface, target.sheet)) {
      this.isTold = true;
      desk.say("Two fingers push the board.");
    }
  }
  /** What a hand would take here. */
  private find(at: Point, reach: typeof MOUSE): Pick<Press, "target" | "noted" | "edges"> {
    const { surface, desk } = this;
    const noted = noteAt(surface, at, reach);
    return noted === undefined
      ? {
          noted,
          target: targetAt(surface, at, reach, desk.measure()),
          edges: desk.canDraw ? edgesAt(surface, at, reach) : [],
        }
      : { noted, target: undefined, edges: [] };
  }
  /** The mouse says what a press would do here. */
  private hover(at: Point | undefined): void {
    const { surface, desk, canvas } = this;
    if (surface.act) {
      return;
    }
    const { target, noted, edges = [] } = at ? this.find(at, MOUSE) : {};
    const hovered = noted ?? (target?.isThing ? target.path : undefined);
    const free = hovered === undefined && desk.canDraw ? "crosshair" : "grab";
    canvas.style.cursor = edges.length > 0 ? cursorOf(edges) : free;
    if (hovered !== surface.hovered) {
      surface.hovered = hovered;
      surface.ears.wake();
    }
  }

  private up(event: PointerEvent): void {
    const { surface, press, fingers, zoom } = this;
    if (!fingers.delete(event.pointerId)) {
      return;
    }
    if (zoom.isPinching) {
      // The other finger mustn't draw when it goes up a bit later.
      if (fingers.size === 0) {
        zoom.end();
      }
      return;
    }
    this.settle();
    const { act } = surface;
    if (act) {
      act.move(surface.pointAt(this.pointOf(event)));
      this.begin(undefined);
      act.end();
    } else if (press) {
      this.click(press, event);
    }
  }
  private leave(event: PointerEvent): void {
    this.fingers.delete(event.pointerId);
    if (this.fingers.size === 0) {
      this.zoom.end();
    }
    this.cancel();
  }
  /** One press selects. The next one on the same box writes in it, and a finger needn't hurry for that. */
  private click({ target, noted, reach }: Press, { timeStamp }: PointerEvent): void {
    const { surface, desk, clicked } = this;
    if (noted !== undefined) {
      const isAgain = noted === surface.noted && desk.canDraw;
      (isAgain ? desk.change : surface.note.bind(surface))(noted);
      return;
    }
    const path = target?.path;
    const isSoon = path === clicked.path && timeStamp - clicked.when < TWICE;
    this.clicked = { path: path ?? "", when: timeStamp };
    const isAgain = path !== undefined && path === surface.picked && (isSoon || reach === FINGER);
    if (isAgain && desk.canDraw) {
      desk.write(path);
    } else {
      surface.pick(path);
    }
  }
}
