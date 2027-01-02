// Draws the boxes of a page with flesh, and knows which of them the mouse is on. A box glides from one state to the
// next, and it can turn around on its way. There's no clock in here: the player says what time it is.
import { isFilled } from "#bones/tree";
import type { Dresser, Slide, Spot, Switch } from "#engine/flesh";
import { isOff, isOn, isWrong, type Part } from "#engine/given";
import { type Cell, isScroller } from "#engine/page";
import type { Rect, Shapes } from "#engine/shape";
import {
  canGlide,
  canSee,
  flatOf,
  GROUND,
  groundOf,
  mix,
  type Numbers,
  numbersOf,
  LINE,
  put,
  ROUND,
  THICK,
} from "#flesh/numbers";
import { mixColor } from "#skin/mix";
import { type Color, type Paper, RADIO, type Settled, SWITCH, TICK } from "#skin/skin";

/** A box and the state that it goes to, or has reached. */
interface Glide {
  readonly to: Settled;
  readonly from: Numbers;
  readonly ink: Color;
  readonly start: number;
  readonly ms: number;
}
/** Quick at first, and slower towards the end. In CSS it's `cubic-bezier(1/3, 2/3, 2/3, 1)`. */
const ease = (part: number): number => (part >= 1 ? 1 : part * (2 - part));
const canBeWrong = ({ rows, holds, box }: Cell): boolean => !rows && !holds && isFilled(box.kind);

export class Tailor implements Dresser {
  private readonly ground: Numbers | undefined;
  private readonly known = new WeakMap<Settled, Numbers>();
  /** For each part its boxes that can look otherwise, by their number. */
  private readonly glides = new WeakMap<Part, Map<number, Glide>>();
  /** The same from before, while a part is drawn anew. */
  private before: ReadonlyMap<number, Glide> = new Map();
  protected hovered: readonly Spot[] = [];
  private held: Spot | undefined;
  private time = 0;
  private isWhole = false;
  constructor({ behind }: Paper) {
    this.ground = behind && groundOf(behind);
  }

  begin(time: number, isWhole: boolean): void {
    [this.time, this.isWhole] = [time, isWhole];
  }
  open(part: Part): void {
    this.before = this.glides.get(part) ?? new Map();
    // A box that isn't there now has no way to go when it comes back.
    this.glides.set(part, new Map());
  }
  isMoving(part: Part): boolean {
    return [...(this.glides.get(part)?.values() ?? [])].some((glide) => this.partOf(glide) < 1);
  }
  touch(hovered: readonly Spot[], held: Spot | undefined): readonly Part[] {
    const spots = [
      ...this.hovered,
      ...hovered,
      ...[this.held, held].filter((one) => one !== undefined),
    ];
    const states = (): readonly (Settled | undefined)[] =>
      spots.map(({ part, at }) => this.stateOf(part, seenIn(part.list.cells[at] as Cell)));
    const before = states();
    [this.hovered, this.held] = [hovered, held];
    const after = states();
    return spots.filter((_, k) => before[k] !== after[k]).map(({ part }) => part);
  }

