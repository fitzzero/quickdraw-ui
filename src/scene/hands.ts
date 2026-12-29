// What a hand does with a scene. The mouse, a finger, the keys and a screen reader all lead to the same few things: somebody is at
// one, they press it, or they pull all of it around.
import type { Id } from "#engine/list";
import type { Point } from "#engine/shape";
import type { Heard, Pressed } from "#engine/sketch";
import type { SceneOptions } from "#scene/given";
import { thingTold } from "#scene/told";

/** What a scene is asked and told. */
export interface Doing {
  readonly given: SceneOptions;
  /** What one sees at a point, and what is next in a direction. */
  readonly thingAt: (at: Point) => Id | undefined;
  readonly nextTo: (from: Id | undefined, way: Point) => Id | undefined;
  /** Somebody pulls it around by so many pixels. */
  readonly pull: (by: Point) => void;
  /** To the front, or back into its depth. */
  readonly turn: () => void;
}
/** A press goes nowhere. A finger trembles more than a mouse. */
const [STILL, STILL_FINGER] = [4, 10];
/** With one press of a key, all of it turns as much as when a hand pulls it by so many pixels. */
const TURNS = 47;
const WAYS: Readonly<Record<string, Point>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

interface Down {
  readonly id: number;
  readonly from: Point;
  last: Point;
  readonly isMouse: boolean;
  /** It has gone somewhere since then, so it's no press. */
  isPull: boolean;
}
export class Hands {
  /** Where the mouse is, or a finger while it's down. */
  private hand: Point | undefined;
  private isFinger = false;
  private down: Down | undefined;
  /** What is below the hand, and at what somebody is with the keys. */
  private below: Id | undefined;
  keyed: Id | undefined;
  /** What code has heard of last. */
  private said: Id | undefined;
  private readonly scene: Doing;
  constructor(scene: Doing) {
    this.scene = scene;
  }
  get isPointing(): boolean {
    return this.hand !== undefined && this.down?.isPull !== true;
  }
  /** What somebody is at. While they pull, that's nothing. */
  get pointed(): Id | undefined {
    return this.down?.isPull ? undefined : (this.below ?? this.keyed);
  }
  /** The scene only leans toward a mouse, and not while somebody pulls it. */
  get mouse(): Point | undefined {
    return this.isFinger || this.down?.isPull ? undefined : this.hand;
  }
  /** Looks again what is below the hand. */
  look(): void {
    const { hand, scene } = this;
    this.below = hand && this.isPointing ? scene.thingAt(hand) : undefined;
    if (this.below !== undefined) {
      this.keyed = undefined;
    }
    this.say();
  }
  private say(): void {
    const { pointed, scene } = this;
    if (pointed !== this.said) {
      this.said = pointed;
      scene.given.onPoint?.(pointed);
    }
  }
  private press(id: Id | undefined): boolean {
    const { onPress } = this.scene.given;
    if (id === undefined || !onPress) {
      return false;
    }
    onPress(id);
    return true;
  }

  /** Says whether it was for the scene. */
  hear(heard: Heard): boolean {
    switch (heard.does) {
      case "point":
        this.hand = heard.at;
        this.look();
        return true;
      case "key":
        return this.key(heard);
      case "told":
        return this.tell(heard);
      case "wheel":
        return false;
      default:
        this.finger(heard);
        return true;
    }
  }
  private finger({ does, at, id, isMouse }: Pressed): void {
    const { down, scene } = this;
    if (does === "down") {
      this.isFinger = !isMouse;
      this.down = { id, from: at, last: at, isMouse, isPull: false };
      return;
    }
    if (down?.id !== id) {
      return;
    }
    if (does === "move") {
      const far = Math.hypot(at[0] - down.from[0], at[1] - down.from[1]);
      down.isPull ||= scene.given.canTurn === true && far > (isMouse ? STILL : STILL_FINGER);
      if (down.isPull) {
        scene.pull([at[0] - down.last[0], at[1] - down.last[1]]);
      }
      down.last = at;
    } else {
      this.down = undefined;
      const far = Math.hypot(at[0] - down.from[0], at[1] - down.from[1]);
      if (does === "up" && !down.isPull && far <= (isMouse ? STILL : STILL_FINGER)) {
        this.press(scene.thingAt(at));
      }
    }
    this.look();
  }
  private key({ key, isShift, isAlt }: Extract<Heard, { does: "key" }>): boolean {
    const { scene } = this;
    const way = WAYS[key];
    if (way) {
      if (isShift || isAlt) {
        const canTurn = scene.given.canTurn === true;
        if (canTurn) {
          // The arrow says where one goes around it, and not where the scene goes.
          scene.pull([-way[0] * TURNS, -way[1] * TURNS]);
        }
        return canTurn;
      }
      return this.at(scene.nextTo(this.pointed, way));
    }
    if (key === "Enter" || key === " ") {
      return this.press(this.pointed);
    }
    if (key === "f" || key === "F") {
      scene.turn();
      return true;
    }
    const isAway = key === "Escape" && this.keyed !== undefined;
    if (isAway) {
      this.at(undefined);
    }
    return isAway;
  }
  /** Somebody is at this one with the keys. */
  private at(id: Id | undefined): boolean {
    [this.keyed, this.below] = [id, undefined];
    this.say();
    return true;
  }
  private tell({ name, isPress }: Extract<Heard, { does: "told" }>): boolean {
    const { id } = thingTold(this.scene.given, name) ?? {};
    return isPress ? this.press(id) : this.at(id);
  }
  /** Others stand there now. Nobody is at one that is gone, and no key presses that. */
  lose(): void {
    const { things } = this.scene.given;
    const isGone = (own: Id | undefined): boolean => !things.some(({ id }) => id === own);
    this.keyed = isGone(this.keyed) ? undefined : this.keyed;
    this.below = isGone(this.below) ? undefined : this.below;
    this.say();
  }
}
