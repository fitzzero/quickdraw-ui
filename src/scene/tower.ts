// One tower, from the moment when it rises out of the floor until nobody remembers it any more. Whatever changes about it glides
// there. It has a list of shapes for each of its parts, and those only change when it does.
import type { Id } from "#engine/list";
import type { Spot } from "#engine/shape";
import type { Tower } from "#scene/given";
import {
  type Air,
  type Body,
  drawLight,
  drawOutline,
  drawShade,
  drawThread,
  drawTower,
} from "#scene/glass";
import { Kept, type Layer } from "#scene/kept";
import type { Block, Feet } from "#scene/order";
import { highIn, TALL } from "#scene/plots";
import type { Color } from "#skin/skin";

/** What a tower wants to be: where it stands, how high it is, and its color. */
export interface Aim {
  readonly thing: Tower;
  /** The plot that it stands on. */
  readonly home: Id;
  readonly feet: Feet;
  readonly tall: number;
  readonly ink: Color;
}
/** In milliseconds: how long it takes to rise, how quickly it gets to another size, and how quickly it lights up. */
const [LIFE, GLIDES, LIGHTS] = [750, 180, 90];
/** So long one still sees where something was. It gets paler in steps, so nothing has to be drawn in between. */
const [OUTLINE, STEPS] = [60_000, 20];
/** A light on a roof blinks so often, and each time takes so long. After that, it stays on. */
const [BLINKS, BLINK, STAYS] = [3, 1400, 0.4];
/** What somebody points at is lit, and so much is left of all others. */
const PALE = 0.4;
/** Something that does very little glows less. From this part of the highest tower on, it glows with all of its color. */
const BUSY = 0.44;
/** So little one doesn't see any more. */
const LITTLE = 0.1;

/** On the way to another number: quick at first, and slow at the end. */
const nearer = (from: number, to: number, part: number, little: number): number =>
  Math.abs(to - from) < little ? to : from + (to - from) * part;
/** It rises a bit too high at first, and then it stands. */
const risen = (life: number): number =>
  Math.max(0, 1 + 2.2 * (life - 1) ** 3 + 1.2 * (life - 1) ** 2);
const SIDES = ["left", "right", "near", "far", "tall"] as const;
type Size = Record<(typeof SIDES)[number], number>;

/** The name above it: where its line goes from the roof, and how much one sees of it. */
export interface Flag {
  readonly to: Spot;
  readonly much: number;
}
export class Standing {
  thing: Tower;
  home: Id;
  private ink: Color;
  private readonly now: Size;
  private to: Size;
  /** From 0, below the floor, to 1. */
  private life = 0;
  /** It begins to rise only after that. */
  private wait: number;
  isGone = false;
  /** Something else stands there by now. So nobody remembers where it was. */
  isForgotten = false;
  /** So long it's gone, and so long it has been calling. */
  private since = 0;
  private called = 0;
  private lit = 1;
  private readonly kept = {
    body: new Kept(),
    top: new Kept(),
    shade: new Kept(),
    line: new Kept(),
  };

  constructor({ thing, home, feet, tall, ink }: Aim, wait: number) {
    [this.thing, this.home, this.ink, this.wait] = [thing, home, ink, wait];
    this.to = { ...feet, tall };
    this.now = { ...this.to };
  }
  get id(): Id {
    return this.thing.id;
  }
  /** It wants to be something else from here on. When it was about to go, it comes back. */
  aim({ thing, home, feet, tall, ink }: Aim): void {
    if (thing.calls && !this.thing.calls) {
      this.called = 0;
    }
    [this.thing, this.home, this.ink] = [thing, home, ink];
    [this.to, this.since] = [{ ...feet, tall }, 0];
    [this.isGone, this.isForgotten] = [false, false];
  }
  /** Everything about it has arrived. So much time has gone by since the last time. */
  settle(isPale: boolean, passed: number): void {
    Object.assign(this.now, this.to);
    [this.life, this.wait, this.lit] = [this.isGone ? 0 : 1, 0, isPale ? PALE : 1];
    [this.called, this.since] = [BLINKS * BLINK, this.isGone ? this.since + passed : 0];
  }
  /**
   * So much time has gone by. `passed` is all of it, and `after` only as much as one picture may move on. Says whether anything
   * about it still moves. It gets pale while somebody points at another one.
   */
  advance(after: number, passed: number, isPale: boolean): boolean {
    if (this.wait > 0) {
      this.wait -= after;
      return true;
    }
    const life = this.isGone ? 0 : 1;
    const by = after / LIFE;
    this.life = this.isGone ? Math.max(0, this.life - by) : Math.min(1, this.life + by);
    this.since = this.isGone && this.life === 0 ? this.since + passed : 0;
    this.called += this.life === 1 ? after : 0;
    const lit = nearer(this.lit, isPale ? PALE : 1, 1 - Math.exp(-after / LIGHTS), 0.01);
    let isMoving = this.life !== life || lit !== (isPale ? PALE : 1) || this.isBlinking;
    this.lit = lit;
    const part = 1 - Math.exp(-after / GLIDES);
    for (const side of SIDES) {
      this.now[side] = nearer(this.now[side], this.to[side], part, LITTLE);
      isMoving ||= this.now[side] !== this.to[side];
    }
    return isMoving;
  }
  private get isBlinking(): boolean {
    return this.thing.calls === true && !this.isGone && this.called < BLINKS * BLINK;
  }

