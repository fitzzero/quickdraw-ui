// Draws the board, one picture for each frame in which something has changed. In between it does nothing.
import { Card } from "#web/board/card";
import type { Company } from "#web/board/company";
import type { Field } from "#web/board/field";
import { mark, markAside } from "#web/board/marks";
import { type Paint, READABLE } from "#web/board/paint";
import { Painting } from "#web/board/painting";
import { onPaper } from "#web/board/print";
import { PACE, type Surface } from "#web/board/surface";
import { onDensity } from "#web/density";
import { type BoardPainter, newBoardPainter } from "#web/letters/painter";

/** So long after the last step somebody still zooms. */
const REST = 140;
/** So long somebody waits at most for the board to come back. */
const LATEST = 1500;
/** After so long without the graphics card, somebody has to hear about that. */
const GONE_AFTER = 1000;
/** So many times it asks for a place on another canvas, and before each time it waits so much longer. */
const [TRIES, PAUSE] = [5, 250];

/** The walk through the drawing, in each picture: before anything moves, and after that. */
interface Walks {
  readonly step: (passed: number) => boolean;
  readonly look: () => void;
}
export class Stage {
  /** The one that it draws on, and the first one, which hands press. Mostly they are the same. */
  private canvas: HTMLCanvasElement;
  private readonly first: HTMLCanvasElement;
  private readonly surface: Surface;
  private readonly field: Field;
  private readonly others: Company["others"];
  private readonly voices: Company["voices"];
  private readonly die: { readonly place: () => void };
  private readonly walk: Walks | undefined;
  /** Called before each picture. */
  private readonly before: () => void;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");
  private painter: BoardPainter | undefined;
  private paint: Paint;
  private painting: Painting;
  private asked = 0;
  private idle = 0;
  private time = 0;
  private zoom = 0;
  private restsAt = 0;
  private hasDrawn = false;
  private isClosed = false;
  /** Nobody sees the board for now. */
  private isAway = false;
  /** Somebody waits for the first picture after that. */
  private onSeen: (() => void) | undefined;
  private card: Card;
  /** So many times it has asked for a place on another canvas since somebody has last come back. */
  private refused = 0;
  private isReplacing = false;
  private lostTimer = 0;
  private isSaidGone = false;
  private readonly onGone: ((isGone: boolean) => void) | undefined;
  private readonly signal: AbortSignal;

  constructor(
    canvas: HTMLCanvasElement,
    surface: Surface,
    parts: {
      readonly field: Field;
      readonly company: Company;
      readonly die: { readonly place: () => void };
      readonly walk?: Walks;
      readonly signal: AbortSignal;
      readonly onGone?: (isGone: boolean) => void;
    },
    paint: Paint,
    before: () => void,
  ) {
    [this.canvas, this.first, this.surface, this.before] = [canvas, canvas, surface, before];
    [this.field, this.others, this.voices] = [
      parts.field,
      parts.company.others,
      parts.company.voices,
    ];
    [this.paint, this.signal, this.onGone] = [paint, parts.signal, parts.onGone];
    [this.die, this.walk] = [parts.die, parts.walk];
    this.painting = new Painting(paint);
    this.painter = this.newPainter();
    onDensity(() => this.wake(), parts.signal);
    onPaper(canvas, surface, () => this.paint, parts.signal);
    window.addEventListener("pagehide", (event) => !event.persisted && this.close(), {
      signal: parts.signal,
    });
    this.card = this.cardOf(canvas);
    if (!this.painter) {
      this.replace();
    }
  }
  private cardOf(canvas: HTMLCanvasElement): Card {
    // By the time it says something, another one can have taken over.
    const now = (then: () => void) => (): void => {
      if (canvas === this.canvas) {
        then();
      }
    };
    const lost = (): void => {
      this.stopWarm();
      this.painter = undefined;
      if (!this.isAway && !this.isClosed && this.lostTimer === 0 && !this.isSaidGone) {
        this.lostTimer = window.setTimeout(() => {
          this.lostTimer = 0;
          if (!this.painter && !this.isAway && !this.isClosed) {
            this.sayGone(true);
          }
        }, GONE_AFTER);
      }
    };
    const back = (): void => this.renew(this.paint);
    const refused = (): void => {
      this.stopWarm();
      this.painter?.close();
      this.painter = undefined;
      if (!this.isAway && !this.isClosed && !this.onSeen) {
        this.sayGone(true);
      }
      this.replace();
    };
    const all = { onLost: now(lost), onBack: now(back), onRefused: now(refused) };
    return new Card(canvas, all, this.signal);
  }
  private sayGone(isGone: boolean): void {
    clearTimeout(this.lostTimer);
    this.lostTimer = 0;
    if (isGone !== this.isSaidGone) {
      this.isSaidGone = isGone;
      this.onGone?.(isGone);
    }
  }
  /**
   * A browser can refuse to give a canvas its place back. On a busy machine, Firefox does that now and then, and that one
   * never gets it again. So from then on a fresh one lies over the first, and hands still press that one.
   */
  private replace(): void {
    if (this.isReplacing || this.refused === TRIES) {
      return;
    }
    this.isReplacing = true;
    this.refused += 1;
    window.setTimeout(() => {
      this.isReplacing = false;
      if (!this.painter && !this.isClosed && !this.isAway) {
        this.takeFresh();
      }
    }, PAUSE * this.refused);
  }
  private takeFresh(): void {
    const { first, canvas } = this;
    const fresh = document.createElement("canvas");
    fresh.setAttribute("aria-hidden", "true");
    fresh.style.pointerEvents = "none";
    if (canvas !== first) {
      canvas.remove();
    }
    first.after(fresh);
    this.painter?.close();
    this.painter = undefined;
    [this.canvas, this.card] = [fresh, this.cardOf(fresh)];
    this.renew(this.paint);
    if (!this.painter) {
      if (this.hasDrawn && !this.isAway && !this.isClosed) {
        this.sayGone(true);
      }
      this.replace();
    }
  }
  /** Whether this browser can draw it at all. */
  get canDraw(): boolean {
    return this.painter !== undefined;
  }
  /** The light or the screen is another one now. */
  renew(paint: Paint): void {
    this.painting.close();
    this.paint = paint;
    this.painting = new Painting(paint);
    if (this.painter) {
      this.painter.reset(this.painting.letters, READABLE * paint.density);
    } else {
      this.painter = this.newPainter();
    }
    if (this.painter) {
      this.sayGone(false);
    }
    this.wake();
  }
  wake(): void {
    this.stopWarm();
    if (this.asked === 0 && !this.isClosed && !this.isAway) {
      this.asked = requestAnimationFrame((time) => this.frame(time));
    }
  }
  close(): void {
    if (this.isClosed) {
      return;
    }
    this.isClosed = true;
    clearTimeout(this.lostTimer);
    this.stopWarm();
    cancelAnimationFrame(this.asked);
    this.painting.close();
    this.painter?.close();
    this.painter = undefined;
  }

