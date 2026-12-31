// What a person does to a page. All of it arrives at the HTML, because that lies on top: the browser finds
// out what was pressed, moves the focus, types, marks and scrolls. This file calls the function that
// code gave for it. Before the event is over, the page is right: an iPhone opens its keyboard only
// then, and a screen reader says what it finds there.
import type { Point, Touched } from "#web/dressed";
import {
  type FieldElement,
  fieldIn,
  isCheck,
  isField,
  isList,
  isMarked,
  isPlainKey,
  isRange,
  outwards,
  PRESSED,
  strange,
  takeEarly,
  unheard,
  usedAt,
} from "#web/focus";
import { type Given, givenTo, light, spotOf } from "#web/links";
import { Onward } from "#web/onward";
import { Own } from "#web/own";
import { goFrom, stopAt } from "#web/rows";
import { Tops } from "#web/tops";
import { Turning } from "#web/turning";
import type { Spot, Twin } from "#web/twin";
import { Giving, Typing } from "#web/typing";

/** What the hands need of the player. */
export interface Stage {
  /** The page as it is now. */
  readonly twin: Twin;
  /** Brings the page in line with its state, if that has changed. */
  readonly update: () => void;
  /** Something in the part of this box looks different now. */
  readonly change: (spot: Spot) => void;
  /** A hand does something else now. What it doesn't say is as before. */
  readonly touch: (now: Partial<Touched>) => void;
  /** Somebody is about to type something, and that can make a field higher. */
  readonly before: () => void;
  /** Somebody has typed into this field, so it can be higher now. One still sees the same in what gives up the room. */
  readonly grow: (spot: Spot) => void;
  /** And by now, code has heard of that. The field may show something else than the state says. */
  readonly check: (spot: Spot) => void;
  /** Something is left to do for the next picture. */
  readonly ask: () => void;
  /** Does something while everything is at its place, also what one sees on its way there, or coming toward the hand. */
  readonly atRest: <T>(then: () => T) => T;
  /** The same, but what is on its way stays where one sees it. */
  readonly flat: <T>(then: () => T) => T;
  /** The room above a phone's keyboard has changed. */
  readonly measure?: () => void;
}
/** What code gave for a list in which somebody has chosen something. */
type Chosen = ReturnType<NonNullable<Twin["fields"]["choices"]>["hear"]>;
type Sliders = ReturnType<NonNullable<Twin["fields"]["sliders"]>["begin"]>;
/** The keys that press something, or close it. */
const PRESSES: ReadonlySet<string> = new Set(["Enter", " ", "Escape"]);
/** What can look otherwise when the mouse is on it. */
const HOVERED = "button:enabled,a,input,textarea,select,[data-press]";
/** So long, a finger may be the beginning of a swipe. And so long, one sees a quick tap. */
const SOON = 80;
/** A hand that presses can tremble so many pixels. */
const STILL = 10;
/** So often it looks again by itself, at most. Things on a thing come after that one, and then it has to be quiet. */
const AGAIN = 4;
/** A press that has begun: on what, where that was, and where the hand was. */
interface Down {
  readonly element: Element;
  readonly place: Point;
  readonly hand: Point;
}
const placeOf = (element: Element): Point => {
  const { left, top } = element.getBoundingClientRect();
  return [left, top];
};
const far = ([x, y]: Point, [left, top]: Point): number => Math.hypot(x - left, y - top);
/** What a press on this element holds down. In a field, that's nothing. */
function heldBy(element: Element | undefined): Element | undefined {
  const used = usedAt(element);
  return used && (used.matches(PRESSED) || isCheck(used) || isRange(used)) ? used : undefined;
}
/** What somebody presses by its label, with a press on this element. The browser itself presses that right after. */
function labelledBy(element: Element): Element | undefined {
  const used = usedAt(element);
  return used?.contains(element) ? undefined : used;
}