  // --- where it is

  /** Nobody remembers it any more. */
  get isOver(): boolean {
    return this.isGone && this.life === 0 && (this.isForgotten || this.since >= OUTLINE);
  }
  /** One sees a tower, and not only where one was. */
  get isThere(): boolean {
    return this.life > 0.01;
  }
  /** One only sees where it was. */
  get isOutline(): boolean {
    return this.isGone && !this.isThere;
  }
  /** Somebody can mean it. */
  get isReady(): boolean {
    return !this.isGone && this.life > 0.5;
  }
  /** After so many milliseconds, its outline gets paler. */
  get next(): number | undefined {
    const step = OUTLINE / STEPS;
    return this.isGone && this.life === 0 ? step - (this.since % step) : undefined;
  }
  /** What it takes up right now, while one sees so much of the whole scene. */
  blockIn(much: number): Block {
    const { left, right, near, far, tall } = this.now;
    return { left, right, near, far, high: tall * risen(this.life) * much };
  }
  /** The middle of its roof. */
  topIn(much: number): Spot {
    const { left, right, near, far, high } = this.blockIn(much);
    return [(left + right) / 2, high, (near + far) / 2];
  }

  // --- what it looks like

  private bodyIn(much: number): Body {
    const { high: tall, ...feet } = this.blockIn(much);
    const busy = Math.min(1, this.to.tall / TALL / BUSY);
    return {
      ...{ ...feet, tall, ink: this.ink, glow: (0.5 + 0.5 * busy) * this.lit },
      ...{ high: highIn(this.now.tall), lit: this.lit },
      ...{ much: much * Math.min(1, this.life * 3), rises: 1 - this.life },
    };
  }
  /** How bright the light on its roof is, from 0 to 1. */
  private get beat(): number {
    const part = this.called / BLINK;
    return this.isBlinking && part % 1 < 0.75
      ? Math.sin(((part % 1) / 0.75) * Math.PI) ** 2
      : this.isBlinking
        ? 0
        : STAYS;
  }
  body(air: Air, much: number): Layer {
    const body = this.bodyIn(much);
    return {
      ...{ kept: this.kept.body, of: [...Object.values(body), air] },
      draw: (pen) => drawTower(pen, body, air),
    };
  }
  /** What stands on its roof: the line up to its name, and a light when somebody should look. */
  top(air: Air, much: number, flag: Flag | undefined): Layer {
    const { ink, much: seen } = this.bodyIn(much);
    const [spot, beat] = [this.topIn(much), this.thing.calls ? this.beat : undefined];
    const { to = [0, 0, 0], much: own = 0 } = flag ?? {};
    return {
      ...{ kept: this.kept.top, of: [...spot, ...to, own, beat, seen, ink, air] },
      draw: (pen) => {
        if (own > 0) {
          drawThread(pen, spot, to, { ink: air.ink, much: own * seen });
        }
        if (beat !== undefined) {
          drawLight(pen, spot, { ink, beat, much: seen }, air);
        }
      },
    };
  }
  shade(air: Air, much: number): Layer {
    const body = this.bodyIn(much);
    return {
      ...{ kept: this.kept.shade, of: [...Object.values(body), air] },
      draw: (pen) => drawShade(pen, body, air),
    };
  }
  /** Where it was. */
  outline(air: Air, much: number): Layer {
    const { ink, to } = this;
    const { tall, ...feet } = to;
    const seen = much * (1 - Math.floor((this.since / OUTLINE) * STEPS) / STEPS);
    const body: Body = {
      ...feet,
      tall,
      ink,
      ...{ high: 1, glow: 1, lit: 1, much: seen, rises: 0 },
    };
    return {
      ...{ kept: this.kept.line, of: [...Object.values(body), air] },
      draw: (pen) => drawOutline(pen, body),
    };
  }
}
