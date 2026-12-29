// All that stands in a scene right now, where each of it is on its way to, and what was there a short while ago. Everything keeps
// its place. What is new rises out of the floor, what is gone sinks into it, and nothing else moves for that.
import type { Id } from "#engine/list";
import type { Spot } from "#engine/shape";
import { type Given, isTower, type Pane, type Thing, type Tower, type Wire } from "#scene/given";
import { colorsOf } from "#scene/glass";
import { Ground } from "#scene/ground";
import { Loose } from "#scene/loose";
import type { Feet } from "#scene/order";
import {
  DEEP,
  insideOf,
  type Laid,
  type Land,
  landOf,
  plotsOf,
  spotOn,
  tallOf,
  WIDE,
} from "#scene/plots";
import { type Aim, Standing } from "#scene/tower";
import type { Color, Paper } from "#skin/skin";

/** When a page opens, the scene rises from the front to the back: the first ones after so long, and the last ones so much later. */
const [FIRST, LAST] = [120, 700];
const kindOf = ({ kind = "rest" }: Thing): string => kind;

export class Town {
  readonly towers = new Map<Id, Standing>();
  readonly loose = new Map<Id, Loose>();
  land: Land = { plots: [], each: 1 };
  private readonly grounds = new Map<Id, Ground>();
  private isOpen = false;
  /** Which way one looks over the floor when the page opens, from above. */
  private readonly ahead: readonly [x: number, z: number];
  /** `around` says from where somebody looks at first, in degrees. */
  constructor(around: number) {
    const turn = (around * Math.PI) / 180;
    this.ahead = [-Math.sin(turn), Math.cos(turn)];
  }

  /** This is what there is from now on. */
  aim(given: Given, paper: Paper): void {
    const { things } = given;
    const colors = colorsOf(paper, things.map(kindOf));
    const inkOf = (thing: Thing): Color =>
      (thing.calls ? paper.alarm : undefined) ?? colors.get(kindOf(thing)) ?? paper.ink;
    this.land = landOf(plotsOf(given), this.ahead[0] < 0);
    const homes = this.homesFor(things.filter(isTower));
    const here = new Set(things.map(({ id }) => id));
    for (const one of [...this.towers.values(), ...this.loose.values()]) {
      one.isGone ||= !here.has(one.id);
    }
    for (const laid of this.land.plots) {
      const home = laid.plot.id;
      for (const [thing, feet] of this.arrange(laid, homes.get(home) ?? [])) {
        this.stand({ thing, home, feet, tall: tallOf(given, thing.high), ink: inkOf(thing) });
      }
    }
    for (const one of this.towers.values()) {
      one.isForgotten ||= one.isGone && !homes.has(one.home);
    }
    for (const thing of things) {
      if (!isTower(thing)) {
        this.put(thing, inkOf(thing));
      }
    }
    this.isOpen = true;
  }
  /** All towers, by their plots. Whoever says nothing about that, or something that isn't there, gets the largest one. */
  private homesFor(towers: readonly Tower[]): ReadonlyMap<Id, readonly Tower[]> {
    const homes = new Map(this.land.plots.map(({ plot }) => [plot.id, [] as Tower[]]));
    const largest = this.land.plots.at(-1)?.plot.id ?? "";
    for (const tower of towers) {
      (homes.get(tower.on ?? largest) ?? homes.get(largest))?.push(tower);
    }
    return homes;
  }
  private put(thing: Wire | Pane, ink: Color): void {
    const on = (spot: Spot): Spot => spotOn(this.land, spot, thing.on);
    const known = this.loose.get(thing.id);
    known?.aim(thing, ink, on);
    this.loose.set(thing.id, known ?? new Loose(thing, ink, on));
  }
  /** Where each of these towers stands on this plot. */
  private arrange(laid: Laid, own: readonly Tower[]): readonly (readonly [Tower, Feet])[] {
    const { id } = laid.plot;
    const inside = insideOf(laid);
    const [wide, deep] = [inside.right - inside.left, inside.far - inside.near];
    const floor = { wide, deep, holds: (wide * deep) / this.land.each };
    const ground = this.grounds.get(id) ?? new Ground(floor, this.ahead);
    this.grounds.set(id, ground);
    // At first, the high ones get the places at the back. There they hide less.
    const first = this.isOpen ? own : [...own].sort((a, b) => b.high * b.floor - a.high * a.floor);
    const gone = new Set([...this.towers.values()].flatMap((one) => (one.isGone ? [one.id] : [])));
    const takes = first.map((thing) => ({ id: thing.id, size: Math.max(1e-9, thing.floor) }));
    const feet = ground.arrange(takes, floor, gone);
    for (const one of this.towers.values()) {
      one.isForgotten ||= one.isGone && one.home === id && !ground.has(one.id);
    }
    return own.flatMap((thing) => {
      const at = feet.get(thing.id);
      return at ? [[thing, moved(at, inside)] as const] : [];
    });
  }
  private stand(aim: Aim): void {
    const known = this.towers.get(aim.thing.id);
    if (known) {
      known.aim(aim);
    } else {
      this.towers.set(aim.thing.id, new Standing(aim, this.isOpen ? 0 : this.waitFor(aim.feet)));
    }
  }
  /** What stands right in front rises first. */
  private waitFor({ left, right, near, far }: Feet): number {
    const [dx, dz] = this.ahead;
    const most = (WIDE / 2) * Math.abs(dx) + (DEEP / 2) * Math.abs(dz);
    const away = (((left + right) / 2) * dx + ((near + far) / 2) * dz) / most;
    return FIRST + (LAST * (away + 1)) / 2;
  }

  /** Everything is where it belongs, at once. `lit` is what somebody points at, and so much time has gone by since the last time. */
  settle(lit?: Id, passed = 0): void {
    for (const all of [this.towers, this.loose]) {
      for (const [id, one] of all) {
        one.settle(lit !== undefined && id !== lit, passed);
        if (one.isOver) {
          all.delete(id);
        }
      }
    }
  }
  /** Nobody sees any more where something was. */
  forget(): void {
    for (const all of [this.towers, this.loose]) {
      for (const [id, one] of all) {
        if (one.isGone) {
          all.delete(id);
        }
      }
    }
  }
  /** Time goes on. `lit` is what somebody points at. Says whether anything still moves. */
  advance(after: number, passed: number, lit: Id | undefined): boolean {
    let isMoving = false;
    const isPale = (id: Id): boolean => lit !== undefined && id !== lit;
    for (const [id, one] of this.towers) {
      isMoving = one.advance(after, passed, isPale(id)) || isMoving;
      if (one.isOver) {
        this.towers.delete(id);
      }
    }
    for (const [id, one] of this.loose) {
      isMoving = one.advance(after, isPale(id)) || isMoving;
      if (one.isOver) {
        this.loose.delete(id);
      }
    }
    return isMoving;
  }
  /** After so many milliseconds, one of the outlines gets paler. */
  get next(): number | undefined {
    const all = [...this.towers.values()].flatMap(({ next }) => next ?? []);
    return all.length > 0 ? Math.min(...all) : undefined;
  }
}
/** A place on a plot, as a place in the whole scene. */
const moved = ({ left, right, near, far }: Feet, by: Feet): Feet => ({
  ...{ left: left + by.left, right: right + by.left },
  ...{ near: near + by.near, far: far + by.near },
});