export class Hands {
  readonly tops: Tops;
  readonly own: Own;
  readonly onward: Onward;
  readonly typing: Typing;
  /** Only in an app that has one somewhere. */
  private sliders: Sliders | undefined;
  private readonly root: HTMLElement;
  private readonly stage: Stage;
  private readonly signal: AbortSignal;
  private readonly turning: Turning;
  private readonly giving: Giving;
  /** What a finger or the mouse went down on last. */
  private down: Down | undefined;
  private isDown = false;
  /** Somebody has pressed the label of this. A browser presses it right after that. */
  private labelled: Element | undefined;
  /** Somebody has used a finger last. So the keys that they press are those of a phone. */
  private isFinger = false;
  /** The last thing that they did was with a key, and not with a hand. */
  private hasKeyed = false;
  /** What had the focus when the key went down that somebody presses right now. */
  private keyed: EventTarget | null = null;
  /** Where the mouse is. It's nowhere while it's not on the page, or after a finger. Until it moves, nobody knows. */
  private mouse: Point | null | undefined;
  private readonly hovers = matchMedia("(hover: hover)");
  /** How often it has done so since something else has happened. */
  private again = 0;
  private soon = 0;

  constructor(root: HTMLElement, stage: Stage, signal: AbortSignal) {
    [this.root, this.stage, this.signal] = [root, stage, signal];
    this.own = new Own(root, stage, signal);
    this.turning = new Turning(signal);
    this.tops = new Tops(root, stage, signal);
    this.onward = new Onward(root, stage, this.tops, this.own, signal);
    this.typing = new Typing(root, stage, this.own, this.onward, signal);
    const rest = (place: Point | null, element: Element | null): void => {
      [this.mouse, this.tops.isByKey] = [place, false];
      stage.touch({ mouse: place ?? undefined });
      this.over(element);
    };
    const use = (element: Element, tell: (given: Given) => void): void => {
      this.typing.finish();
      // Whatever opens now has been opened from here, and a menu in a list stands at this row.
      this.tops.pressed = element;
      this.use(element, tell);
    };
    this.giving = new Giving(root, { rest, use }, signal);
    this.bringSliders();
    const on = <K extends keyof HTMLElementEventMap>(
      name: K,
      then: (event: HTMLElementEventMap[K]) => void,
    ): void => root.addEventListener(name, then, { signal });
    on("click", (event) => this.click(event));
    on("beforeinput", ({ target }) => {
      if (target instanceof HTMLTextAreaElement) {
        stage.before();
      }
    });
    on("input", ({ target }) => {
      this.hear(target);
      this.choose(target);
      this.turn(target);
    });
    on("keydown", (event) => this.key(event));
    on("pointerdown", (event) => {
      this.touch(event);
      this.point(event);
    });
    for (const name of ["pointerdown", "mousedown"] as const) {
      on(name, (event) => this.keepField(event));
    }
    // A finger is on nothing before it presses.
    on("pointerover", (event) => {
      this.move(event);
      this.over(this.mouse ? event.target : null);
    });
    on("pointermove", (event) => this.move(event));
    on("pointerleave", () => {
      this.mouse = null;
      this.over(null);
      this.point();
    });
    this.look();
    on("animationstart", ({ target, animationName }) => {
      if (isField(target) && stage.twin.fields.hears(animationName, target)) {
        this.about(target, (spot) => stage.change(spot));
      }
    });
    // Safari says nothing of `focusin` when a key leads to a day.
    root.addEventListener("focus", ({ target }) => this.focus(target, true), {
      ...{ signal, capture: true },
    });
    on("focusout", ({ target }) => this.focus(target, false));
    for (const name of ["pointerup", "pointercancel"] as const) {
      const letGo = (event: PointerEvent): void => {
        this.letGo(event);
        if (event.pointerType === "touch") {
          this.point();
        }
      };
      window.addEventListener(name, letGo, { signal });
    }
    // When nothing has the focus, a key goes to the whole document.
    const everywhere = (event: KeyboardEvent): void => {
      if (event.target === document.body) {
        this.key(event);
      }
    };
    document.addEventListener("keydown", everywhere, { signal });
  }
  /** Only a mouse is somewhere before it presses, or a pen. */
  private move(event: PointerEvent): void {
    const { clientX, clientY, pointerType, buttons } = event;
    const place = pointerType === "touch" ? null : ([clientX, clientY] as const);
    // Safari also speaks of a move when only the page has changed below a mouse that rests, and then no button is down.
    if (this.isDown && buttons === 0 && place && this.mouse && far(this.mouse, place) > 0) {
      // Somebody has let go where no browser says so, such as on a scroll bar.
      this.letGo(event);
    }
    this.mouse = place;
    this.again = 0;
    this.stage.touch({ mouse: this.mouse ?? undefined });
    this.point(event);
  }
  /** Whoever draws by themselves hears where a hand is. A finger is only somewhere while it's down. */
  private point(event?: PointerEvent): void {
    this.stage.twin.faces?.sketched?.point(event);
  }
  /**
   * What the mouse is on, and what somebody holds down. It may have rested on a box since before this page was ours, or since
   * before its boxes were these, and no browser says that again. Nor does it when rows glide away below a mouse that rests.
   */
  look(again = 0): void {
    const { root, isDown, mouse } = this;
    this.again = again;
    if (this.hovers.matches && mouse !== null) {
      const home = root.getRootNode() as Document | ShadowRoot;
      const isOn = (): Element | undefined => [...root.querySelectorAll(":hover")].at(-1);
      this.over((mouse ? home.elementFromPoint(...mouse) : isOn()) ?? null);
    }
    if (isDown) {
      this.hold(true);
    }
  }
  /**
   * Whatever has come up is there, and with it everything on it. So the mouse can be on something else now, and no browser
   * says that either.
   */
  lookAgain(): void {
    if (this.again < AGAIN) {
      this.look(this.again + 1);
    }
  }
  /**
   * After the page has changed, the focus goes where somebody goes on, and what they see stays where it was. Says whether
   * rows are still missing.
   */
  settle(): boolean {
    this.bringSliders();
    this.tops.settle();
    const isWaiting = this.stage.twin.settle(this.own.isNow);
    this.own.settle();
    this.onward.settle();
    return isWaiting;
  }
  private about(element: Element, then: (spot: Spot) => void): void {
    const spot = spotOf(this.stage.twin, element);
    if (spot) {
      then(spot);
    }
  }
  private givenTo(element: Element): Given | undefined {
    return givenTo(this.stage.twin, element);
  }
  /**
   * Calls something of that, as things are right now. Something may have come in since the last picture, and taken the
   * box away. What somebody has typed or seen there is read before this: afterwards, it can be something else.
   */
  private use(element: Element, press: (given: Given) => void): void {
    this.stage.update();
    const given = this.givenTo(element);
    if (given) {
      this.onward.press(element);
      this.own.press(() => press(given), this.onward.from);
    }
  }