  box(part: Part, cell: Cell, rect: Rect, shapes: Shapes, isCovered = false): Color {
    const { look, place, up, box } = cell;
    if (up < 0 && box.kind === "screen" && this.ground) {
      put(shapes, rect, place, this.ground, GROUND);
    }
    const to = this.stateOf(part, cell);
    if (!to) {
      return look.ink;
    }
    const [now, ink] = this.now(part, cell, to);
    const { line } = look;
    // The edge of what scrolls comes later, over its rows.
    const isBare = isScroller(cell) && line > 0;
    const own = isCovered ? this.covered(now) : isBare ? withoutEdge(now) : now;
    if (this.isWhole || canSee(own)) {
      put(shapes, rect, place, own);
    }
    return ink;
  }
  toggle(part: Part, cell: Cell, { track, knob }: Switch, shapes: Shapes): Color {
    const { look, place } = cell;
    const to = this.stateOf(part, cell);
    if (!to) {
      return look.ink;
    }
    // Its knob has the color of the edge, also where the track has none. So on the way, there always is one.
    const made = { ...look, line: 1, round: SWITCH.high / 2 };
    const [all, ink] = this.glide(part, { ...cell, look: made }, to);
    const { line, wrong } = look;
    // Whatever has a side and goes in is the knob. And an edge gets thicker on the way to what is wrong.
    const thin = (one: number): number =>
      line + ((one - 1) * (wrong.line - line)) / (wrong.line - 1);
    const flat = all.map((one, k) => (k === LINE ? thin(one) : k === THICK ? 0 : one));
    if (this.isWhole || canSee(flat)) {
      put(shapes, track, place, flat);
    }
    this.knob(cell, knob, to, all, shapes);
    return ink;
  }
  sign(part: Part, cell: Cell, outer: Rect, shapes: Shapes): Color {
    const { at, look, place, sign } = cell;
    const to = this.stateOf(part, cell);
    if (!to) {
      return look.ink;
    }
    const round = sign === "radio" ? RADIO.size / 2 : TICK.round;
    const made = { ...look, line: 1, round };
    const [all, ink] = this.glide(part, { ...cell, look: made }, to);
    const { line, wrong, states } = look;
    const thin = (one: number): number =>
      line + ((one - 1) * (wrong.line - line)) / (wrong.line - 1);
    const flat = all.map((one, k) => (k === LINE ? thin(one) : k === THICK ? 0 : one));
    if (this.isWhole || canSee(flat)) {
      put(shapes, outer, place, flat);
    }
    const given = part.given[at];
    if (isOn(cell, given)) {
      const mark = flatOf(
        isOff(cell, given)
          ? (states?.off.edge ?? look.off.edge)
          : (states?.on.edge ?? look.on.edge),
      );
      if (sign === "radio") {
        const inset = (RADIO.size - RADIO.dot) / 2;
        const dot = { x: outer.x + inset, y: outer.y + inset, wide: RADIO.dot, high: RADIO.dot };
        shapes.box(dot, { place, fill: mark, round: RADIO.dot / 2 });
      } else {
        shapes.box(outer, { place, fill: 0, edge: mark, line: 2, isCheck: true });
      }
    }
    return ink;
  }
  /** Its line glides from one state to the next, and its knob comes toward the hand and goes back as that of a switch does. */
  slider(part: Part, cell: Cell, { line, bar, knob }: Slide, shapes: Shapes): void {
    const own = seenIn(cell);
    const { look, place } = own;
    const to = this.stateOf(part, own);
    if (!to || !look.states) {
      return;
    }
    const { on, off, wrong } = look.states;
    const [all] = this.glide(part, own, to);
    const round = line.high / 2;
    put(
      shapes,
      ...([line, place] as const),
      all.map((one, k) => (k === ROUND ? round : k === THICK ? 0 : one)),
    );
    if (bar && knob) {
      const edge = flatOf(to.edge);
      const fill = to === off ? edge : flatOf(on.fill);
      shapes.box(bar, { place, fill, round: bar.high / 2 });
      const ink = to === off || to === wrong ? edge : flatOf(on.edge);
      this.knob(own, knob, to, dyed(all, ink), shapes);
    }
  }
  edge(part: Part, cell: Cell, rect: Rect, shapes: Shapes): void {
    const { look, place } = cell;
    const state = this.stateOf(part, cell);
    if (!look.states || !state) {
      return;
    }
    const { rest } = look.states;
    const now = isScroller(cell) ? this.numbersFor(rest, look) : this.now(part, cell, state)[0];
    const own = onlyEdge(now);
    if (this.isWhole || canSee(own)) {
      put(shapes, rect, place, own);
    }
  }
  /** The knob of a switch on its way to this state, which has these numbers right now. */
  protected knob({ place }: Cell, rect: Rect, _to: Settled, all: Numbers, shapes: Shapes): void {
    const { [VIA]: fill = 0 } = all;
    shapes.box(rect, { place, fill, round: rect.high / 2 });
  }
  /** What one sees of a box when a picture lies on it. */
  protected covered(all: Numbers): Numbers {
    return onlyAround(all);
  }
  /** What a state looks like, as numbers. */
  protected numbersOf(state: Settled, look: Cell["look"]): Numbers {
    return numbersOf(state, look);
  }

