// Draws the board, one picture for each frame in which something has changed. In between it does nothing.
import type { View } from "#board/view";
import { mark } from "#web/board/marks";
import type { Field } from "#web/board/field";
import { Painting } from "#web/board/painting";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import type { Paint } from "#web/board/paint";
import type { Writing } from "#web/board/writing";
import { newPainter, type WebPainter } from "#web/painter";

/** In so many milliseconds, the view or a page does two thirds of its way. */
const PACE = 70;
/** So long after the last step somebody still zooms. */
const REST = 140;
/** So much larger or smaller may letters be than their pictures, while somebody zooms. */
const BLURRED = 1.7;

export class Stage {
  private readonly canvas: HTMLCanvasElement;
  private readonly surface: Surface;
  private readonly field: Field;
  /** Called before each picture. */
  private readonly before: () => void;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");
  private painter: WebPainter | undefined;
  private paint: Paint;
  private painting: Painting;
  private writing: Writing | undefined;
  private asked = 0;
  private time = 0;
  private zoom = 0;
  private restsAt = 0;
  private isClosed = false;

  constructor(
    canvas: HTMLCanvasElement,
    surface: Surface,
    field: Field,
    paint: Paint,
    before: () => void,
  ) {
    [this.canvas, this.surface, this.field] = [canvas, surface, field];
    [this.paint, this.before] = [paint, before];
    this.painting = new Painting(paint);
    this.painter = newPainter(canvas);
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.painter = undefined;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.painter = newPainter(canvas);
      this.renew(this.paint);
    });
  }
  /** Whether this browser can draw it at all. */
  get canDraw(): boolean {
    return this.painter !== undefined;
  }
  get letters(): Writing | undefined {
    return this.writing;
  }
  /** The light or the screen is another one now. */
  renew(paint: Paint): void {
    this.painting.close();
    this.paint = paint;
    this.painting = new Painting(paint);
    this.wake();
  }
  wake(): void {
    if (this.asked === 0 && !this.isClosed) {
      this.asked = requestAnimationFrame((time) => this.frame(time));
    }
  }
  close(): void {
    this.isClosed = true;
    cancelAnimationFrame(this.asked);
    this.painting.close();
    this.painter?.close();
  }

  private frame(time: number): void {
    this.asked = 0;
    // Whoever wants no motion gets every step at once.
    const passed = this.still.matches ? Number.POSITIVE_INFINITY : Math.min(50, time - this.time);
    this.time = time;
    this.before();
    const { surface, painter, canvas, paint } = this;
    const { pane } = surface;
    const moves = [this.moveView(passed), this.glide(passed)];
    if (surface.view.zoom !== this.zoom) {
      this.zoom = surface.view.zoom;
      this.restsAt = time + REST;
    }
    this.field.place();
    const [wide, high] = [pane.wide, pane.high].map((size) => Math.round(size * paint.density));
    if (wide && high && (canvas.width !== wide || canvas.height !== high)) {
      [canvas.width, canvas.height] = [wide, high];
    }
    const isZooming = time < this.restsAt && this.writing !== undefined;
    if (painter?.isReady()) {
      this.writing = this.painting.draw(painter, this.seen(isZooming), (over) =>
        mark(over, surface, this.field, paint.skin.words),
      );
    }
    if (moves.includes(true) || isZooming || this.isWaiting) {
      this.wake();
    }
  }
  /** What a hand does isn't worked out yet, or the painter still makes its program. */
  private get isWaiting(): boolean {
    const { surface, painter } = this;
    return surface.act?.isBusy === true || (painter !== undefined && !painter.isReady());
  }
  private seen(isZooming: boolean): Parameters<Painting["draw"]>[1] {
    const { view, pane, sheets, act } = this.surface;
    const made = this.writing?.zoom ?? view.zoom;
    const isClear = Math.max(view.zoom / made, made / view.zoom) < BLURRED;
    const all = act?.held ? [...sheets.all, act.held] : sheets.all;
    return { view, pane, sheets: all, isZooming, keepsLetters: isZooming && isClear };
  }

  /** The view goes to where it should be. Says whether it's still on its way. */
  private moveView(passed: number): boolean {
    const { surface } = this;
    const { goal, view } = surface;
    if (!goal) {
      return false;
    }
    const share = shareOf(passed);
    const next: View = {
      x: view.x + (goal.x - view.x) * share,
      y: view.y + (goal.y - view.y) * share,
      zoom: view.zoom * (goal.zoom / view.zoom) ** share,
    };
    const away = Math.hypot(goal.x - next.x, goal.y - next.y) * goal.zoom;
    const isThere = away < 0.4 && Math.abs(goal.zoom / next.zoom - 1) < 0.001;
    surface.view = isThere ? goal : next;
    surface.goal = isThere ? undefined : goal;
    return !isThere;
  }
  /** Boxes go to where they belong. While a hand is down, that's where they would be after it. */
  private glide(passed: number): boolean {
    const { sheets, act } = this.surface;
    let isMoving = false;
    for (const sheet of sheets.all) {
      const ghost = act?.ghosts.find(({ page }) => page === sheet.name);
      sheet.glide.follow(ghost?.laid ?? sheet.laid);
      isMoving = sheet.glide.step(passed) || isMoving;
      isMoving = (!act && goTo(sheet, passed)) || isMoving;
    }
    return isMoving;
  }
}
const shareOf = (passed: number): number => 1 - Math.exp(-passed / PACE);
/** A page goes to its place. Says whether it had to move. */
function goTo(sheet: Sheet, passed: number): boolean {
  const [dx, dy] = [sheet.place[0] - sheet.at[0], sheet.place[1] - sheet.at[1]];
  if (dx === 0 && dy === 0) {
    return false;
  }
  const share = Math.hypot(dx, dy) < 0.4 ? 1 : shareOf(passed);
  sheet.at = [sheet.at[0] + dx * share, sheet.at[1] + dy * share];
  return true;
}