  /** The first page that has one can come later, and only its code brings along what they need. */
  private bringSliders(): void {
    const { root, stage, signal } = this;
    const use = (range: Element, tell: (given: Given) => void): void => this.choose(range, tell);
    this.sliders ??= stage.twin.fields.sliders?.begin(root, stage, use, signal);
  }
  // --- pressing

  private click(event: MouseEvent): void {
    const { target, detail } = event;
    const { tops, down } = this;
    const element = this.pressedBy(event);
    this.down = undefined;
    if (!(target instanceof Element)) {
      return;
    }
    tops.isByKey = detail === 0 && this.hasNoPlace(target);
    this.openIn(event);
    this.labelled = labelledBy(target);
    const front = tops.front();
    const before = front && tops.openedBy(front);
    // With the mouse, somebody can mark words in a row. That's no press.
    const isMarking = detail > 0 && element?.matches("[data-press]") && isMarked(element);
    if (element && !isMarking) {
      this.press(element);
    }
    // It may be gone by now, for instance when the same button opens and closes it, or open for another row. And the
    // first press of a double one may have opened it. Then the second lands beside it, and that doesn't count.
    const isSame = front && tops.openedBy(front) === before;
    if (isSame && detail < 2 && tops.isBeside(front, [target, down?.element ?? null])) {
      tops.close(front);
    }
  }
  /** A press on a day opens what the device has for one. Whoever presses its label only wants to get there. */
  private openIn(event: MouseEvent): void {
    const { target } = event;
    if (target !== this.labelled && this.stage.twin.fields.hints.picked.open(target)) {
      // Firefox has a sign of its own in there, and a press on that would close it again.
      event.preventDefault();
    }
  }
  /**
   * Enter and Space press nowhere, and neither does a screen reader. By a label, Safari says the same of a hand. And so does Chrome when
   * somebody has chosen something in a list, whatever they have done that with.
   */
  private hasNoPlace(target: Element): boolean {
    return target !== this.labelled && (this.hasKeyed || !isList(target));
  }
  /**
   * What somebody has pressed can glide on before they let go. It's still that one, unless their hand has moved as well.
   * Whenever nothing glides, the browser knows best what it was. A key has no place at all.
   */
  private pressedBy({ target, detail, clientX, clientY }: MouseEvent): Element | null | undefined {
    const { element, place, hand } = this.down ?? {};
    const isStill = detail > 0 && hand && far(hand, [clientX, clientY]) < STILL;
    const hasGone = element?.isConnected && place && far(place, placeOf(element)) >= 1;
    const pressed = isStill && hasGone ? element : target;
    const used = pressed instanceof Element ? usedAt(pressed) : undefined;
    // What a label is for gets a press of its own right after this one.
    return used?.contains(pressed as Element) && used.matches(PRESSED) ? used : undefined;
  }
  private press(element: Element): void {
    this.tops.pressed = element;
    this.typing.finish();
    // By now, somebody has finished the word that they were putting together. With a finger, no browser says so.
    this.stage.twin.fields.composing = undefined;
    const { on } = this.givenTo(element) ?? {};
    this.use(element, ({ onPress, onToggle }) => (onToggle ? onToggle(on !== true) : onPress?.()));
  }

