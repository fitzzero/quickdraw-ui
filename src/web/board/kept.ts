// All that is in sight when somebody begins to look from another side. It stays in sight from there, and from the next
// side, until somebody moves the view by hand. So all sides together are one look at the same pages, and the way back
// ends where it began.
import { NAME } from "#board/heading";
import { rectOf } from "#board/lay";
import {
  clipped,
  cornersOf,
  type Held,
  keepIn,
  type Level,
  levelOf,
  outerOf,
  partIn,
} from "#board/keep";
import { holds, type Point, type Rect, spanOf } from "#board/rect";
import { heightsOn } from "#board/stands-out";
import {
  type Camera,
  cameraFor,
  farFrom,
  flatAt,
  FRONT,
  type High,
  isFront,
  isSameTurn,
  through,
  type Turn,
  turned,
} from "#board/turn";
import { clearIn, onBoard, onPane, type Pane, rectOnPane, type View } from "#board/view";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { highOn } from "#web/board/turned";

/** All that is in a part of the window: pages with whatever stands on them, their names, and sentences. */
interface Shown extends Held {
  /** The numbers of all sentences that one sees as a whole. From further away, those are larger on the board. */
  readonly sentences: ReadonlySet<string>;
}
interface Was {
  readonly view: View;
  readonly turn: Turn;
  /** The window as it was before turning, and as the editor has left it now. */
  readonly origin: Pane;
  readonly pane: Pane;
  /** How near one was from the front. No side is nearer than that. */
  readonly nearest: number;
}
/** A sentence can get larger when the view goes away for it. After so many rounds, nobody sees a difference. */
const ROUNDS = 3;
/** And with less than that between two rounds, it's the same already. */
const SAME = 1e-4;

export class Kept {
  /** How much smaller everything is than it would be from the front. */
  share = 1;
  private readonly surface: Surface;
  private was: Was | undefined;
  private shown: readonly Shown[] = [];
  private stamp: readonly unknown[] = [];
  /** What came of it. When one looks from elsewhere, somebody has moved the view. */
  private last: View | undefined;
  /** The view on the way of a turn that goes on by itself. It goes straight there, so nothing gets larger in between. */
  private way: { readonly from: View; readonly to: View } | undefined;
  /** The view has been on its way already. So it goes on to where all of this ends, and doesn't turn along. */
  private isFlying = false;

  constructor(surface: Surface) {
    this.surface = surface;
  }
  /** Before somebody turns: this is from where they look. */
  begin(turn: Turn): void {
    const { surface } = this;
    if (!this.isStill) {
      this.remember(surface.goal ?? surface.view, turn, isFront(turn) ? 1 : this.share);
    }
    this.isFlying ||= surface.goal !== undefined;
  }
  /** Now it turns to there, or it's there at once. */
  turnTo(goal: Turn, isAtOnce: boolean): void {
    const { surface } = this;
    const to = this.viewAt(goal);
    this.leave();
    if (this.isFlying) {
      surface.goal = this.now(to);
    } else if (isAtOnce) {
      surface.view = this.now(to);
    } else {
      this.way = { from: surface.view, to };
      surface.ahead = to;
    }
  }
  /** With each picture. `share` is how much of its way the turn has gone. */
  step(turn: Turn, share: number): void {
    const { surface, way } = this;
    if (!this.isStill) {
      this.was = undefined;
      this.leave();
    } else if (this.isFlying) {
      this.isFlying = surface.goal !== undefined || share < 1;
    } else if (way) {
      surface.view = this.now(share < 1 ? this.fit(between(way, share), turn) : way.to);
      if (share === 1) {
        this.leave();
      }
    }
  }
  /**
   * The editor opens over the view, or closes, and the view makes room for that. Nobody has moved it themselves. So all of
   * it is still the same look, and the way back ends where it began.
   */
  stay(then: () => void): void {
    const { surface, was, isStill } = this;
    const { goal } = surface;
    then();
    const { pane } = surface;
    if (!was || !isStill || pane.wide !== was.pane.wide || pane.high !== was.pane.high) {
      return;
    }
    this.was = { ...was, pane };
    if (surface.goal && surface.goal !== goal) {
      this.leave();
      this.now(surface.goal);
      this.isFlying = true;
    }
  }
  /** Somebody goes to a view that was found for the front. This is the one from here that shows the same. */
  viewFor(view: View, turn: Turn): View {
    this.leave();
    this.remember(view, FRONT, 1);
    this.isFlying = true;
    return this.now(this.viewAt(turn));
  }

