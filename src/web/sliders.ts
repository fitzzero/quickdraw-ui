// What somebody does with a slider. The keys belong to the browser's own element, and so does whatever a screen reader does with it. But a
// hand works on what this file counts out: a phone from Apple only hears a finger that begins right on the knob, others jump there before
// they know whether the finger only scrolls the page, and none says anything about a press on the middle of a slider without a number.
//
// While somebody pulls the knob, it belongs to them, and code only hears where it goes. Once they let go, code gets the number, and from
// then on, one sees what code says. Last of all, code hears that the pull is over, also when nothing has come of it.
import type { Dresser } from "#engine/flesh";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Shapes } from "#engine/shape";
import { putSlide, shareOf, slideIn } from "#engine/slider";
import { SLIDE } from "#skin/slider";
import { AT } from "#twin/slider";
import { isGone, isPlainKey, isRange, unheard } from "#web/focus";
import { type Given, givenTo, spotOf } from "#web/links";
import type { Spot, Twin } from "#web/twin";

/** What one sees of it lies right behind the element. */
const lineOf = (range: Element): HTMLElement => range.nextElementSibling as HTMLElement;
/** Lets one see this number, or none. Says whether that's another one than before. */
function show(range: HTMLInputElement, given: unknown, value: unknown): boolean {
  const { style } = lineOf(range);
  const before = style.getPropertyValue(AT);
  const isNumber = shareOf(given, value) !== undefined;
  // Without one from code, the element has the number in the middle. From there, the keys go on. And of all others, it takes the nearest one
  // that a step leads to.
  range.value = isNumber ? `${value}` : "";
  const now = isNumber ? `${shareOf(given, range.valueAsNumber)}` : "";
  if (now !== "") {
    style.setProperty(AT, now);
  } else if (before !== "") {
    lineOf(range).removeAttribute("style");
  }
  return before !== now;
}
/** Whoever finds the element of a box. */
type Finds = Pick<Twin["fields"], "elementAt">;
/** Brings it in line with what code gives, unless somebody pulls it right now. Says whether the picture shows that. */
export function write(fields: Finds, { part, at }: Spot): boolean {
  const range = fields.elementAt(part, at) as HTMLInputElement;
  if (unheard.has(range) && !range.disabled) {
    return false;
  }
  unheard.delete(range);
  const given = part.given[at];
  return show(range, given, (given as Given | undefined)?.value);
}
/** Draws it as the browser would show it, also while it's in somebody's hand. */
export function draw(
  fields: Finds,
  [part, cell]: readonly [part: Part, cell: Cell],
  shapes: Shapes,
  dresser: Dresser | undefined,
): void {
  const range = fields.elementAt(part, cell.at) as HTMLInputElement;
  const at = lineOf(range).style.getPropertyValue(AT);
  const slide = slideIn(part, cell, at === "" ? undefined : Number(at));
  if (dresser) {
    dresser.slider(part, cell, slide, shapes);
  } else {
    putSlide(part, cell, slide, shapes, range.matches(":active"));
  }
}

/** What this needs of the player. The hands say more about each of these. */
interface Stage {
  readonly twin: Twin;
  readonly update: () => void;
  readonly change: (spot: Spot) => void;
}
/** Somebody has pressed something, and code is about to hear of it. */
type Use = (element: Element, tell: (given: Given) => void) => void;
/** A slider that somebody holds, until they let go. */
interface Held {
  readonly range: HTMLInputElement;
  /** How it began. When that was before the page has heard of anything, nobody knows it. */
  readonly start?: PointerEvent;
  /** What code said by then. */
  readonly from: unknown;
  /** It's a finger, and that can still begin to scroll the page. If it only taps here, the knob comes to this number. */
  tap?: number | undefined;
  /** Where the knob is by now, if it has gone anywhere. */
  now?: number;
  /** Who has heard last where it went. They also have to hear once that is over. */
  told?: Given["onMove"];
}
/** With these, a browser moves the knob. */
const KEYS = /^(Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End)$/;

class Sliders {
  private readonly stage: Stage;
  private readonly use: Use;
  /** Somebody with two fingers can pull two of them at once. Each only has one hand on it. */
  private readonly held = new Map<Element, Held>();
  /**
   * Somebody has just let go of these, and code has heard of that already. Or they hold one, and meant what stood there before. Whatever a
   * browser still says about their hand counts for nothing.
   */
  private readonly done = new Set<Element>();
  /** Somebody has pressed a key on this one, and it has no number yet. */
  private keyed: Element | undefined;
  /** Somebody was holding this one when the page has begun to hear of anything. */
  private first: Element | null = null;
  constructor(root: HTMLElement, stage: Stage, use: Use, signal: AbortSignal) {
    [this.stage, this.use] = [stage, use];
    root.addEventListener("pointerdown", (event) => this.begin(event), { signal });
    root.addEventListener("pointermove", (event) => this.pull(event), { signal });
    root.addEventListener("input", ({ target }) => this.hear(target), { signal });
    root.addEventListener("keydown", (event) => this.key(event), { signal });
    // Whatever has the focus while a hand pulls: Safari gives it to no slider that somebody presses.
    window.addEventListener("keydown", (event) => this.leave(event), { signal, capture: true });
    // A hand can let go anywhere, and what it has held can be gone by then.
    window.addEventListener("pointerup", (event) => this.letGo(event), { signal });
    window.addEventListener("pointercancel", (event) => this.letGo(event, true), { signal });
  }