  /** Nobody sees the board from here on. */
  sleep(): void {
    this.isAway = true;
    this.sayGone(false);
    this.stopWarm();
    cancelAnimationFrame(this.asked);
    this.asked = 0;
    // Whoever has just waited for the board doesn't need it any more.
    this.onSeen?.();
    this.onSeen = undefined;
    if (this.card.leave()) {
      this.painter = undefined;
    }
  }
  /**
   * One is about to see it again. Whatever has changed since then is where it belongs at once. This comes back when there is
   * a picture of that.
   */
  rise(): Promise<void> {
    if (!this.isAway) {
      return Promise.resolve();
    }
    [this.isAway, this.refused] = [false, 0];
    this.card.comeBack();
    this.wake();
    return new Promise((done) => {
      this.onSeen = done;
      window.setTimeout(() => {
        done();
        if (!this.painter) {
          // The browser hasn't said anything, not even no.
          this.replace();
        }
      }, LATEST);
    });
  }

  private newPainter(): BoardPainter | undefined {
    return newBoardPainter(this.canvas, this.painting.letters, {
      barsBelowPx: READABLE * this.paint.density,
    });
  }
  private stopWarm(): void {
    if (this.idle !== 0) {
      cancelLater(this.idle);
      this.idle = 0;
    }
  }
  private warm(painter: BoardPainter): void {
    if (this.idle === 0 && !this.isClosed) {
      this.idle = later(() => {
        this.idle = 0;
        if (!this.isClosed && this.asked === 0 && !painter.spare(4)) {
          this.warm(painter);
        }
      });
    }
  }

