// One picture of a scene, with its names, for the engine or for a browser. Whoever wants to know what is below a hand asks here,
// because only this knows what one has seen last.
import type { Id } from "#engine/list";
import type { Lights } from "#engine/lights";
import type { Point } from "#engine/shape";
import type { SketchRoom } from "#engine/sketch";
import { Flags, namedIn, placeSigns } from "#scene/flags";
import type { SceneOptions } from "#scene/given";
import { layersOf, type Made, newFloor } from "#scene/layers";
import { Pile, svgOf } from "#scene/pile";
import { type Seen, seenFrom, type Sight } from "#scene/seen";
import { nextTo, thingAt } from "#scene/under";

/** What there is, and from where one looks at it. */
export interface Asked extends Sight, Pick<Made, "town" | "air" | "own"> {
  readonly given: SceneOptions;
  readonly pointed: Id | undefined;
}
export class Picture {
  private readonly pile = new Pile();
  private readonly floor = newFloor();
  private readonly flags = new Flags();
  private last: Seen | undefined;

  /** `after` is how much time has gone by since the last one. Says whether some names are still about to come. */
  draw(shapes: Lights, asked: Asked, after: number, room: SketchRoom): boolean {
    const seen = this.see(asked, after, room);
    this.pile.into(shapes, this.layers(asked, seen));
    shapes.camera = seen.camera;
    return this.flags.isComing;
  }
  /** The same for a browser. */
  html(asked: Asked, room: SketchRoom): string {
    const seen = this.see(asked, 0, room);
    return svgOf(this.layers(asked, seen), seen.camera, room);
  }
  /** What there is to see, with all names at their places. */
  private see(asked: Asked, after: number, room: SketchRoom): Seen {
    const { given, town, pointed, air } = asked;
    const { flags } = this;
    const seen = seenFrom(town, asked);
    this.last = seen;
    const all = [...town.towers.values(), ...town.loose.values()];
    const words = { words: given.words, ...room };
    flags.place(
      namedIn(all, given, pointed, (id) => flags.has(id)),
      seen,
      after,
      words,
    );
    const signs = { ...words, full: town.full, alarm: air.alarm };
    placeSigns(town.land.plots, seen, flags.areas, signs);
    return seen;
  }
  private layers({ town, air, own }: Asked, seen: Seen): ReturnType<typeof layersOf> {
    const { floor, flags } = this;
    return layersOf({ town, air, own, floor, flagOf: (id) => flags.of(id) }, seen);
  }

  /** What is at a point of the page: a name, or whatever one sees there. */
  thingAt(at: Point): Id | undefined {
    return this.flags.at(at) ?? (this.last && thingAt(this.last, at));
  }
  nextTo(from: Id | undefined, way: Point): Id | undefined {
    return this.last && nextTo(this.last, from, way);
  }
}