  /** While a box is held down, it looks like it. */
  private touch(event: PointerEvent): void {
    const { target, button, isPrimary, pointerType, clientX, clientY } = event;
    [this.isFinger, this.hasKeyed] = [pointerType === "touch", false];
    this.down =
      target instanceof Element
        ? { element: target, place: placeOf(target), hand: [clientX, clientY] }
        : undefined;
    // With that, a browser opens its own list, and not every one says when the hand has let go of it.
    if (!isPrimary || button !== 0 || isList(target)) {
      return;
    }
    this.isDown = true;
    clearTimeout(this.soon);
    if (pointerType === "touch") {
      this.soon = window.setTimeout(() => this.hold(true), SOON);
    } else {
      this.hold(true);
    }
  }
  /**
   * With a finger, a press on a button takes the focus from no field, as in the apps of a phone and in Safari there. Otherwise
   * the keys would go down with every message that somebody sends. When a browser speaks of the mouse, the finger is up again.
   * It never does that for a button that is off, and takes the focus away all the same. But whoever clicks twice on "Send" is
   * back in the field by then. So such a button takes it from none, whatever somebody presses it with. A day has no keys that could go
   * down.
   */
  private keepField(event: MouseEvent): void {
    const { target, type } = event;
    const [field, used] = [fieldIn(this.root), target instanceof Element ? usedAt(target) : null];
    const hasKeys = !this.stage.twin.fields.hints.picked.has(field);
    const isKept = type === "mousedown" ? this.isFinger && hasKeys : used?.matches(":disabled");
    // Nor does a press on the label of the field that has it.
    const isOwn = used === field && target !== field;
    if (field && (isOwn || (isKept && used?.matches(PRESSED)))) {
      event.preventDefault();
    }
  }
  /** While somebody holds something down, the mouse is on nothing else, wherever it goes. In a browser, that's the same. */
  private over(target: EventTarget | null): void {
    const held = this.isDown ? this.down?.element : undefined;
    const isIt = (one: Element): boolean => !held || one.contains(held) || one === usedAt(held);
    const inside = target instanceof Element ? [...outwards(target, this.root)] : [];
    // On a label, it's also on what that is for.
    const all = new Set([usedAt(inside[0]) ?? [], inside].flat());
    const found = [...all].filter((element) => element.matches(HOVERED) && isIt(element));
    const { twin } = this.stage;
    this.stage.touch({ hovered: found.flatMap((element) => spotOf(twin, element) ?? []) });
    this.light(held ? heldBy(held) : found[0]);
  }
  /** What somebody has pressed looks like it, until they let go. */
  private hold(isHeld: boolean): void {
    const pressed = isHeld ? heldBy(this.down?.element) : undefined;
    this.stage.touch({ held: pressed ? spotOf(this.stage.twin, pressed) : undefined });
    this.light(pressed);
  }
  /** A link in a text can look otherwise while a hand is on it. */
  private light(element: Element | null | undefined): void {
    light(this.stage.twin, element).forEach((spot) => this.stage.change(spot));
  }
  private letGo({ type, pointerType }: PointerEvent): void {
    if (!this.isDown) {
      return;
    }
    this.isDown = false;
    clearTimeout(this.soon);
    if (pointerType === "touch" && type === "pointerup") {
      this.hold(true);
      this.soon = window.setTimeout(() => this.hold(false), SOON);
    } else {
      this.hold(false);
    }
    // By now it can be on something else, and the browser has said so long ago.
    this.look();
  }