  /** Whether nobody has moved the view since. Two fingers that only rest on a trackpad can say that they do, by nothing. */
  get isUntouched(): boolean {
    const { was, last, surface } = this;
    return was !== undefined && isSameView(surface.goal ?? surface.view, last);
  }
  /** And the window is still the same. */
  get isStill(): boolean {
    const { was, surface } = this;
    return this.isUntouched && was !== undefined && isSamePane(surface.pane, was.pane);
  }
  private now(view: View): View {
    this.share = view.zoom / (this.was?.nearest ?? view.zoom);
    this.last = view;
    return view;
  }
  private leave(): void {
    const { surface, way } = this;
    if (way && surface.ahead === way.to) {
      surface.ahead = undefined;
    }
    this.way = undefined;
  }
  private viewAt(turn: Turn): View {
    const { was, surface } = this;
    if (!was || isSameTurn(turn, was.turn)) {
      return was?.view ?? surface.view;
    }
    return this.fit({ ...was.view, zoom: mostAt(was, turn) }, turn);
  }
  /** The nearest one to this in which everything is in sight. */
  private fit(view: View, turn: Turn): View {
    const shown = this.currentShown();
    const pane = this.was?.pane ?? this.surface.pane;
    const camera = cameraFor(turn, pane);
    const isAnySaid = shown.some(({ sentences }) => sentences.size > 0);
    let found = view;
    for (let round = 0; round < (isAnySaid ? ROUNDS : 1); round++) {
      const { zoom } = found;
      const all = shown.map((one) => withWords(one, this.surface, zoom));
      found = keepIn(all, view, pane, camera);
      if (Math.abs(found.zoom / zoom - 1) < SAME) {
        break;
      }
    }
    return found;
  }

  private remember(view: View, turn: Turn, share: number): void {
    const { pane } = this.surface;
    this.was = { view, turn, origin: pane, pane, nearest: view.zoom / share };
    this.stamp = [];
    [this.last, this.share, this.isFlying] = [view, share, false];
  }
  /** What stands in the window that one began from, as the board is now. */
  private currentShown(): readonly Shown[] {
    const { was, surface, stamp } = this;
    if (!was) {
      return [];
    }
    const now = [
      was.view,
      was.turn,
      was.origin,
      surface.sheets.all,
      surface.sentences.all,
      ...surface.sheets.all.map(({ place }) => place),
    ];
    const isSame = now.length === stamp.length && now.every((one, k) => one === stamp[k]);
    if (!isSame) {
      this.shown = shownOf(was, surface);
      this.stamp = now;
    }
    return this.shown;
  }
}
/** So much of the way from one view to the other. */
const between = (
  { from, to }: { readonly from: View; readonly to: View },
  share: number,
): View => ({
  ...{ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share },
  zoom: from.zoom * (to.zoom / from.zoom) ** share,
});
/** With its sentences, as one sees them from so far away. */
function withWords({ room, levels, sentences }: Shown, surface: Surface, zoom: number): Held {
  const said = surface.sentences.from(zoom).filter(({ id }) => sentences.has(id));
  const points = said.flatMap(({ rect }) => cornersOf(rect));
  return { room, levels: points.length > 0 ? [...levels, { height: 0, up: 0, points }] : levels };
}
/**
 * How near one may get from here. Whoever has pushed the board from the side sees all of it smaller only because of that
 * side. So on the way to the front it may come nearer again, as far as everything stays in sight.
 */
function mostAt({ view, turn: from, nearest }: Was, turn: Turn): number {
  const share = Math.min(1, farFrom(turn) / Math.max(1e-6, farFrom(from)));
  return view.zoom * (nearest / view.zoom) ** (1 - share);
}
const SIZES = ["wide", "high", "top", "bottom", "side", "left", "right"] as const;
const isSamePane = (one: Pane, two: Pane): boolean =>
  one === two || SIZES.every((name) => (one[name] ?? 0) === (two[name] ?? 0));
const isSameView = (one: View, two: View | undefined): boolean =>
  one === two || (one.x === two?.x && one.y === two.y && one.zoom === two.zoom);

// --- what one sees

