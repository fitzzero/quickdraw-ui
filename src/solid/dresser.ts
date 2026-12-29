// Draws the boxes of a page of which some have a thickness, and knows how far each of them has come toward the hand. That
// glides from one state of a box to the next, as its colors do.
import type { Hand, Mouse, Raised, Shot, Spot } from "#engine/flesh";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Rect, Shapes } from "#engine/shape";
import { Tailor } from "#flesh/dresser";
import { type Numbers, numbersOf, put, THICK } from "#flesh/numbers";
import type { Color, Settled } from "#skin/skin";
import { ABOVE, knobOf, LINE } from "#solid/knob";
import { type Come, raise } from "#solid/raise";
import { inSteps } from "#solid/steps";

/** Behind the numbers of a flat box: how far it has come, and by how much it leans. They glide as well. */
const RISES = THICK + 1;
/** Among those: how far its shadow falls, and how soft that is. */
const [FALLS, SOFT] = [12, 13];
/** With each pixel that it comes nearer, its shadow gets softer by so many. */
const SOFTER = 1.5;

export class Carpenter extends Tailor {
  /** For each part the boxes that aren't at rest, by their numbers. */
  private readonly come = new WeakMap<Part, Map<number, Come>>();
  private isCalm = false;
  /** Where the mouse was when it was last on the page. */
  private mouse: Mouse | undefined;
  /** What had come in the last picture. */
  private raised: readonly Raised[] = [];

  override begin(time: number, isWhole: boolean, isCalm = false): void {
    super.begin(time, isWhole);
    this.isCalm = isCalm;
  }
  override open(part: Part): void {
    super.open(part);
    this.come.set(part, new Map());
  }

  // --- one box

  protected override numbersOf(state: Settled, look: Cell["look"]): Numbers {
    const { rises = 0, leans = 0 } = state;
    // Whoever presses without having the mouse on it does so with a finger. There's nothing to lean to.
    return [...super.numbersOf(state, look), rises, state === look.states?.press ? 0 : leans];
  }
  protected override now(part: Part, cell: Cell, to: Settled): readonly [Numbers, Color] {
    const [all, ink] = super.now(part, cell, to);
    const [rises, leans] = this.comes(all, to);
    if (rises !== 0 || leans !== 0) {
      this.come.get(part)?.set(cell.at, [rises, leans]);
    }
    return [rises === 0 ? all : risen(all, rises), ink];
  }
  /** Whoever wants less motion sees nothing come or lean. And what somebody presses goes in at once. */
  private comes(all: Numbers, { rises: goal = 0 }: Settled): Come {
    const [rises = 0, leans = 0] = all.slice(RISES);
    return this.isCalm ? [Math.min(0, goal), 0] : [rises, leans];
  }
  /** Below a picture, one still sees the side of its box. */
  protected override covered(all: Numbers): Numbers {
    const { [THICK]: thick = 0 } = all;
    return thick > 0 ? all.map((one, k) => (k === THICK ? -thick : one)) : super.covered(all);
  }
  /** It stands on its track, and goes into that while somebody presses. One that nobody can use lies in it. */
  protected override knob(cell: Cell, rect: Rect, to: Settled, all: Numbers, shapes: Shapes): void {
    const { place, look } = cell;
    if (to === look.states?.off) {
      super.knob(cell, rect, to, all, shapes);
      return;
    }
    // One that is on stands out as far as one that is off.
    const rises = to === look.states?.on ? 0 : this.comes(all, to)[0];
    const { 3: edge = 0, [THICK]: thick = 0 } = all;
    const made = { line: LINE, round: rect.high / 2, thick: sideOf(thick, rises) };
    const knob = numbersOf(knobOf({ ...to, edge }, rises), made);
    put(shapes, { ...rect, y: rect.y - rises - ABOVE }, place, knob);
  }

  // --- a whole picture

  /** What has come toward the hand lies over all others, but for the rows that glide over that. In the HTML, that's the same. */
  inOrder(rows: readonly Part[]): readonly Part[] {
    const upOf = (row: Part): number => Math.max(0, this.come.get(row)?.get(0)?.[0] ?? 0);
    const levelOf = ({ glide }: Part): number => glide?.level ?? 0;
    return rows.some((row) => upOf(row) > 0)
      ? [...rows].sort((one, other) => levelOf(one) - levelOf(other) || upOf(one) - upOf(other))
      : rows;
  }
  isLeaning(): boolean {
    const goes = ({ part, at }: Spot): boolean =>
      (this.stateOf(part, part.list.cells[at] as Cell)?.leans ?? 0) > 0;
    return !this.isCalm && this.hovered.some(goes);
  }
  raise(shot: Shot, { mouse = this.mouse, isMoving, ...hand }: Hand): readonly Raised[] {
    this.mouse = mouse;
    const raised = raise(shot, { ...hand, comeOf: (part) => this.come.get(part), mouse });
    this.raised = inSteps(raised, this.raised, isMoving);
    return this.raised;
  }
}
/** Its shadow stays where the page is, however far it comes. And when it goes in, one sees less of its side. */
function risen(all: Numbers, rises: number): Numbers {
  const { [FALLS]: falls = 0, [SOFT]: soft = 0, [THICK]: thick = 0 } = all;
  const now = [...all];
  now[FALLS] = falls + rises;
  now[SOFT] = soft + Math.max(0, rises) * SOFTER;
  now[THICK] = sideOf(thick, rises);
  return now;
}
/** So much one still sees of a side when the box goes so far into the page. */
const sideOf = (thick: number, rises: number): number => Math.max(0, thick + Math.min(0, rises));