  // --- the keyboard

  /**
   * Somebody can have typed, chosen and pressed something on a page that a build wrote, before anybody listened. Code hears of that now, but
   * not before it has got back what `play` gives it, and the page says what is true by now. Until then, nothing on it glides either.
   */
  catchUp(signal: AbortSignal): void {
    const { root, stage } = this;
    const { twin } = stage;
    const { fields } = twin;
    const isTyped = (field: FieldElement): boolean => {
      const spot = field.value === field.defaultValue ? undefined : spotOf(twin, field);
      return spot !== undefined && fields.isTyped(spot);
    };
    const inputs = [...root.querySelectorAll<FieldElement>("input,textarea")].filter(isField);
    const typed = new Set<Element>(twin.isTaken ? inputs.filter(isTyped) : []);
    typed.forEach((field) => unheard.add(field));
    const checks = fields.earlyChecks(root);
    const toggled = new Map<Element, boolean>(checks.map((box) => [box, box.checked]));
    checks.forEach((box) => unheard.add(box));
    // What they have seen in a list counts, and that can be another one in a moment.
    const lists = (twin.isTaken && fields.choices?.early()) || [];
    const chosen = new Map(lists.map((list) => [list as Element, fields.choices?.hear(list)]));
    const used = takeEarly(root)?.used ?? new Map<Element, boolean | undefined>();
    // It's where they have pulled it, until code has heard of that.
    used.forEach((_, one) => isRange(one) && unheard.add(one));
    // A browser says nothing about a field that it fills in by itself.
    const others = [...typed, ...lists, ...checks].filter((one) => !used.has(one));
    const isStill = root.classList.contains("still");
    if (!isStill && others.length + used.size === 0) {
      return;
    }
    queueMicrotask(() => {
      if (signal.aborted) {
        return;
      }
      stage.update();
      if (isStill) {
        // Now the browser knows how everything looks, and nothing is left to glide.
        root.getBoundingClientRect();
        root.classList.remove("still");
      }
      others.forEach((one) => this.redo(one, undefined, typed, chosen, toggled));
      used.forEach((isByKey, one) => this.redo(one, isByKey, typed, chosen, toggled));
    });
  }
  /** What they have done with this one. What stands in all other fields still waits for its turn, and code takes away none of it. */
  private redo(
    element: Element,
    isByKey: boolean | undefined,
    typed: ReadonlySet<Element>,
    chosen: ReadonlyMap<Element, Chosen>,
    toggled: ReadonlyMap<Element, boolean>,
  ): void {
    const { stage, tops } = this;
    const isSame = this.isAsBefore(element);
    if (typed.has(element)) {
      unheard.delete(element);
      if (isSame) {
        this.hear(element);
      } else {
        this.about(element, (spot) => stage.check(spot));
      }
    } else if (chosen.has(element)) {
      this.choose(element, isSame ? chosen.get(element) : () => undefined);
    } else if (toggled.has(element)) {
      unheard.delete(element);
      if (isSame) {
        this.turn(element, toggled.get(element));
      } else {
        this.about(element, (spot) => stage.twin.fields.syncCheck(spot, element));
      }
    } else if (isRange(element)) {
      this.sliders?.catchUp(element, isSame);
    }
    if (isSame && isByKey !== undefined && !isCheck(element)) {
      tops.isByKey = isByKey;
      if (isField(element)) {
        this.tell(element, "onEnter");
      } else {
        this.press(element);
      }
    }
  }
  /**
   * Whether this is still what somebody has used before. A row that says something else by now can be another one: on a new day, the first
   * one of a week is about another day.
   */
  private isAsBefore(element: Element): boolean {
    let row = element.closest(".r");
    const isOther = (box: Element): boolean =>
      strange.has(box) && box.closest(".r") === row && box.textContent !== strange.get(box);
    while (row) {
      if ([...row.querySelectorAll("*")].some(isOther)) {
        return false;
      }
      row = row.parentElement?.closest(".r") ?? null;
    }
    return element.isConnected;
  }
  /** Somebody has given files to this field, or typed something there. */
  private hear(target: EventTarget | null): void {
    if (!this.giving.hear(target)) {
      this.typing.type(target);
    }
  }
  /** Somebody has chosen something in a list. The browser shows that already, and with a key it closes no list for it. */
  private choose(
    target: EventTarget | null,
    tell = this.stage.twin.fields.choices?.hear(target),
  ): void {
    const { stage, tops } = this;
    if (tell && target instanceof Element) {
      tops.isByKey = this.hasKeyed;
      this.use(target, tell);
      // Whoever doesn't take it over still says what was chosen before.
      this.about(target, (spot) => stage.twin.fields.write(spot));
    }
  }
  /** Somebody has turned a tick, or chosen an option of an open choice. */
  private turn(target: EventTarget | null, checked?: boolean): void {
    if (isCheck(target)) {
      this.tops.isByKey = this.hasKeyed;
      this.use(target, ({ onToggle }) => onToggle?.(checked ?? target.checked));
      this.about(target, (spot) => this.stage.twin.fields.syncCheck(spot, target));
    }
  }
  private key(event: KeyboardEvent): void {
    const { key, target } = event;
    if (!isPlainKey(event)) {
      return;
    }
    if (this.isLeftOver(event)) {
      event.preventDefault();
      return;
    }
    let isDone = target instanceof Element && this.tops.key(target, event);
    if (isDone) {
      // It went through a menu.
    } else if (key === "Escape") {
      this.tops.isByKey = true;
      isDone = this.tell(target, "onEscape") || this.tops.close(this.tops.front());
    } else if (isField(target)) {
      // In a field for many lines, one can still begin a new one when Enter does something else.
      const isLine = event.shiftKey && target instanceof HTMLTextAreaElement;
      isDone = key === "Enter" && !isLine && this.tell(target, "onEnter");
    } else if (target instanceof HTMLElement && target.matches("[data-press]")) {
      isDone = this.keyOn(target, event);
    }
    if (isDone) {
      event.preventDefault();
    } else {
      this.turning.hear(this.stage.twin, event);
    }
  }
  /** Whoever still holds down the key that has pressed "Edit" doesn't mean the field that has come for it. */
  private isLeftOver({ key, target, repeat }: KeyboardEvent): boolean {
    if (!repeat) {
      [this.keyed, this.hasKeyed] = [target, true];
      this.isFinger &&= key !== "Tab";
    }
    return target !== this.keyed && PRESSES.has(key);
  }
  /**
   * Tells code about a key in a field, and says whether that key is for the field. While nobody can type in there, nobody
   * sends anything either, or takes it back.
   */
  private tell(field: EventTarget | null, name: "onEnter" | "onEscape"): boolean {
    this.typing.finish();
    this.stage.update();
    const { onType, [name]: then } = (isField(field) && this.givenTo(field)) || {};
    const isOff = onType === null;
    if (isField(field) && then && !isOff) {
      // A phone has its Enter on the screen, and a finger needs no ring to find what it presses next.
      this.tops.isByKey = name === "onEscape" || !this.isFinger;
      // Whatever opens now has been opened from here, and not from a button that they have pressed before.
      this.tops.pressed = undefined;
      this.use(field, then);
    }
    return then !== undefined || (isOff && name === "onEnter");
  }
  /** The browser does this by itself for a button. */
  private keyOn(element: HTMLElement, { key, repeat }: KeyboardEvent): boolean {
    if (key !== "Enter" && key !== " ") {
      return this.stage.atRest(() => goFrom(this.stage.twin, element, key));
    }
    if (!repeat) {
      element.click();
    }
    return true;
  }
  private focus(target: EventTarget | null, isIn: boolean): void {
    if (isIn && target instanceof HTMLElement) {
      this.tops.pressed = undefined;
      stopAt(target);
    }
    this.typing.focus(target, isIn);
  }
}
