// The walk in this window: at which step one is, what one sees there, and how the view gets there. A step names boxes,
// and everything else is worked out here, for this window. It knows no HTML: whoever shows the board calls it.
import { flightOf } from "#board/flight";
import { frame, isEnough, isInSight, isReadable, type Thing } from "#board/framing";
import { type Laid, layPage, numberOf, rectOf } from "#board/lay";
import type { Rect } from "#board/rect";
import { followed, NO_STATES, type States } from "#board/states";
import type { View } from "#board/view";
import {
  ALL,
  aroundTops,
  boxNamed,
  endsOf,
  isArrow,
  type Moment,
  momentAt,
  type Step,
  stepsOf,
} from "#board/walk";
import { wholeOf } from "#web/board/look";
import { rectOn } from "#web/board/sheets";
import { isNear, type Surface } from "#web/board/surface";

/** After this part of the flight, whatever is new opens, one after another: so far apart, and all of it in this time. */
const OPENS = { after: 0.42, each: 95, all: 420 } as const;
/** What has just come gets the whole view when that is so much larger than with all that is around. */
const NOTICED = 1.25;
const NOBODY: ReadonlySet<string> = new Set();

/** A box that opens in a moment. */
interface Cue {
  readonly page: string;
  readonly at: number;
  readonly time: number;
}
/** Whoever shows the walk. */
export interface Heard {
  /** It's about to begin, or to end. Whatever else somebody does on the board is done before that. */
  readonly onTurn: () => void;
  /** One is at another step, or on the board again. After this, the window says how much room there is. */
  readonly onChange: () => void;
}
export class Walk {
  steps: readonly Step[] = [];
  /** The first one is 0. It stays when somebody goes back to the board, and that's where the walk goes on. */
  at = 0;
  /** What one sees at this step. Without one, one is on the board. */
  moment: Moment | undefined;
  /** Somebody has moved the view, so it's not where the step looks. */
  hasLeft = false;
  private readonly surface: Surface;
  private readonly heard: Heard;
  /** What this step has last been shown for: the drawing, the steps, the look, and where the pages lie. And the window. */
  private seen: readonly unknown[] = [];
  private pane: Surface["pane"] | undefined;
  /** It shows a step right now. The board asks for a `check` whenever it shows anything. */
  private isBusy = false;
  /** What the step looks at is somewhere else by now, and the view goes there once no hand is down. */
  private isLate = false;
  /** The view of this step from the front, and the one that it has asked for. With another one, somebody has moved it. */
  private front: View | undefined;
  private view: View | undefined;
  private known: { readonly of: readonly unknown[]; readonly views: View[] } = {
    ...{ of: [], views: [] },
  };
  /** What still waits, by the clock of this step. From `opens` on, the view is as good as there. */
  private cues: readonly Cue[] = [];
  private time = 0;
  private opens = 0;
  /** Which states one has looked at on the board, before the walk. */
  private before: States = NO_STATES;

  constructor(surface: Surface, heard: Heard) {
    [this.surface, this.heard] = [surface, heard];
  }
  get isOn(): boolean {
    return this.moment !== undefined;
  }

  // --- from step to step

  /** Goes on from wherever the view is right now. Whoever presses three times flies once. */
  go(to: number, isAtOnce = false): void {
    const { surface } = this;
    if (!this.isOn && this.steps.length > 0) {
      this.heard.onTurn();
      this.before = surface.states;
      surface.pick(undefined);
      surface.angle.goToFront();
    }
    const { length } = this.steps;
    if (length === 0) {
      return;
    }
    this.finish();
    [this.at, this.hasLeft] = [Math.max(0, Math.min(to, length - 1)), false];
    const fresh = this.show();
    this.goThere(isAtOnce);
    const each = Math.min(OPENS.each, OPENS.all / Math.max(1, fresh.length));
    this.cues = fresh.map((one, k) => ({ ...one, time: this.opens + k * each }));
    if (isAtOnce) {
      this.finish();
    }
  }
  next(): void {
    this.go(this.at + 1);
  }
  back(): void {
    this.go(this.at - 1);
  }
  /** One step on, one back, or to the one where one is or was last. Whoever has looked around since then stays there. */
  turn(by: -1 | 0 | 1): void {
    if (by !== 0 || !this.hasLeft) {
      this.go(this.at + by);
    }
  }
  /** One is on the board again, and everything is there. The view stays with the step. */
  leave(): void {
    if (this.isOn) {
      const { surface, heard } = this;
      heard.onTurn();
      [this.moment, this.hasLeft, this.isLate] = [undefined, false, false];
      surface.tools.walk(false);
      surface.play(undefined, this.before);
      surface.sheets.all.forEach(({ glide }) => glide.leave(NOBODY));
      this.finish();
      heard.onChange();
    }
  }

  // --- while others draw, and when the window is another one

