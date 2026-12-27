// What people and agents say at a board: what the drawing itself says at its boxes, and the threads beside it.
import type { Follow } from "#board/strokes";
import type { Hand, Stroke, Who, Wire } from "#board/wire";
import { css } from "#twin/color";
import { Bubbles } from "#web/board/bubbles";
import type { Field } from "#web/board/field";
import type { Others } from "#web/board/others";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";
import { type Covered, Threads } from "#web/board/threads";

export interface Around {
  readonly surface: Surface;
  readonly field: Field;
  readonly panel: Panel;
  readonly others: Others;
  /** The signs of whoever else is here. */
  readonly people: HTMLElement;
  /** More or less of the window is covered now. */
  readonly onRoom: () => void;
}
export class Voices {
  private readonly bubbles: Bubbles;
  /** An app can have none. */
  private readonly threads: Threads | undefined;

  constructor({ page, talk }: Wire, around: Around, signal: AbortSignal) {
    const { surface, field, panel, others, people, onRoom } = around;
    const colorOf = (who: Who): string => css(others.colorOf(who));
    this.threads =
      talk && new Threads({ page, talk }, { surface, panel, colorOf, onRoom }, signal);
    const { threads } = this;
    const signs = threads ? [people, threads.corner.button] : [people];
    this.bubbles = new Bubbles(surface, field, panel, signs);
    // One can press what they say, so that lies above their names.
    const below = [others.element, threads?.pins.element, this.bubbles.element];
    const above = [threads?.corner.button, people, threads?.corner.asked, threads?.view.element];
    below.forEach((one) => one && panel.addBelow(one));
    above.forEach((one) => one && panel.addAbove(one));
  }
  /** How much of the window the threads cover. */
  get covered(): Covered {
    return this.threads?.covered ?? { right: 0, bottom: 0 };
  }
  /** Whether there is a button beside the signs of the people, or alone at that corner. */
  get hasCorner(): boolean {
    return this.threads !== undefined;
  }
  /** Whether this belongs to the panel of the threads. */
  has(target: EventTarget | null): boolean {
    return target instanceof Node && this.threads?.view.element.contains(target) === true;
  }
  check(): void {
    this.bubbles.check();
    this.threads?.check();
  }
  /** Right before a picture. */
  place(): void {
    this.bubbles.place();
    this.threads?.place();
  }
  follow(to: Follow): void {
    this.bubbles.follow(to);
    this.threads?.follow(to);
  }
  hand(by: Who, hand: Hand): void {
    this.threads?.hand(by, hand);
  }
  drew(stroke: Stroke): void {
    this.threads?.drew(stroke);
  }
  /** The light is another one now. */
  paint(): void {
    this.threads?.refresh();
  }
  close(): void {
    this.bubbles.close();
    this.threads?.end();
  }
}