  // --- a hand

  private begin(event: PointerEvent): void {
    const { target, button, isPrimary, pointerId, pointerType } = event;
    if (isPrimary) {
      this.dropAll(pointerType);
    }
    // A second finger on the same one counts for nothing.
    if (!isRange(target) || target.disabled || button !== 0 || this.held.has(target)) {
      return;
    }
    const [number, isFinger] = [this.numberAt(target, event), pointerType === "touch"];
    const from = this.givenTo(target)?.value;
    const held: Held = { range: target, start: event, from, ...(isFinger && { tap: number }) };
    this.hold(held);
    if (!isFinger) {
      target.setPointerCapture(pointerId);
      this.go(held, number);
    }
  }
  private hold(held: Held): void {
    this.held.set(held.range, held);
    this.done.delete(held.range);
    unheard.add(held.range);
  }
  /** One of this type has come down, and it's the only one. So all others are up by now, also when no browser has said so. */
  private dropAll(type: string): void {
    for (const held of this.held.values()) {
      if ((held.start?.pointerType ?? type) === type) {
        this.giveUp(held);
        this.held.delete(held.range);
      }
    }
  }
  /** What this hand holds. When it was there before the page has heard of anything, nobody knows its number. */
  private heldBy({ pointerId }: PointerEvent): Held | undefined {
    const all = [...this.held.values()];
    return (
      all.find(({ start }) => start?.pointerId === pointerId) ?? all.find(({ start }) => !start)
    );
  }
  /** Whether it still belongs to the hand. When code has turned it off (`write`) or taken it away meanwhile, it doesn't. */
  private isPulled({ range }: Held): boolean {
    return unheard.has(range) && !isGone(range);
  }
  private pull(event: PointerEvent): void {
    const held = this.heldBy(event);
    if (!held?.start || !this.isPulled(held)) {
      // Code can have turned it off since the last time, or taken it away.
      this.end(held);
      return;
    }
    const { range, start } = held;
    const [across, down] = [event.clientX - start.clientX, event.clientY - start.clientY];
    // One that goes up or down is about to scroll the page.
    held.tap = Math.abs(across) > Math.abs(down) ? undefined : held.tap;
    if (held.tap !== undefined) {
      return;
    }
    if (event.target === range) {
      this.go(held, this.numberAt(range, event));
    } else {
      // Its row stands elsewhere on the page by now, and then a browser forgets whom the hand belongs to.
      range.setPointerCapture(event.pointerId);
    }
  }
  /** The knob goes there. Code only hears of a number when it's another one than the last. */
  private go(held: Held, number: number): void {
    if (!this.isPulled(held)) {
      return;
    }
    const { stage } = this;
    const { range, from, now = from } = held;
    show(range, this.givenTo(range), number);
    held.now = range.valueAsNumber;
    if (held.now === now) {
      return;
    }
    this.look(range);
    // First what one sees, and then what code makes of it.
    stage.update();
    const { onMove } = this.givenTo(range) ?? {};
    held.told = onMove ?? held.told;
    onMove?.(held.now);
    stage.update();
    // It can turn off just for that.
    this.end(held);
  }
  /** The hand is up. Or the browser has taken it away, because it scrolls the page: whoever does that didn't mean what is below it. */
  private letGo(event: PointerEvent, isLost = false): void {
    const held = this.heldBy(event);
    if (!held) {
      this.forget();
      return;
    }
    // Code can say something else since the last picture. While it's still in somebody's hand, one doesn't see that.
    this.stage.update();
    if (isLost) {
      this.giveUp(held);
    } else if (held.tap !== undefined) {
      this.go(held, held.tap);
    }
    const { range, now, from } = held;
    const isPulled = this.isPulled(held);
    this.held.delete(range);
    this.done.add(range);
    unheard.delete(range);
    this.forget();
    try {
      // Whoever comes back to where they have begun has chosen nothing, unless code says something else by now.
      if (isPulled && now !== undefined && (now !== from || now !== this.givenTo(range)?.value)) {
        this.tell(range, now);
      } else {
        this.settle(range);
      }
    } finally {
      // Also when code has failed at its choice, or it would go on saying where the knob was.
      this.end(held);
    }
  }
  /**
   * Nobody pulls it any more. Code that has heard where the knob went hears that as well, or it would go on saying that number. So each
   * pull that it has heard of ends with this. After a choice, code has that by now, so it never says the number from before in between.
   */
  private end(held: Held | undefined): void {
    if (held?.told && !this.isPulled(held)) {
      const { range, told } = held;
      held.told = undefined;
      // What code gives there can be something else by now, also since the last picture, or nothing at all.
      this.stage.update();
      (this.givenTo(range)?.onMove ?? told)(null);
      this.stage.update();
    }
  }
  /** The hand is up. Firefox has a last word about that, after everything else. */
  private forget(): void {
    if (this.done.size > 0) {
      setTimeout(() => this.done.clear());
    }
  }
  /** It's as if nobody had pulled it, also while the hand is still down. Says whether somebody did. */
  private giveUp(held: Held): boolean {
    const isPulled = this.isPulled(held);
    if (isPulled) {
      unheard.delete(held.range);
      this.settle(held.range);
    }
    this.end(held);
    return isPulled;
  }
  /** With Escape, somebody takes back all that they pull. Then it means nothing else, and closes nothing. */
  private leave(event: KeyboardEvent): void {
    const all = event.key === "Escape" ? [...this.held.values()] : [];
    if (all.map((held) => this.giveUp(held)).includes(true)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  /** The number below a hand on this one. The knob goes along with its middle, so there's no way for that at both ends. */
  private numberAt(range: HTMLInputElement, { offsetX }: PointerEvent): number {
    const { part, at = 0 } = spotOf(this.stage.twin, range) ?? {};
    const before = (part?.list.cells[at]?.look.padX ?? 0) + SLIDE.knob / 2;
    const share = (offsetX - before) / Math.max(1, range.offsetWidth - before * 2);
    const [least, most] = [Number(range.min), Number(range.max)];
    return least + Math.min(1, Math.max(0, share)) * (most - least);
  }

  // --- what a browser does by itself

  /** It has moved the knob: for a key, for a screen reader, or for a hand. */
  private hear(range: EventTarget | null): void {
    if (!isRange(range)) {
      return;
    }
    this.keyed = undefined;
    const held = this.held.get(range);
    if (this.done.has(range) || (held && !this.isPulled(held))) {
      this.settle(range);
    } else if (!held) {
      this.tell(range, range.valueAsNumber);
    } else if (held.start) {
      // It counts a hand by whole pixels, so right between two numbers, it takes the other one.
      show(range, this.givenTo(range), held.now ?? held.from);
    } else {
      this.go(held, range.valueAsNumber);
    }
  }
  /**
   * Without a number from code, the element has one all the same. When a key leads to just that one, nothing has changed for a browser, and it
   * says nothing. But with Alt, an arrow leads back to the last page, and somebody else can have a use for a key as well.
   */
  private key(event: KeyboardEvent): void {
    const { target, key } = event;
    if (!isRange(target) || !KEYS.test(key) || !isPlainKey(event)) {
      return;
    }
    // Whatever the browser says from here on is about the key, also right after a hand.
    this.done.delete(target);
    if (shareOf(this.givenTo(target)) === undefined) {
      this.keyed = target;
      setTimeout(() => {
        if (this.keyed === target && !target.disabled && !event.defaultPrevented) {
          this.tell(target, target.valueAsNumber);
        }
      });
    }
  }
  /**
   * Somebody can have used some of them before the page has heard of anything, and still hold one. That one is `used` as well. They are
   * where somebody has pulled them, until code has heard of it. The page isn't written anew yet, as for larger letters: after that, Firefox
   * doesn't know any more who holds what.
   */
  early(used: Map<Element, boolean | undefined>): void {
    this.first = this.stage.twin.root.querySelector("[type=range]:active");
    if (this.first) {
      used.set(this.first, used.get(this.first));
    }
    used.forEach((_, one) => isRange(one) && unheard.add(one));
  }
  /** Now code hears of it. `isSame` says whether it's still about the same thing. Whoever still holds it goes on with that. */
  catchUp(range: HTMLInputElement, isSame: boolean): void {
    const [now, from] = [range.valueAsNumber, this.givenTo(range)?.value];
    const isHeld = this.first === range;
    unheard.delete(range);
    if (isSame && isHeld) {
      this.hold({ range, from, now });
    } else if (isSame && now !== from) {
      this.tell(range, now);
    } else {
      if (isHeld) {
        this.done.add(range);
      }
      this.settle(range);
    }
  }
  /** Somebody has chosen this number. Whoever doesn't take it over still says the one from before. */
  private tell(range: HTMLInputElement, number: number): void {
    this.keyed = undefined;
    this.use(range, ({ onChoose }) => onChoose?.(number as never));
    this.settle(range);
  }
  private settle(range: HTMLInputElement): void {
    const { twin } = this.stage;
    const spot = spotOf(twin, range);
    if (spot && write(twin.fields, spot)) {
      this.stage.change(spot);
    }
  }
  private look(range: HTMLInputElement): void {
    const spot = spotOf(this.stage.twin, range);
    if (spot) {
      this.stage.change(spot);
    }
  }
  private givenTo(range: Element): Given | undefined {
    return givenTo(this.stage.twin, range);
  }
}
export const begin = (...all: ConstructorParameters<typeof Sliders>): Sliders =>
  new Sliders(...all);
