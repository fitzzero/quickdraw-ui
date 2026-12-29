// Hands on the board: a mouse, a pen or fingers. What they do follows the chosen tool. Two fingers always push the board
// and zoom, and never leave anything behind.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { endAt, FINGER, isFull, MOUSE } from "#web/board/aim";
import { Clicks } from "#web/board/clicks";
import { cursorFor, hoveredBy, pulled, push } from "#web/board/does";
import { find } from "#web/board/find";
import { isPlan, planFor } from "#web/board/make";
import type { Desk, Press } from "#web/board/press";
import type { Surface } from "#web/board/surface";
import { Zoom } from "#web/board/zoom";

/** So many milliseconds a finger rests before it asks for something. */
const RESTS = 500;
/**
 * And so many pictures more. A page that was busy hasn't heard yet that the finger has long gone on, and a browser only says so
 * with one of its next pictures. After two of them, 3 of 112 fingers in Chrome still got the menu, and after three none did.
 */
const LATE = 3;
const after = (pictures: number, then: () => void): void =>
  pictures === 0 ? then() : void requestAnimationFrame(() => after(pictures - 1, then));
const farFrom = ([x, y]: Point, [toX, toY]: Point): number => Math.hypot(toX - x, toY - y);

export class Hand {
  private readonly canvas: HTMLElement;
  private readonly surface: Surface;
  private readonly desk: Desk;
  private readonly zoom: Zoom;
  private readonly clicks: Clicks;
  private readonly fingers = new Map<number, Point>();
  private press: Press | undefined;
  /** Where the hand is now, until a picture has shown it. And where it was in the last one. */
  private next: Point | undefined;
  private at: Point = [0, 0];
  /** Where a mouse is over the board that holds down nothing. */
  private mouse: Point | undefined;
  /** An arrow has its first end, and waits for a click on the other one. */
  private isHalf = false;
  /** What the hand was doing when somebody held the key that pushes the board. */
  private paused: Act | undefined;
  /** Where the right button went down. When it goes up right there, somebody asks for the menu. */
  private asked: Point | undefined;
  /** The press of a finger that hasn't gone anywhere since. After a while it rests, and asks for that as well. */
  private resting: Press | undefined;
  /** Somebody has read that two fingers push the board. */
  private isTold = false;
  /** In the last picture, somebody looked from the side. */
  private wasAside = false;