  /** Boxes can have other addresses now. */
  follow(to: (path: string) => string): void {
    this.before = followed(this.before, to);
  }
  /** What stands on the board is another one now, or the window is. */
  check(): void {
    if (this.isBusy) {
      return;
    }
    const steps = stepsOf(this.surface.copy.notes.values());
    if (JSON.stringify(steps) !== JSON.stringify(this.steps)) {
      const { id } = this.steps[this.at] ?? {};
      const at = steps.findIndex((step) => step.id === id);
      // When it's gone, that's the one before it.
      this.at = at === -1 ? Math.max(0, Math.min(this.at - 1, steps.length - 1)) : at;
      this.steps = steps;
    }
    if (this.isOn && steps.length === 0) {
      this.leave();
    } else if (this.isOn) {
      const { wide, high } = this.surface.pane;
      const isOther = wide !== this.pane?.wide || high !== this.pane.high;
      if (isOther || this.all.some((one, k) => one !== this.seen[k])) {
        this.keepUp(isOther);
      }
    }
  }
  /** All that a view depends on. Where a page lies is in no drawing. */
  private get all(): readonly unknown[] {
    const { copy, sheets, looks, pane } = this.surface;
    const places = sheets.all.map(({ place }) => place.join()).join(" ");
    return [copy.shown, this.steps, looks.skin, places, JSON.stringify(pane)];
  }
  /** What one sees goes along. But the view only moves when the step isn't in sight any more, or with the window. */
  private keepUp(isOtherWindow: boolean): void {
    const { surface } = this;
    for (const { page, at } of this.show()) {
      surface.sheetNamed(page)?.glide.open(at);
    }
    this.isLate = !this.hasLeft && (isOtherWindow || !this.isStill());
    if (this.isLate && !surface.isHeld) {
      this.goThere(isOtherWindow);
    }
  }
  /** Whether the view can stay, although the step has asked for it when the board was another one. */
  private isStill(): boolean {
    const { surface, moment } = this;
    const next = this.viewOf(this.at);
    if (!moment || isSame(this.front, next)) {
      return true;
    }
    // From the side, all of it is somewhere else in the window.
    const things = this.thingsOf(moment.looks, moment);
    const now = surface.goal ?? surface.view;
    return !surface.camera && isEnough(surface.pane, now, next, things, surface.die());
  }

  // --- what one sees

  /** Shows this step. Comes back with what one may see now, and nobody has seen yet. */
  private show(): readonly Omit<Cue, "time">[] {
    const { surface } = this;
    this.isBusy = true;
    this.moment = momentAt(surface.copy.shown, this.steps, this.at);
    const { later } = this.moment;
    surface.tools.walk(true);
    surface.play(this.moment);
    // The words come first: they say how much room is left for the view.
    this.heard.onChange();
    [this.seen, this.pane, this.isBusy] = [this.all, surface.pane, false];
    return surface.sheets.all.flatMap(({ name, glide }) =>
      glide.leave(later).map((at) => ({ page: name, at })),
    );
  }
  /** In a flight. Or it's there at once, for a link to this step, and in another window. */
  private goThere(isAtOnce: boolean): void {
    const { surface } = this;
    [this.front, this.isLate] = [this.viewOf(this.at), false];
    this.restart();
    const to = surface.angle.viewFor(this.front);
    if (surface.goal === undefined && isNear(surface.view, to)) {
      // Nothing moves. But from the side, only this very view is the one that the way back begins with.
      surface.view = to;
    } else if (surface.goal !== to) {
      const flight = flightOf(surface.view, to, surface.pane, surface.speed);
      surface.goTo(to, flight);
      this.opens = flight.long * OPENS.after;
    }
    this.view = to;
    if (isAtOnce) {
      surface.move(Number.POSITIVE_INFINITY);
    }
  }
  /** So many milliseconds later, right before the view moves. Says whether anything still waits. */
  step(passed: number): boolean {
    const { surface } = this;
    if (!this.isOn) {
      return false;
    }
    this.time += passed;
    this.open(this.time);
    if (this.isLate && !this.hasLeft && !surface.isHeld) {
      this.goThere(false);
    }
    return this.cues.length > 0;
  }
  /** Once all of that has moved: whether the view is still where the step has brought it. */
  look(): void {
    const { surface, isOn, hasLeft } = this;
    const now = surface.goal ?? surface.view;
    if (surface.angle.isStill) {
      // Whoever only turns the board is still at the step.
      this.view = now;
    }
    if (isOn && !hasLeft && !surface.act && now !== this.view) {
      this.hasLeft = true;
      this.heard.onChange();
    }
  }
  /** The clock begins anew, also for whatever still waits. */
  private restart(): void {
    const { time, cues, opens } = this;
    this.cues = cues.map((one) => ({ ...one, time: one.time - time }));
    [this.opens, this.time] = [Math.max(0, opens - time), 0];
  }
  private open(time: number): void {
    for (const { page, at } of this.cues.filter((one) => one.time <= time)) {
      this.surface.sheetNamed(page)?.glide.open(at);
    }
    this.cues = this.cues.filter((one) => one.time > time);
  }
  /** Everything that waits is there at once. */
  private finish(): void {
    this.cues = [];
    this.surface.sheets.all.forEach(({ glide }) => glide.isWaiting && glide.finish());
  }

