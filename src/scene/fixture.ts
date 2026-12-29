// For the tests of a scene: a small harbour, and a page that shows it for as long as a test wants.
import type { Id } from "#engine/list";
import { Lights } from "#engine/lights";
import type { Point } from "#engine/shape";
import type { Heard, Live, Placing, SketchRoom } from "#engine/sketch";
import type { SceneOptions, Tower } from "#scene/given";
import { scene as sceneOf } from "#scene/scene";
import { bones } from "#skin/bones";
import { inside } from "#sketch/fixture";

const scene = inside(sceneOf);

const towerOf = (id: string, on: string, high: number, floor: number): Tower => ({
  ...{ id, name: id, on, high, floor },
  kind: id.startsWith("crane") ? "crane" : "boat",
});
export const HARBOUR: SceneOptions = {
  says: "A small harbour",
  most: 8,
  plots: [
    { id: "pier", name: "Pier", size: 60 },
    { id: "yard", name: "Yard", size: 20 },
  ],
  things: [
    towerOf("crane 1", "pier", 5.4, 3),
    towerOf("crane 2", "pier", 1.1, 2),
    towerOf("ferry", "pier", 3.1, 4.2),
    towerOf("night boat", "pier", 0.9, 6),
    towerOf("shed", "yard", 0.4, 1),
    towerOf("train", "yard", 0.2, 2),
  ],
};

/** A page with one scene on it. */
export class Page {
  time = 0;
  isCalm = false;
  isFlat = false;
  wide = 900;
  readonly shapes = new Lights();
  readonly live: Live;
  /** The names that are there, with their places. */
  readonly names = new Map<Id, Placing & { readonly at: Point }>();
  readonly signs = new Map<Id, Point>();
  /** When it wants to be drawn again, and how often it wanted that. */
  next: number | undefined;
  woken = 0;
  private readonly given: SceneOptions;
  constructor(given: SceneOptions) {
    this.given = given;
    this.live = scene(given).open(() => {
      this.woken += 1;
    });
  }
  get room(): SketchRoom {
    const { time, isCalm, isFlat, wide } = this;
    return {
      ...{ wide, high: 600, time, isCalm, isFlat, paper: bones.paper },
      place: (name, at, how = {}) => {
        if (name === "Thing") {
          this.names.set(how.id ?? "", { ...how, at });
        } else {
          this.signs.set(how.id ?? "", at);
        }
      },
      sizeOf: (_, id) => ({ wide: 20 + String(id).length * 7, high: 20 }),
      rectOf: () => ({ x: 200, y: 50, wide: 500, high: 500 }),
    };
  }
  /** Lets so much time go by, and draws all pictures in it. */
  pass(milliseconds: number): this {
    const end = this.time + milliseconds;
    this.draw();
    while (this.time < end) {
      this.time = Math.min(end, this.time + 16);
      this.draw();
    }
    return this;
  }
  draw(): this {
    this.names.clear();
    this.signs.clear();
    this.next = this.live.draw(this.shapes, this.room);
    return this;
  }
  give(change: Partial<SceneOptions>): boolean | undefined {
    return this.live.take(scene({ ...this.given, ...change }));
  }
  hear(heard: Heard): boolean {
    return this.live.hear?.(heard) === true;
  }
  /** The mouse is here now. */
  point(at: Point | undefined): this {
    this.hear({ does: "point", at });
    return this;
  }
  key(key: string, isShift = false): boolean {
    return this.hear({ does: "key", key, isShift, isAlt: false });
  }
}