  constructor(canvas: HTMLElement, surface: Surface, desk: Desk, signal: AbortSignal) {
    [this.canvas, this.surface, this.desk] = [canvas, surface, desk];
    this.zoom = new Zoom(surface);
    this.clicks = new Clicks(surface, desk);
    const on = <K extends keyof HTMLElementEventMap>(
      name: K,
      then: (event: HTMLElementEventMap[K]) => void,
      isPassive = true,
    ): void => canvas.addEventListener(name, then, { signal, passive: isPassive });
    on("pointerdown", (event) => this.down(event));
    on("pointermove", (event) => this.move(event));
    on("pointerup", (event) => this.up(event));
    on("pointercancel", (event) => this.leave(event));
    on("lostpointercapture", (event) => this.fingers.has(event.pointerId) && this.leave(event));
    on("pointerleave", () => this.hover(undefined));
    on(
      "contextmenu",
      (event) => {
        event.preventDefault();
        if (event.ctrlKey && this.press) {
          // On a Mac, that's the right button, and the hand is still down.
          this.menu(this.press);
        }
      },
      false,
    );
    for (const name of ["mouseup", "auxclick"] as const) {
      // On Linux, the middle button also pastes the words that somebody has marked last. Here it only pushes the board.
      on(name, (event) => event.button === 1 && event.preventDefault(), false);
    }
    // The browser would make up a press of a mouse after a finger. And a quick pull would roll on for it, and swallow the
    // next press on a button.
    on("touchstart", (event) => event.preventDefault(), false);
    on(
      "wheel",
      (event) => {
        event.preventDefault();
        const at = this.pointOf(event);
        this.zoom.wheel(event, at);
        // Something else is below the mouse now.
        this.next = surface.showing && at;
      },
      false,
    );
    for (const name of ["gesturestart", "gesturechange", "gestureend"]) {
      canvas.addEventListener(name, (event) => this.gesture(event), { signal });
    }
    window.addEventListener("blur", () => this.blur(), { signal });
    signal.addEventListener("abort", () => this.clicks.offer.forget());
  }
  private blur(): void {
    if (this.fingers.size > 0) {
      this.fingers.clear();
      this.surface.isHeld = false;
      this.zoom.end();
      this.cancel();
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
    const { surface } = this;
    const isAside = surface.camera !== undefined;
    if (isAside !== this.wasAside) {
      // The same spot is about something else now.
      this.wasAside = isAside;
      this.hover(this.mouse);
    }
    const { next } = this;
    const { showing } = surface;
    if (showing && (next || showing.isBusy)) {
      this.at = next ?? this.at;
      this.next = undefined;
      surface.hand = surface.act && this.at;
      showing.move(surface.pointAt(this.at));
    }
  }
  /** Nothing comes of what the hand was about to do. Says whether there was anything. */
  cancel(): boolean {
    const { act } = this.surface;
    act?.leave?.();
    [this.press, this.isHalf, this.paused, this.asked] = [undefined, false, undefined, undefined];
    this.resting = undefined;
    this.begin(undefined);
    return act !== undefined;
  }
  /** Another tool is chosen. What the mouse would do where it is can be something else now. */
  turn(): void {
    if (this.isHalf) {
      this.cancel();
    }
    this.hover(this.mouse);
  }
  /** As long as somebody holds the key for that, a hand pushes the board, also in the middle of something else. */
  push(isDown: boolean): void {
    const { surface, paused, fingers } = this;
    const { act } = surface;
    const at = this.next ?? this.at;
    if (isDown && act && fingers.size === 1 && !act.isLooking) {
      this.paused = act;
      surface.act = push(surface, at);
    } else if (!isDown && paused) {
      [surface.act, this.paused, this.next] = [paused, undefined, at];
    }
    surface.tools.push(isDown);
  }
  private begin(act: Act | undefined): void {
    const { surface, canvas } = this;
    // Whatever moves the view by hand ends its flight.
    surface.goal = act?.isLooking ? undefined : surface.goal;
    this.clicks.offer.forget();
    [surface.act, surface.plan, surface.hand] = [act, undefined, undefined];
    [surface.hovered, surface.turning, surface.sign] = [undefined, undefined, undefined];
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
    surface.isHeld = true;
    this.mouse = undefined;
    if (fingers.size === 1 && this.clicks.isTooMany(at, event.timeStamp)) {
      return;
    }
    if (!surface.playing) {
      // Whoever walks through the drawing goes on meanwhile, without a stop in between. There, only a pull takes the view.
      surface.goal = undefined;
    }
    if (!surface.tools.isLooking) {
      // Whoever makes something is at the front with that, also when they are quicker than the board.
      surface.angle.arrive();
    }
    if (fingers.size > 1) {
      this.cancel();
      surface.goal = undefined;
      this.zoom.start([...fingers.values()]);
    } else if (event.button > 0 && !surface.playing) {
      // Another button of the mouse pushes the board, whatever tool it is.
      this.cancel();
      this.begin(push(surface, at));
      this.asked = event.button === 2 ? at : undefined;
    } else {
      this.at = at;
      this.press = this.find(at, this.reachOf(event), event.shiftKey);
      this.rest(this.press);
    }
  }
  /** Only a finger does that, and only one that would select something. */
  private rest(press: Press): void {
    if (press.reach === FINGER && press.tool.does === "select") {
      this.resting = press;
      const ask = (): void => {
        if (this.resting === press) {
          this.menu(press);
        }
      };
      window.setTimeout(() => this.resting === press && after(LATE, ask), RESTS);
    }
  }
  /** The hand asks what one can do there. That was all of it, and one can let go now. */
  private menu(press: Press): void {
    const { surface, desk } = this;
    if (!surface.act && !surface.playing) {
      [this.press, surface.isHeld] = [undefined, false];
      desk.menu(press);
    }
  }
  /** How far this hand reaches. The dot that an arrow comes out of is as large as it needs that. */
  private reachOf({ pointerType }: PointerEvent): typeof MOUSE {
    const reach = pointerType === "touch" ? FINGER : MOUSE;
    this.surface.dot = reach.dot;
    return reach;
  }

  private move(event: PointerEvent): void {
    const { fingers, press, surface, zoom, desk } = this;
    const at = this.pointOf(event);
    if (!fingers.has(event.pointerId)) {
      const { mouse } = this;
      // Some browsers say so once more when something else has moved near a mouse at rest.
      if (at[0] !== mouse?.[0] || at[1] !== mouse[1]) {
        this.hover(this.reachOf(event) === MOUSE ? at : undefined, event.shiftKey);
      }
      return;
    }
    fingers.set(event.pointerId, at);
    if (zoom.isPinching) {
      zoom.move([...fingers.values()]);
      return;
    }
    const isFar = press && farFrom(at, press.at) > press.reach.still;
    if (isFar) {
      this.resting = undefined;
    }
    if (press && !surface.act && isFar) {
      const act = pulled(press, at, surface, desk, () => this.pathAt(press));
      if (act) {
        this.begin(act);
        this.tell(press, act);
      }
    }
    this.next = at;
    surface.ears.wake();
  }
  /** On a phone, one page fills the window. Then nobody finds out alone how to push the board. */
  private tell({ reach, target }: Press, act: Act): void {
    const { surface, desk } = this;
    const isFree = act.isLooking || !target || !isFull(surface, target.sheet);
    if (!this.isTold && reach === FINGER && !isFree) {
      this.isTold = true;
      desk.say("Two fingers push the board.");
    }
  }
  /** Which box is below the hand now, for an arrow that ends there. */
  private pathAt({ reach }: Press): string | undefined {
    const at = this.next ?? this.at;
    return endAt(this.surface, at, this.find(at, reach).target);
  }
  /** What a hand would take here. With Shift, that's one more. */
  private find(at: Point, reach: typeof MOUSE, isShift = false): Press {
    return find(at, reach, this.surface, this.desk, isShift);
  }
  /** The mouse says what a press would do here. */
  private hover(at: Point | undefined, isShift = false): void {
    const { surface, canvas } = this;
    this.mouse = at;
    if (surface.act) {
      this.next = this.isHalf ? (at ?? this.next) : this.next;
      surface.ears.wake();
      return;
    }
    const press = at && this.find(at, MOUSE, isShift);
    canvas.style.cursor = press ? cursorFor(press, surface) : "";
    this.clicks.offer.show(press?.rule);
    this.plan(press);
    // Beside the pages one still looks at the last one: its arrows go through there, and a hand can take them.
    const hovered = press && hoveredBy(press, surface);
    surface.hover(hovered, press?.target?.sheet.name, press?.state, press?.sign);
    surface.library?.hover(press?.look);
  }
  private plan(press: Press | undefined): void {
    const { surface, desk } = this;
    const { plan } = surface;
    if (surface.camera || (plan !== undefined && !isPlan(plan))) {
      // Nobody makes anything from there, or while a preview is shown.
      return;
    }
    const isStill = press && isPlan(plan) && plan.isOn(press.target?.sheet);
    if (!isStill) {
      surface.plan = press && planFor(press, surface, desk);
    }
    if (surface.plan || plan) {
      this.next = press?.at;
      surface.ears.wake();
    }
  }

  private up(event: PointerEvent): void {
    const { surface, press, fingers, zoom, asked } = this;
    if (!fingers.delete(event.pointerId)) {
      return;
    }
    surface.isHeld = fingers.size > 0;
    this.resting = undefined;
    if (zoom.isPinching) {
      // The other finger mustn't draw when it goes up a bit later.
      if (fingers.size === 0) {
        zoom.end();
      }
      return;
    }
    [this.press, this.asked] = [undefined, undefined];
    if (asked && farFrom(this.pointOf(event), asked) <= MOUSE.still) {
      this.begin(undefined);
      this.desk.menu(this.find(asked, MOUSE));
      return;
    }
    // Whoever lets go while they push the board in the middle of something is done with that as well.
    const act = this.paused ?? surface.act;
    if (act) {
      [surface.act, this.paused, this.isHalf, this.next] = [
        act,
        undefined,
        false,
        this.pointOf(event),
      ];
      this.step();
      this.begin(undefined);
      act.end();
    } else if (press && !(surface.playing && event.button > 0)) {
      const half = this.clicks.click(press, event.timeStamp, () => this.pathAt(press));
      if (half) {
        this.begin(half);
        [this.isHalf, this.next] = [true, press.at];
      }
    }
  }
  private leave(event: PointerEvent): void {
    const { surface, fingers, zoom } = this;
    fingers.delete(event.pointerId);
    surface.isHeld = fingers.size > 0;
    if (!surface.isHeld) {
      zoom.end();
    }
    this.cancel();
  }
}