  // --- what the view shows

  /** The view of a step. Each one goes on from the one before it. So a link to step 5 shows the same as walking there. */
  viewOf(at: number): View {
    const { surface, steps, all } = this;
    if (all.some((one, k) => one !== this.known.of[k])) {
      this.known = { of: all, views: [] };
    }
    const { views } = this.known;
    for (let k = views.length; k <= at; k++) {
      views.push(this.viewAfter(views[k - 1], momentAt(surface.copy.shown, steps, k)));
    }
    return views[at] ?? surface.view;
  }
  private viewAfter(before: View | undefined, moment: Moment): View {
    const { surface } = this;
    const { looks, news, isSaid } = moment;
    // Without anything said, a walk begins with the whole board.
    const from = before ?? this.frameOf([ALL], moment);
    if (!isSaid && news.length > 0) {
      return this.viewOfNews(from, moment);
    }
    const own = isSaid ? this.frameOf(looks, moment) : from;
    const things = this.thingsOf(looks, moment);
    const isStill = before && own && isEnough(surface.pane, before, own, things, surface.die());
    return (isStill ? before : own) ?? before ?? surface.view;
  }
  /** Without a word about where to look, the view stays, unless one couldn't see or read there what has just come. */
  private viewOfNews(before: View | undefined, moment: Moment): View {
    const { surface } = this;
    const { pane } = surface;
    const boxes = moment.news.filter((one) => !isArrow(one));
    const own = boxes.length > 0 ? boxes : moment.news.flatMap(endsOf);
    const isRead = before && (boxes.length === 0 || isReadable(before));
    if (isRead && isInSight(pane, before, this.thingsOf(own, moment), surface.die())) {
      return before;
    }
    // With all that belongs to it: where an arrow leads, and the page below something that lies on top.
    const around = aroundTops(surface.copy.shown, moment.news.flatMap(endsOf));
    const [all, near] = [this.frameOf(around, moment), this.frameOf(own, moment)];
    const isTooFar = all && near && !isReadable(all) && near.zoom > all.zoom * NOTICED;
    return (isTooFar ? near : all) ?? before ?? surface.view;
  }
  private frameOf(names: readonly string[], moment: Moment): View | undefined {
    const { surface } = this;
    return names.includes(ALL)
      ? wholeOf(surface, ({ name }) => !moment.later.has(name))
      : frame(surface.pane, this.thingsOf(names, moment), surface.die());
  }
  /** Where all of these are on the board at a step. What isn't there any more is nowhere. */
  private thingsOf(names: readonly string[], moment: Moment): readonly Thing[] {
    return names.flatMap((name) =>
      name === ALL ? this.everything(moment) : (this.thingAt(name, moment) ?? []),
    );
  }
  private everything({ later }: Moment): readonly Thing[] {
    const { sheets, sentences } = this.surface;
    const pages = sheets.all.filter(({ name }) => !later.has(name));
    return [...pages.map(rectOn), ...sentences.all.map(({ rect }) => rect)].map((rect) => ({
      rect,
    }));
  }
  private thingAt(name: string, moment: Moment): Thing | undefined {
    const { surface } = this;
    const { path } = boxNamed(surface.copy.shown, name) ?? {};
    const sheet = surface.sheetNamed(path?.split(".")[0]);
    if (path === undefined || !sheet) {
      return undefined;
    }
    const { page, part } = laidAt(sheet.laid, moment);
    const [x, y] = sheet.place;
    const onBoard = (at: number): Rect => {
      const rect = rectOf(part, at);
      return { ...rect, x: rect.x + x, y: rect.y + y };
    };
    const at = numberOf(page, path);
    // A box that belongs to a state which nobody looks at then has its page.
    const seen = part.isThere[at] ? at : 0;
    return at < 0 ? undefined : { rect: onBoard(seen), page: seen > 0 ? onBoard(0) : undefined };
  }
}
const isSame = (one: View | undefined, two: View): boolean =>
  one?.x === two.x && one.y === two.y && one.zoom === two.zoom;
/** A page as it is at a step, with every box where it belongs, also those that come later. It's worked out once. */
const pages = new WeakMap<Laid["part"], Map<string, Laid>>();
function laidAt(laid: Laid, { states, over }: Pick<Moment, "states" | "over">): Laid {
  const { tree, page, part, means } = laid;
  const all = pages.get(part) ?? new Map<string, Laid>();
  pages.set(part, all);
  const key = JSON.stringify([over ?? "", [...states]]);
  const found = all.get(key) ?? layPage(tree, page.screen, { ...means, states, over });
  all.set(key, found);
  return found;
}
