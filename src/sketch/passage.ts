// The way from one page to the next, for what lies behind them. What stands there now sinks into the floor while the eye is already
// on its way, and then the next one rises out of it. When both changed at once, one would see through each of them. Whoever turns
// around halfway goes back the same way.
import type { Lights } from "#engine/lights";
import { AT_REST, type Live, type Passing, type SketchRoom, type Stance } from "#engine/sketch";
import { eased } from "#sketch/way";

/** In milliseconds, all of it. Until here, the first one goes, and from here on, the second one comes. */
const [TAKES, TURNS] = [1100, 0.42];
/** For so long after that, the boxes of the page come. */
const COMES = 0.25;
/** Whoever hasn't drawn for a while doesn't make up for that. */
const LONG = 100;

const mix = (from: number, to: number, part: number): number => from + (to - from) * part;
function between(from: Stance, to: Stance, part: number): Stance {
  // By the shorter way around.
  const turn = from.turn - Math.round((from.turn - to.turn) / 360) * 360;
  return {
    ...{ turn: mix(turn, to.turn, part), above: mix(from.above, to.above, part) },
    middle: [mix(from.middle[0], to.middle[0], part), mix(from.middle[1], to.middle[1], part)],
    scale: mix(from.scale, to.scale, part),
  };
}

export class Passage {
  private readonly from: Live;
  private readonly to: Live;
  /** From 0, where one only sees the first one, to 1. */
  private at = 0;
  private isBack = false;
  private time: number | undefined;
  private shown: Live;
  constructor(from: Live, to: Live) {
    [this.from, this.to, this.shown] = [from, to, from];
  }
  /** The one that somebody is on their way to. */
  get target(): Live {
    return this.isBack ? this.from : this.to;
  }
  /** Where they come from. */
  get source(): Live {
    return this.isBack ? this.to : this.from;
  }
  turn(): void {
    this.isBack = !this.isBack;
  }
  get isOver(): boolean {
    return this.at === (this.isBack ? 0 : 1);
  }
  /** How much one sees of the boxes of the page: nothing, until what was there before is gone. */
  get much(): number {
    const far = this.isBack ? TURNS - this.at : this.at - TURNS;
    return this.time === undefined ? 0 : Math.max(0, Math.min(1, far / COMES));
  }
  /** Says after how many milliseconds there has to be another picture. */
  draw(shapes: Lights, room: SketchRoom): number | undefined {
    const after = Math.min(LONG, Math.max(0, room.time - (this.time ?? room.time)));
    this.time = room.time;
    const by = after / TAKES;
    this.at = this.isBack ? Math.max(0, this.at - by) : Math.min(1, this.at + by);
    const isFirst = this.at < TURNS;
    const live = isFirst ? this.from : this.to;
    if (live !== this.shown) {
      const { tag } = shapes;
      shapes.clear();
      [shapes.tag, this.shown] = [tag, live];
    }
    // The boxes of a page that is gone are gone as well.
    const own = live === this.target ? room : { ...room, ...AT_REST };
    const next = live.draw(shapes, { ...own, passing: this.passingIn(room, isFirst) });
    return this.isOver ? next : 0;
  }
  private passingIn(room: SketchRoom, isFirst: boolean): Passing | undefined {
    const [one, other] = [this.from.stand?.(room), this.to.stand?.(room)];
    if (this.isOver || !one || !other) {
      return undefined;
    }
    // The first one goes faster and faster, and the second one comes quickly and then slows down. So there's hardly a moment
    // without any of them.
    const much = isFirst ? 1 - (this.at / TURNS) ** 2 : 1 - ((1 - this.at) / (1 - TURNS)) ** 3;
    return { ...between(one, other, eased(this.at)), much };
  }
}