  private numbersFor(state: Settled, look: Cell["look"]): Numbers {
    const known = this.known.get(state) ?? this.numbersOf(state, look);
    this.known.set(state, known);
    return known;
  }
  protected stateOf(part: Part, cell: Cell): Settled | undefined {
    const { at, look } = cell;
    const { states } = look;
    if (!states || isOff(cell, part.given[at])) {
      return states?.off;
    }
    // Whatever somebody has chosen stays like that, also under the mouse. And so does what is wrong.
    const isTurned = isOn(cell, part.given[at], part);
    if (canBeWrong(cell) && isWrong(part.given[at])) {
      return isTurned ? states.wrongOn : states.wrong;
    }
    if (isTurned) {
      return states.on;
    }
    const isIt = (spot: Spot | undefined): boolean => spot?.part === part && spot.at === at;
    const [isOver, isHeld] = [this.hovered.some(isIt), isIt(this.held)];
    const { rest, hover, press, both } = states;
    return (
      (isOver && isHeld ? both : undefined) ??
      (isHeld ? press : undefined) ??
      (isOver ? hover : undefined) ??
      rest
    );
  }
  /** What a box looks like at this moment, and its words. */
  protected now(part: Part, cell: Cell, to: Settled): readonly [Numbers, Color] {
    return this.glide(part, cell, to);
  }
  private glide(part: Part, { at, look }: Cell, to: Settled): readonly [Numbers, Color] {
    const { states } = look;
    const goal = this.numbersFor(to, look);
    if (!states || !canGlide(states)) {
      return [goal, to.ink];
    }
    const known = this.before.get(at);
    const isHeld = to === states.press || to === states.both;
    const [from, ink] = known ? this.on(known, look) : [goal, to.ink];
    const glide: Glide =
      known?.to === to
        ? known
        : { to, from, ink, start: this.time, ms: known ? states.ms[isHeld ? 1 : 0] : 0 };
    this.glides.get(part)?.set(at, glide);
    return this.on(glide, look);
  }
  private on(glide: Glide, look: Cell["look"]): readonly [Numbers, Color] {
    const part = ease(this.partOf(glide));
    const { from, to, ink } = glide;
    return [mix(from, this.numbersFor(to, look), part), mixColor(ink, to.ink, part)];
  }
  private partOf({ start, ms }: Glide): number {
    return ms === 0 ? 1 : Math.min(1, Math.max(0, (this.time - start) / ms));
  }
}
/** The box of a slider shows nothing itself. So this is one with the look of what one sees in there. */
const seenIn = (cell: Cell): Cell => (cell.slide ? { ...cell, look: cell.slide } : cell);
/** The middle color of an edge. */
const VIA = 4;
/** With another color for its edge. */
const dyed = (all: Numbers, edge: Color): Numbers =>
  all.map((one, k) => (k > 2 && k < 6 ? edge : one));
const withoutEdge = (all: Numbers): Numbers => dyed(all, 0);
/** Only its shadow and its light. */
const onlyAround = (all: Numbers): Numbers => all.map((one, k) => (k < 6 ? 0 : one));
/** Only its edge: no fill, no shadow, no light and no side. */
const onlyEdge = (all: Numbers): Numbers =>
  all.map((one, k) => (k < 3 || k === 6 || k === 7 || k === THICK ? 0 : one));