/** Whether there is nothing more in the first one than in the second one. */
const isAllIn = (all: Shown, clear: Shown): boolean =>
  all.sentences.size === clear.sentences.size &&
  all.levels.length === clear.levels.length &&
  all.levels.every(({ points }, k) => {
    const others = clear.levels[k]?.points ?? [];
    const isSame = ([x, y]: Point, at: number): boolean =>
      x === others[at]?.[0] && y === others[at]?.[1];
    return points.length === others.length && points.every(isSame);
  });

function shownOf({ view, turn, origin: pane }: Was, surface: Surface): readonly Shown[] {
  const camera = cameraFor(turn, pane);
  const clear = shownIn(clearIn(pane), pane, surface, view, camera);
  const { wide, high } = pane;
  const all = shownIn({ x: 0, y: 0, wide, high }, pane, surface, view, camera);
  // Mostly nothing goes on behind a bar. Then what stays clear of those stays in the window as well.
  return isAllIn(all, clear) ? [clear] : [clear, all];
}
function shownIn(
  room: Rect,
  pane: Pane,
  { sheets, sentences }: Surface,
  view: View,
  camera: Camera,
): Shown {
  const corners = cornersOf(room);
  const windows = new Map<number, readonly Point[]>();
  /** What of a layer at this height there is in the room, on the board. */
  const windowAt = (height: number): readonly Point[] => {
    const lifted = height * view.zoom * camera.rise;
    const found =
      windows.get(height) ??
      corners.map((at) => onBoard(view, pane, flatAt(camera, pane, at, lifted)));
    windows.set(height, found);
    return found;
  };
  const isSeen = (at: Point, up: number): boolean => {
    const [x, y] = onPane(view, pane, at);
    return holds(room, turned(camera, pane, [x, y - up]));
  };
  const found = new Map<string, Omit<Level, "points"> & { readonly points: Point[] }>();
  const add = (high: High, up: number, points: readonly Point[]): void => {
    const key = JSON.stringify([high, up]);
    const level = found.get(key) ?? { ...levelOf(high), up, points: [] };
    level.points.push(...points);
    found.set(key, level);
  };
  for (const sheet of sheets.all) {
    for (const [high, rect] of layersOf(sheets.all, sheet)) {
      const { camera: own, height } = through(camera, view, high);
      const lifted = height * own.rise;
      // Nobody sees what has gone past the eye.
      if (lifted <= own.most) {
        const flat = cornersOf(rectOnPane(view, pane, rect));
        const seen = partIn(flat, own, pane, lifted, room);
        add(
          high,
          0,
          seen.map((at) => onBoard(view, pane, at)),
        );
      }
    }
    // Its name stands above it. Mostly that's less wide.
    const above = cornersOf(rectOn(sheet)).slice(0, 2);
    add(
      0,
      NAME,
      above.filter((at) => isSeen(at, NAME)),
    );
  }
  const whole = new Set<string>();
  for (const { id, rect } of sentences.from(view.zoom)) {
    if (cornersOf(rect).every((at) => isSeen(at, 0))) {
      whole.add(id);
    } else {
      add(0, 0, clipped(rect, windowAt(0)));
    }
  }
  const levels = [...found.values()].filter(({ points }) => points.length > 0);
  return {
    ...{ room, sentences: whole },
    levels: levels.map((level) => ({ ...level, points: outerOf(level.points) })),
  };
}
/**
 * How far the boxes of a page go at each height, by their upper faces. Mostly the page itself begins at the board. On each box
 * that stands turned, it's the same once more.
 */
function layersOf(all: readonly Sheet[], sheet: Sheet): readonly (readonly [High, Rect])[] {
  const { laid, place } = sheet;
  const { foot, thick, on = [] } = heightsOn(laid);
  const found = new Map<string, readonly [at: number, height: number, rect: Rect]>();
  const add = (at: number, height: number, own: Rect): void => {
    const key = `${on[at] ?? 0} ${height}`;
    const rect = { ...own, x: own.x + place[0], y: own.y + place[1] };
    const [first, , before] = found.get(key) ?? [at, height, rect];
    found.set(key, [first, height, spanOf([before, rect])]);
  };
  add(0, foot[0] ?? 0, rectOf(laid.part, 0));
  for (const { at, isBare } of laid.page.cells) {
    if (laid.part.isThere[at] && !isBare) {
      add(at, (foot[at] ?? 0) + (thick[at] ?? 0), rectOf(laid.part, at));
    }
  }
  return [...found.values()].map(([at, height, rect]) => [
    highOn(all, sheet, at, height, [laid.part, place]),
    rect,
  ]);
}
