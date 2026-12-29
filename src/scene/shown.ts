// All that one sees of a scene: what stands there as time goes on, in the colors of the look, and what an app draws on its floor.
import type { Lights } from "#engine/lights";
import type { Id } from "#engine/list";
import type { SketchRoom } from "#engine/sketch";
import type { SceneOptions, SceneFloor } from "#scene/given";
import { type Air, airOf } from "#scene/glass";
import { Kept, type Layer } from "#scene/kept";
import { type Asked, Picture } from "#scene/picture";
import { spotOn } from "#scene/plots";
import { Town } from "#scene/town";
import type { Paper } from "#skin/skin";

/** What has gone by between two pictures. */
export interface Passed {
  /** So far things move on, in milliseconds, and so much time that really was. */
  readonly after: number;
  readonly all: number;
  /** Nothing is on its way: all of it is there at once. */
  readonly isAtOnce: boolean;
}
type Look = Omit<Asked, "town" | "air" | "own">;
/**
 * Whom somebody means can be gone by now, or never have been there, as with an old address. Then nobody means anything, and nothing gets
 * pale for that.
 */
function onlyThere(look: Look): Look {
  const { given, pointed } = look;
  const isThere = (id: Id | undefined): boolean =>
    id !== undefined && given.things.some((one) => one.id === id);
  return {
    ...look,
    ...{ pointed: isThere(pointed) ? pointed : undefined },
    given:
      given.chosen === undefined || isThere(given.chosen) ? given : { ...given, chosen: undefined },
  };
}

export class Shown {
  readonly picture = new Picture();
  private readonly town: Town;
  private readonly kept = new Kept();
  private paper: Paper | undefined;
  private air: Air | undefined;
  /** How often an app has drawn on the floor, and when it wants to do that again. */
  private turn = 0;
  private due: number | undefined;
  constructor(around: number) {
    this.town = new Town(around);
  }

  /** What there is from here on, and in which colors. */
  follow(given: SceneOptions, { paper }: Pick<SketchRoom, "paper">, isOther: boolean): void {
    const isDyed = paper !== this.paper;
    if (isDyed) {
      [this.paper, this.air] = [paper, airOf(paper)];
    }
    if (isOther || isDyed) {
      this.town.aim(given, paper);
    }
  }
  /** Says after how many milliseconds there has to be another picture. With `isAtOnce`, nothing is on its way. */
  draw(shapes: Lights, asked: Look, passed: Passed, room: SketchRoom): number | undefined {
    const { town, picture } = this;
    const look = onlyThere(asked);
    const { given, pointed } = look;
    const { after, all: since, isAtOnce } = passed;
    const lit = pointed ?? given.chosen;
    if (isAtOnce) {
      town.settle(lit, since);
    }
    const isMoving = !isAtOnce && town.advance(after, since, lit);
    const isComing = picture.draw(shapes, this.asked(look, room), after, room);
    const own =
      given.draw && this.due !== undefined ? Math.max(0, this.due - room.time) : undefined;
    const next = [isMoving || isComing ? 0 : undefined, town.next, own].filter(
      (one) => one !== undefined,
    );
    return next.length > 0 ? Math.min(...next) : undefined;
  }
  html(asked: Look, room: SketchRoom): string {
    const { town } = this;
    const look = onlyThere(asked);
    this.follow(look.given, room, true);
    town.settle(look.pointed ?? look.given.chosen);
    town.forget();
    return this.picture.html(this.asked(look, room), room);
  }
  private asked(look: Look, room: SketchRoom): Asked {
    const { town, paper } = this;
    return {
      ...look,
      town,
      air: this.air ?? airOf(paper ?? room.paper),
      own: this.ownOf(look.given, room),
    };
  }
  /** An app only draws when it's time for that, or when it gives another function. */
  private ownOf({ draw }: SceneOptions, { time, isCalm }: SketchRoom): Layer | undefined {
    if (!draw) {
      return undefined;
    }
    this.turn += this.due !== undefined && time >= this.due ? 1 : 0;
    const ground: SceneFloor = {
      ...{ time, isCalm, isNight: this.air?.isNight ?? false },
      on: (at, id) => spotOn(this.town.land, at, id),
    };
    return {
      ...{ kept: this.kept, of: [draw, this.turn, this.town.land, this.air] },
      draw: (pen) => {
        const after = draw(pen, ground);
        this.due = after === undefined ? undefined : time + after;
      },
    };
  }
}
