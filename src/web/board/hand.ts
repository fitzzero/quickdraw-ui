// Hands on the board: a mouse, a pen or fingers. There are no tools. Pulling draws in free room, and carries
// whatever can be seen. Two fingers always push the board and zoom, and never leave anything behind.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { edgesAt, FINGER, MOUSE, targetAt } from "#web/board/aim";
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
  /** Where the hand is now, until a picture has shown it. */
  private next: Point | undefined;
  private clicked = { path: "", when: 0 };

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
  }
  private pointOf({ clientX, clientY }: MouseEvent): Point {
    const { left, top } = this.canvas.getBoundingClientRect();
    return [clientX - left, clientY - top];
  }
  /** Once for each picture: whatever the hand does, it's here now. */
  step(): void {
    const { surface, next } = this;
    if (surface.act && next) {
      surface.act.move(surface.pointAt(next));
      this.next = undefined;
    }
  }
  /** Nothing comes of what the hand was about to do. */
  cancel(): void {
    clearTimeout(this.press?.timer);
    this.press = undefined;
    this.begin(undefined);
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
    const target = targetAt(surface, at, reach, desk.measure());
    const edges = desk.canDraw ? edgesAt(surface, at, reach) : [];
    const timer = window.setTimeout(() => this.hold(), reach.patience);
    this.press = { at, reach, target, edges, timer, isHeld: false };
  }
  /** The hand has waited without moving. That lifts a box with others in it, wherever it is on it. */
  private hold(): void {
    const { press, surface, desk } = this;
    if (!press || surface.act || !desk.canDraw) {
      return;
    }
    const { target, reach, at } = press;
    if (!target) {
      press.isHeld = true;
      navigator.vibrate?.(8);
    } else if (target.path.includes(".")) {
      this.begin(lift(surface, target, surface.pointAt(at), reach.slack));
      this.next = at;
      navigator.vibrate?.(8);
    }
  }

  private move(event: PointerEvent): void {
    const { fingers, press, surface, zoom } = this;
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
      this.begin(actFor(press, at, surface, this.desk));
    }
    this.next = at;
    surface.ears.wake();
  }
  private hover(at: Point | undefined): void {
    const { surface, desk, canvas } = this;
    if (surface.act) {
      return;
    }
    const target = at && targetAt(surface, at, MOUSE, desk.measure());
    const edges = at && desk.canDraw ? edgesAt(surface, at, MOUSE) : [];
    const free = desk.canDraw ? "crosshair" : "grab";
    canvas.style.cursor = edges.length > 0 ? cursorOf(edges) : target?.isThing ? "grab" : free;
    const hovered = target?.isThing ? target.path : undefined;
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
    clearTimeout(press?.timer);
    this.press = undefined;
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
  private click({ target, reach }: Press, { timeStamp }: PointerEvent): void {
    const { surface, desk, clicked } = this;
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