  /** So much time has gone by since the last picture. Whoever wants no motion gets every step at once. */
  private pass(time: number): number {
    const isAtOnce = this.still.matches || this.onSeen !== undefined;
    const passed = isAtOnce ? Number.POSITIVE_INFINITY : Math.min(50, time - this.time);
    this.time = time;
    return passed;
  }
  private frame(time: number): void {
    this.asked = 0;
    const passed = this.pass(time);
    this.before();
    const { surface, painter } = this;
    const moves = [
      // What opens with a step does so in this picture already.
      ...[this.walk?.step(passed), this.moveView(passed), this.glide(passed)],
      this.others.step(passed),
      ...[surface.angle.step(passed), this.shine(passed)],
      surface.library?.step(passed),
    ];
    this.walk?.look();
    if (surface.view.zoom !== this.zoom) {
      this.zoom = surface.view.zoom;
      this.restsAt = time + REST;
    }
    // The field can be in one of their bubbles.
    this.voices.place();
    this.field.place();
    this.others.place();
    this.die.place();
    this.fit();
    const isZooming = time < this.restsAt && this.hasDrawn;
    if (painter?.isReady()) {
      this.draw(painter, isZooming);
      this.hasDrawn = true;
      this.onSeen?.();
      this.onSeen = undefined;
    }
    if (moves.includes(true) || isZooming || this.isWaiting) {
      this.wake();
    } else if (painter) {
      this.warm(painter);
    }
  }
  /** The canvas has as many pixels as the window. */
  private fit(): void {
    const { canvas, paint, surface } = this;
    const { pane } = surface;
    const [wide, high] = [pane.wide, pane.high].map((size) => Math.round(size * paint.density));
    if (wide && high && (canvas.width !== wide || canvas.height !== high)) {
      [canvas.width, canvas.height] = [wide, high];
    }
  }
  private draw(painter: BoardPainter, isZooming: boolean): void {
    const { surface, field, others, painting } = this;
    const { words } = this.paint.skin;
    const { camera } = surface;
    if (camera) {
      painting.drawAside(painter, this.seen(isZooming), camera, (beside, pane) => {
        surface.within(pane, () => markAside(beside, surface, { field, others }, words));
      });
      return;
    }
    painting.draw(painter, this.seen(isZooming), (over) => {
      others.mark(() => over);
      mark(over, surface, field, words);
    });
  }
  /** What a hand does isn't worked out yet, or the painter still makes its program or sharp letters. */
  private get isWaiting(): boolean {
    const { surface, painter } = this;
    return (
      surface.showing?.isBusy === true ||
      (painter !== undefined && (!painter.isReady() || !painter.isSharp()))
    );
  }
  private seen(isZooming: boolean): Parameters<Painting["draw"]>[1] {
    const { view, pane, inPicture, act, goal, ahead, angle, playing } = this.surface;
    const all = act?.held ? [...inPicture, act.held] : inPicture;
    const { share } = angle;
    const isWalk = playing !== undefined;
    return { view, pane, sheets: all, isZooming, goal: (goal ?? ahead)?.zoom, share, isWalk };
  }

  /** Whoever only pushes the board, or turns it, has nothing to tell the others, and throws no light. */
  private shine(passed: number): boolean {
    const { act, hand } = this.surface;
    return this.painting.step(act?.tells && hand, passed);
  }
  /** The view goes to where it should be. Says whether it's still on its way. */
  private moveView(passed: number): boolean {
    const { surface } = this;
    const { goal, playing } = surface;
    const isMoving = surface.move(passed);
    if (goal && playing && passed === Number.POSITIVE_INFINITY) {
      // A step that is there at once is one picture. On the board, the bars and the mouse still need the ones after it.
      this.zoom = surface.view.zoom;
    }
    return isMoving;
  }
  /** Boxes go to where they belong. While a hand is down, that's where they would be after it. */
  private glide(passed: number): boolean {
    const { sheets, act, showing, playing } = this.surface;
    // As with the view: only a step of a walk is one picture. On the board, the bar of what is selected goes to its box with
    // the picture after this one. Without that, it would lie over the box, and nobody could take it.
    const isAtOnce = playing !== undefined && passed === Number.POSITIVE_INFINITY;
    let isMoving = false;
    for (const sheet of sheets.all) {
      const ghost = showing?.ghosts.find(({ page }) => page === sheet.name);
      sheet.glide.follow(ghost?.laid ?? sheet.laid, ghost);
      isMoving = (sheet.glide.step(passed) && !isAtOnce) || isMoving;
      isMoving = (!act && goTo(sheet, passed)) || isMoving;
    }
    this.surface.isMoving = isMoving || act !== undefined;
    return isMoving;
  }
}
const shareOf = (passed: number): number => 1 - Math.exp(-passed / PACE);
const later = (then: () => void): number =>
  typeof requestIdleCallback === "function"
    ? requestIdleCallback(then)
    : window.setTimeout(then, 60);
const cancelLater = (id: number): void => {
  if (typeof cancelIdleCallback === "function") {
    cancelIdleCallback(id);
  } else {
    clearTimeout(id);
  }
};
/** A page goes to its place. Says whether it had to move. */
function goTo(sheet: Surface["sheets"]["all"][number], passed: number): boolean {
  const [dx, dy] = [sheet.place[0] - sheet.at[0], sheet.place[1] - sheet.at[1]];
  if (dx === 0 && dy === 0) {
    return false;
  }
  const share = Math.hypot(dx, dy) < 0.4 ? 1 : shareOf(passed);
  sheet.at = [sheet.at[0] + dx * share, sheet.at[1] + dy * share];
  return true;
}
