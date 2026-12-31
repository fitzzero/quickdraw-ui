// What a click does with the chosen tool.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { endAt, FINGER } from "#web/board/aim";
import { put } from "#web/board/make";
import { Offer } from "#web/board/offer";
import type { Desk, Find, Press } from "#web/board/press";
import { goToPart } from "#web/board/uses";
import type { Surface } from "#web/board/surface";
import { arrowFrom } from "#web/board/take";
import { nameAt } from "#web/board/take-several";

/** Two presses in this time on the same box are one to write in it. */
const TWICE = 420;
/** A thumb that presses the same spot again hits it within so many pixels. */
const SPOT = 24;

export class Clicks {
  private readonly surface: Surface;
  private readonly desk: Desk;
  /** What a press on the line beside a box would do. */
  readonly offer: Offer;
  private last = { path: "", when: 0 };
  /** The press with which the view went to a page. */
  private went: { readonly at: Point; readonly when: number } = { at: [0, 0], when: -TWICE };

  constructor(surface: Surface, desk: Desk) {
    [this.surface, this.desk, this.offer] = [surface, desk, new Offer(surface)];
  }
  /** The view is on its way to a page, and this quick press in the same spot still belongs to the one for that. */
  isTooMany([x, y]: Point, now: number): boolean {
    const { at, when } = this.went;
    return now - when < TWICE && Math.hypot(x - at[0], y - at[1]) < SPOT;
  }
  /** `when` is in milliseconds. What comes back goes on with the hand until its next click: an arrow with one end. */
  click(press: Press, when: number, find: Find): Act | undefined {
    const { surface, desk } = this;
    const { tool, target, noted, led } = press;
    if (this.turns(press)) {
      return undefined;
    }
    const isBox = noted === undefined && led === undefined;
    // While somebody writes in a thread, a press on a box is for that.
    if (surface.talk?.point(isBox ? target?.path : undefined)) {
      return undefined;
    }
    if (tool.does === "arrow") {
      const from = endAt(surface, press.at, target);
      if (from !== undefined) {
        return arrowFrom(from, surface, desk, find);
      }
      desk.say("Press on a box, that's where the arrow begins.");
      return undefined;
    }
    this.use(press, when);
    return undefined;
  }
  /** One click is all that these take. */
  private use(press: Press, when: number): void {
    const { surface, desk } = this;
    const { tool, target } = press;
    switch (tool.does) {
      case "select":
        this.select(press, when);
        break;
      case "try":
        surface.ears.tryPage?.(target?.path);
        break;
      case "page":
      case "make":
        put(press, surface, desk);
        break;
      case "walk":
        surface.ears.turnStep?.(1);
        break;
      case "say":
        desk.sayAt(target?.path);
        desk.made();
        break;
      default:
    }
  }
  /** What stands on the edge of a box is there for a press. Says whether this was one of those. */
  private turns({ state, sign, rule, look }: Press): boolean {
    if (state && !state.isShown) {
      this.surface.choose(state.path, state.to);
    } else if (sign !== undefined) {
      goToPart(this.surface, sign);
    } else if (rule) {
      this.offer.take(rule);
    } else if (look) {
      this.surface.library?.show(look);
    }
    return (state ?? sign ?? rule ?? look) !== undefined;
  }
  private select(press: Press, when: number): void {
    const { surface, desk } = this;
    const { noted, led, isAdding } = press;
    if (isAdding) {
      const name = nameAt(press);
      if (name !== undefined) {
        surface.toggle(name);
      }
      // The next press on it isn't the second one of two that belong together.
      this.last = { path: "", when: 0 };
      return;
    }
    const words = noted ?? led;
    if (words === undefined) {
      this.selectBox(press, when);
    } else if (words === surface.selected && surface.canDraw && !surface.camera) {
      desk.change(words);
    } else {
      surface.note(words);
    }
  }
  /** One press selects, and the next one on the same box types in it. A finger needn't hurry for that. */
  private selectBox({ target, reach, at }: Press, when: number): void {
    const { surface, desk, last } = this;
    const path = target?.path;
    const isSoon = path === last.path && when - last.when < TWICE;
    this.last = { path: path ?? "", when };
    if (!target || path !== surface.picked || !(isSoon || reach === FINGER)) {
      surface.pick(path);
    } else if (target.isFar) {
      // From here nobody could read what they write. So it goes to the page.
      surface.visit(target.sheet);
      this.went = { at, when };
    } else if (surface.canDraw && !surface.camera) {
      desk.write(target.path);
    }
  }
}
