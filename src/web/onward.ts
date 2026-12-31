// Where the focus goes when what had it is gone. Whoever presses "Edit" wants to type, so the field that has come in its
// place gets it, and no app writes a line for that. After "Save" it's back at "Edit", by the same rule. Whoever has sent a
// message writes the next one, in the same field. And what goes without a press of one's own hands it to nobody by force: the
// focus waits right there, where no key does anything by mistake.
import { CHOSEN } from "#twin/picked";
import {
  type FieldElement,
  fieldIn,
  focusedIn,
  focusFirst,
  isCheck,
  isField,
  isGone,
  isNowhere,
  isOut,
  isRange,
  lend,
  markAll,
  outwards,
  takesWords,
  waitBehind,
} from "#web/focus";
import type { Own } from "#web/own";
import { isRow, rowNow } from "#web/rows";
import { bringIntoSight, isInSight } from "#web/scroller";
import type { Tops } from "#web/tops";
import type { Twin } from "#web/twin";
import { isLink } from "#web/words";

/** So long an app can ask its server, in milliseconds. Whatever comes after that is no answer to a press any more. */
const LONG = 2000;
/** Whoever does any of this has gone on by themselves. */
const DOES = ["pointerdown", "keydown", "wheel"] as const;
/** In all of these, somebody can type. */
const FIELDS = `input:enabled:not(${CHOSEN},[type=range]),textarea:enabled`;
/**
 * What somebody can use, and goes on with. A field for files is one more button. But nobody gains anything from a list, a color or a slider
 * that has the focus by itself.
 */
const USED = `button:enabled,a[href],${FIELDS},[type=file]:enabled,[data-press]`;
/** Where Tab stops. */
const STOPS = `${USED},select:enabled,input:enabled`;

/** An element, and then everything around it. */
type Way = readonly Element[];
/** What the focus has only left for a while, and whether one saw a ring there. Firefox would draw none when it comes back. */
type Left = readonly [one: Element, hasRing: boolean];
/** What somebody has pressed, for as long as something can still come of it. */
interface Press {
  readonly element: Element;
  readonly until: number;
  /** What had the focus at that moment. Not every press takes it along: neither a finger's does, nor a screen reader's. */
  before: Element | null;
  /** The field that somebody has come from, if it had any words then. */
  readonly from: FieldElement | undefined;
  /** The way out from there, and then the one from whatever has opened the menu or the dialog that it stands in. */
  ways: readonly Way[];
  /** The step of that press, or the last one before what was pressed went. Whatever has come after it is new here. */
  known: number;
  /** The two of them that were still there before the change that is going on: what was pressed, and `given`. */
  there: readonly Element[];
  /** It has been gone since then. It can be there again. */
  hasGone?: boolean;
  /** It was only off before the change that is going on. */
  wasOff?: boolean;
  /** What has got the focus by it, and the words that a field had then. */
  given?: Element;
  words?: string;
}
/** Something that one can use and that has come since then, with the outermost thing that has come around it. */
interface Came {
  readonly one: Element;
  readonly top: Element;
}
/** Where something has been. */
interface Where {
  readonly way: Way;
  /** The nearest box around it that is still there. */
  readonly home: Element;
  /** What is gone in that, from the outside. Without it, all of the way is still there. */
  readonly gone: Element | undefined;
  /** When that was a row: the one that stands there now, or the last one of the list. */
  readonly row: Element | undefined;
}

export class Onward {
  private readonly root: HTMLElement;
  private readonly stage: { readonly twin: Twin };
  private readonly tops: Tops;
  private readonly own: Own;
  private last: Press | undefined;
  /** The ways out from what had the focus before the change that is going on. */
  private had: readonly Way[] = [];
  /** Which number each row on all these ways had by then. */
  private numbers: ReadonlyMap<Element, number> = new Map();
  /** What has the focus is in a row, and one saw it before the change that is going on. */
  private isSeen = false;
  /** Where the focus waits, because there was nothing better. */
  private resting: Element | undefined;
  /**
   * And the field that it waits for, while nobody can use that. A field keeps the focus then, but no browser lets a color, files or a slider
   * do so.
   */
  private off: Left | undefined;
  /** What had it before that, when it's a box that code has only taken its place from. */
  private away: Left | undefined;
  /** Whether one saw a ring around what has the focus, before the change that is going on. */
  private hadRing = false;
  /** With which step somebody has pressed something last. */
  private readonly turns = new WeakMap<Element, number>();
  /** The field that somebody comes from. */
  from: FieldElement | undefined;
  /** The button that they have pressed last. */
  private button: Element | undefined;

  constructor(
    root: HTMLElement,
    stage: { readonly twin: Twin },
    tops: Tops,
    own: Own,
    signal: AbortSignal,
  ) {
    [this.root, this.stage, this.tops, this.own] = [root, stage, tops, own];
    const hear = (event: Event): void => this.hear(event);
    for (const name of DOES) {
      window.addEventListener(name, hear, { signal, capture: true, passive: true });
    }
  }

  /** Somebody presses this, or a key in this field, and code is about to hear of it. */
  press(element: Element): void {
    const { twin } = this.stage;
    twin.step += 1;
    this.turns.set(element, twin.step);
    const [until, before] = [performance.now() + LONG, focusedIn(this.root)];
    this.from = fieldIn(this.root) ?? this.from;
    this.button = isField(element) ? undefined : element;
    // One that has gone since then was no way to get here.
    const from = this.from?.value && !isGone(this.from) ? this.from : undefined;
    this.last = { element, until, before, from, ways: [], known: twin.step, there: [] };
  }
  /**
   * Somebody does something, and code hears of it only later, or never. They come from the field that has the focus right
   * now: before they press something, or before Tab leads them there. Whoever presses the same button once more does nothing
   * else, and still comes from there. By then, it can be off. And whoever only holds a key down does nothing new.
   */
  private hear(event: Event): void {
    const [isPress, field] = [event.type === "pointerdown", fieldIn(this.root)];
    const isAgain = isPress
      ? this.button?.contains(event.composedPath()[0] as Node)
      : (event as Partial<KeyboardEvent>).repeat;
    this.last = isAgain ? this.last : undefined;
    this.from = field ?? (isPress && !isAgain ? undefined : this.from);
  }
  /**
   * The page is about to change. After that, nobody could say any more what was around something. Whoever comes to another
   * page, or to something else on this one, begins at its title. So nothing from before counts there.
   */
  look(isHere: boolean, isComing: boolean): void {
    const { root, stage } = this;
    const focused = focusedIn(root);
    const isSame = isHere && !isComing;
    if (!isSame || performance.now() > (this.last?.until ?? 0)) {
      this.last = undefined;
    }
    const { last } = this;
    this.had = isSame && root.contains(focused) ? this.waysFrom(focused) : [];
    this.isSeen = this.isSeenInRow(focused);
    this.hadRing = focused?.matches(":focus-visible") === true;
    if (last) {
      const { element, given } = last;
      last.there = [element, ...(given ? [given] : [])].filter((one) => !isGone(one));
      if (last.there.includes(element)) {
        last.ways = this.waysFrom(element);
        // While the press goes on, an app can change its page several times. All of that is its answer.
        last.known = this.own.isNow ? last.known : stage.twin.step;
      }
    }
    const rows = [...this.had, ...(last?.ways ?? [])].flat().filter(isRow);
    this.numbers = new Map(
      rows.flatMap((row) => {
        const { number = -1 } = stage.twin.boxAt(row.firstElementChild)?.part ?? {};
        return number < 0 ? [] : [[row, number] as const];
      }),
    );
  }
  /**
   * Code gives some boxes other places with each picture, such as the names in a chart, and one of them can have none for a while.
   * Whoever has the focus there waits right beside it, and is back in there as soon as it has a place again.
   */
  seat(): void {
    const [focused, [last, hadRing] = []] = [focusedIn(this.root), this.away];
    const box = focused?.closest("[data-away]");
    if (focused && box) {
      this.away = [focused, focused.matches(":focus-visible")];
      this.resting = waitBehind(box, focused.getAttribute("aria-label") ?? focused.textContent);
    } else if (last && focused !== this.resting) {
      // They have gone on from there.
      this.away = undefined;
    } else if (last && !isGone(last)) {
      this.away = undefined;
      focusFirst([last], hadRing);
    }
  }
  private isSeenInRow(focused: Element | null): boolean {
    const isInRow = this.had[0]?.some(isRow) === true;
    return focused !== null && isInRow && isInSight(this.stage.twin, focused);
  }
  /** After that, when dialogs and menus have taken the focus, or given it back. */
  settle(): void {
    const { last, had, root } = this;
    const [off, hadRing] = this.off ?? [];
    if (off && !isOut(off)) {
      this.off = undefined;
      if (focusedIn(root) === this.resting) {
        focusFirst([off], hadRing);
      }
    }
    const focused = focusedIn(root);
    const isLost = isNowhere(focused) || isOut(focused as Element);
    if (!(last && this.isLed(last, isLost ? null : focused)) && isLost) {
      // Safari gives no focus to a button that somebody presses. It's gone all the same. But whoever is somewhere else, such as
      // in the app around this page, stays there.
      const ways = had.length > 0 ? had : last && isOut(last.element) ? last.ways : [];
      if (ways.length > 0) {
        this.rest(ways);
      }
    }
    this.goAlong();
  }
  /**
   * Nobody follows a row that goes elsewhere, not even their own: whoever ticks something off goes on with the next one. But
   * whoever is typing in that row goes along with it. So does whoever has pressed it with a key, or they wouldn't see where the
   * focus is. Whoever has scrolled away from there meanwhile reads something else, and stays.
   */
  private goAlong(): void {
    const { last, root, stage, tops } = this;
    const { twin } = stage;
    const focused = this.isSeen && twin.moved.size > 0 ? focusedIn(root) : null;
    const row = [...outwards(focused, root)].find((one) => twin.moved.has(one));
    if (focused && row && (takesWords(focused) || (tops.isByKey && last?.element === focused))) {
      bringIntoSight(twin, row);
      bringIntoSight(twin, focused);
    }
  }
  /** Whether somebody is still at this element, because they are in something that has been opened from there. */
  isFrom(element: Element): boolean {
    return this.waysFrom(focusedIn(this.root)).some((way) => way.includes(element));
  }

  /** Nobody has chosen what has the focus right now: it's around what somebody has pressed, or only waits there. */
  private isFree(focused: Element, last: Press): boolean {
    const isWaiting = focused === last.given || focused === this.resting;
    return (
      isWaiting || focused.contains(this.root) || (!isField(focused) && isOnWay(last, focused))
    );
  }
  /**
   * A way ends with the page, or with what lies on top of that. From there, the next one goes on from whatever has opened it,
   * or from what is below. When a menu has opened a dialog and is closed by now, what has opened the menu comes behind that,
   * and last of all a field that somebody was still typing in.
   */
  private waysFrom(element: Element | null): readonly Way[] {
    const ways: Way[] = [];
    const isEnd = (one: Element): boolean => one.parentElement === this.root;
    let path: Way = [...outwards(element, this.root)];
    for (const tops = new Set<Element>(); path.length > 0; ) {
      const at = path.findIndex((one) => isEnd(one) || one.matches(".o"));
      const top = path[at];
      ways.push(path.slice(0, at + 1));
      if (!top || tops.has(top)) {
        break;
      }
      const below = path.slice(at + 1);
      if (isEnd(top)) {
        path = below;
        continue;
      }
      tops.add(top);
      const opened = below.slice(below.findIndex(isEnd) + 1);
      path = this.tops.wayTo(top) ?? (opened.length > 0 ? opened : below);
    }
    return ways;
  }
  /** When all of a way is gone, as with a menu, the next one counts. */
  private placeOf(ways: readonly Way[]): Where | undefined {
    for (const way of ways) {
      const at = way.findIndex((one) => !isOut(one));
      const [home, gone] = [way[at], way[at - 1]];
      if (home) {
        const number = gone && this.numbers.get(gone);
        const row = number === undefined ? undefined : rowNow(this.stage.twin, home, number);
        return { way, home, gone, row };
      }
    }
    return undefined;
  }

  // --- after a press of one's own

  /** Whether the last press has led the focus somewhere. */
  private isLed(last: Press, focused: Element | null): boolean {
    if (takesWords(last.given)) {
      // It has its field. Only the words can come a moment later, when the app has to ask for them as well.
      if (focused === last.given) {
        this.mark(last);
      } else {
        this.last = undefined;
      }
      return focused !== null;
    }
    last.hasGone ||= isGone(last.element);
    const isElsewhere = focused !== null && !this.isFree(focused, last);
    if (this.goesOnIn(last, focused, isElsewhere)) {
      return true;
    }
    if (!last.hasGone) {
      return !isElsewhere && this.isOnAgain(last);
    }
    if (isElsewhere && focused !== last.before && !isOnWay(last, focused)) {
      // It has gone there since then, such as into a dialog. One that closes can only have given it back.
      this.last = undefined;
      return true;
    }
    return this.goOn(last, isElsewhere) || isElsewhere;
  }
  /**
   * What somebody has pressed is gone. Says whether the focus has found something to go on with. When it's still elsewhere,
   * as it was before the press, only a field is worth going to.
   */
  private goOn(last: Press, isElsewhere: boolean): boolean {
    const where = this.placeOf(last.ways);
    if (!where) {
      return false;
    }
    const { given } = last;
    const came = this.cameSince(last, where);
    // What has come first stays, unless a field comes a moment later.
    const isStill = isElsewhere || (given !== undefined && !isGone(given));
    const thing = isStill ? given : this.thingOf(came, where, last);
    // Whatever takes that away, or brings something in its place, is the answer. Then so is everything that comes with it.
    const hasTurned = last.there.some(isGone) || (thing !== undefined && thing !== given);
    const isAnswer = this.own.isNow || hasTurned;
    const next = this.fieldOf(came, where, isAnswer) ?? thing;
    if (!next) {
      return !isElsewhere && !given && this.goToRow(where);
    }
    if (next !== given) {
      this.give(last, next);
    }
    return true;
  }
  /**
   * Whether the press has emptied the field that somebody has come from. So the message is away, and they write the next one.
   * It's never another field: nobody who only presses "Save" wants the keys of a phone to come up.
   */
  private goesOnIn(last: Press, focused: Element | null, isElsewhere: boolean): boolean {
    const { from } = last;
    const isIt = focused === from;
    if (from?.value !== "" || isOut(from) || (isElsewhere && !isIt) || this.hasNearer(last, from)) {
      return false;
    }
    if (!isIt) {
      last.before = from;
      focusFirst([from]);
      this.show(from);
    }
    return true;
  }
  /**
   * Whether a field has come where somebody has pressed something, nearer than this one. "Rename" can also empty the search
   * that has found the name, and one still wants to rename it. A new row is something else: that's the message itself.
   */
  private hasNearer(last: Press, from: Element): boolean {
    const where = last.hasGone ? this.placeOf(last.ways) : undefined;
    const field = where && this.fieldOf(this.cameSince(last, where), where, false);
    const box = field && where.way.find((one) => one.contains(field));
    return box?.contains(from) === false;
  }
  /**
   * A button that is only off for a while isn't gone, and whatever comes meanwhile is no reason to go there: whoever adds one
   * thing after another would type into the last one. So the focus waits beside it, and has it again when it's on.
   */
  private isOnAgain(last: Press): boolean {
    const { element, wasOff } = last;
    last.wasOff = isOut(element);
    const isIt = wasOff === true && !last.wasOff;
    if (isIt) {
      this.give(last, element);
    }
    return isIt;
  }
  private give(last: Press, next: Element): void {
    last.given = next;
    focusFirst([next], takesWords(next) ? undefined : this.tops.isByKey);
    this.mark(last);
    this.show(next, next === last.element);
  }
  /**
   * The field that has come with the press. Mostly, it's right where that was. But "Edit" can also stand in a bar, and a title
   * below it turns into a field. So the nearest one counts. Unless it's certain that it comes with the answer, it has to stand
   * in something around what was pressed. Anywhere else, it can also be somebody else who has brought it.
   */
  private fieldOf(
    came: readonly Came[],
    { way, row }: Where,
    isAnswer: boolean,
  ): Element | undefined {
    const isOurs = ({ one, top }: Came): boolean => {
      if (row) {
        return row.contains(one);
      }
      // Anybody can bring a new row at any time. And in a long list, it may only be one that has come into sight.
      return isRow(top)
        ? isAnswer && this.hasNewItem(top)
        : isAnswer || way.includes(top.parentElement as Element);
    };
    const far = (field: Element): number => way.findIndex((one) => one.contains(field));
    return came
      .filter(({ one }) => takesWords(one))
      .sort(({ one }, { one: other }) => far(one) - far(other))
      .find(isOurs)?.one;
  }
  /** All that somebody can use and that wasn't there before. In a dialog, it's only what is in there. */
  private cameSince(last: Press, { way }: Where): readonly Came[] {
    const layer = way.at(-1)?.closest(".o") ?? null;
    return [...this.root.querySelectorAll(USED)].flatMap((one) => {
      const top = this.topOf(one, last);
      return top && !isGone(one) && one.closest(".o") === layer ? [{ one, top }] : [];
    });
  }
  /** The outermost thing around it that has come since then, or nothing if all of it was there. */
  private topOf(one: Element, { known }: Press): Element | undefined {
    const { since } = this.stage.twin;
    let top: Element | undefined;
    // With a thousand rows, this runs for thousands of them. So nothing gets made for it.
    for (let box: Element | null = one; box && box !== this.root; box = box.parentElement) {
      top = (since.get(box) ?? 0) > known ? box : top;
    }
    return top;
  }
  private hasNewItem(row: Element): boolean {
    const { twin } = this.stage;
    const [home, own] = [twin.boxAt(row.parentElement), twin.boxAt(row.firstElementChild)];
    return home && own ? twin.listAt(home.part, home.at)?.isNew(own.part) === true : false;
  }
  /**
   * What was pressed can be there again itself, as "Save" is when the server has said no. On the way back, it's what has led
   * there: somebody pressed "Edit" before "Save" came, and now it's there again, wherever it stands. Else it's the first thing
   * out of all that has come right there.
   */
  private thingOf(
    came: readonly Came[],
    { home, gone, row }: Where,
    { element, ways: [own = []] }: Press,
  ): Element | undefined {
    if (!isGone(element)) {
      return element;
    }
    const { since } = this.stage.twin;
    const start = own.map((one) => since.get(one) ?? 0).find((step) => step > 0) ?? 0;
    const turnOf = ({ one }: Came): number => this.turns.get(one) ?? 0;
    const [back] = came
      .filter((one) => turnOf(one) > 0 && turnOf(one) < start)
      .sort((one, other) => turnOf(other) - turnOf(one));
    const isHere = ({ top }: Came): boolean =>
      row ? top === row : gone !== undefined && top.parentElement === home;
    return (back ?? came.find(isHere))?.one;
  }
  /** Its row is gone. So it's the same thing in the next one, or without any other row, the list. */
  private goToRow({ way, home, row }: Where): boolean {
    if (!way.some((one) => isRow(one) && !one.isConnected)) {
      return false;
    }
    const same = sameInRow(this.stage.twin, row, way);
    focusFirst(outwards(same ?? row ?? home, this.root), this.tops.isByKey);
    const now = focusedIn(this.root);
    if (row) {
      this.last = undefined;
    }
    if (!now || !this.root.contains(now)) {
      return false;
    }
    this.show(now);
    return true;
  }
  /** Marks the words of the field that has got the focus, unless they are the same as the last time. */
  private mark(last: Press): void {
    const { given } = last;
    if (isField(given) && given.value !== last.words) {
      last.words = given.value;
      markAll(given);
    }
  }
  /**
   * Whoever goes on there sees it. A ring around it is only for whoever uses the keyboard. What they have pressed themselves
   * stands where it stood: it was only off or gone for a moment. By now they can read elsewhere, and a lot can have come in
   * between, such as 50 older messages below the button for those.
   */
  private show(now: Element, isPressed = false): void {
    if (!isField(now)) {
      lend(now, this.tops.isByKey);
    }
    if (!isPressed) {
      bringIntoSight(this.stage.twin, now);
    }
  }

  // --- when there is nothing to go on with

  /**
   * The focus waits at the nearest thing that is still there. Tab goes on from there, and a screen reader says where one is.
   * It's nothing that one could press: whoever is typing, or about to press Enter, would do something to another thing.
   */
  private rest(ways: readonly Way[]): void {
    const { way, home, gone, row } = this.placeOf(ways) ?? {};
    const isOff = (isField(gone) || isRange(gone)) && !isGone(gone);
    this.off = isOff ? [gone, this.hadRing] : undefined;
    // Nobody gets to what lies below a dialog.
    const front = this.stage.twin.dialogs.filter((one) => one.open).at(-1);
    const nearest = gone && home ? [row ?? besideOf(gone, home)] : [];
    const all = [...nearest, ...(way?.slice(home ? way.indexOf(home) : 0) ?? [])];
    this.resting = [...all, ...(front ? [front] : [])].find((one) => lend(one, false));
  }
}

/** Whether this is on the ways out from what somebody has pressed. */
const isOnWay = ({ ways }: Press, one: Element): boolean => ways.some((way) => way.includes(one));
/** The same thing in another row of the same list. */
function sameInRow(twin: Twin, row: Element | undefined, way: Way): Element | null | undefined {
  const [first] = way;
  // A link in a text and the check in a label have no name of their own.
  const isInText = first !== undefined && isLink(first);
  const isInCheck = first !== undefined && isCheck(first);
  const box = isInText || isInCheck ? way.find((one) => twin.boxAt(one)) : first;
  return row?.parentElement?.querySelector(
    `.${box?.className}${isInText ? " a" : isInCheck ? ">.e" : ""}`,
  );
}
/** What stands behind something that is gone, or before it, or else what is around both. From there, Tab goes on. */
function besideOf(gone: Element, home: Element): Element {
  if (isLink(gone)) {
    // It was in a text, and what else stands in there are only words.
    return home;
  }
  const kids = [...home.children];
  const at = kids.indexOf(gone);
  // The sign at the end of a choice is only for the eye, and so is what lies on a color or on a slider.
  const isQuiet = (kid: Element): boolean =>
    !isGone(kid) && !kid.matches(`.o,.s,.e,.p,.t,${STOPS}`);
  const [after] = kids.slice(at + 1).filter(isQuiet);
  // Tab goes into what is in it, and that would be one step back.
  const before = kids.slice(0, Math.max(0, at)).filter((kid) => !kid.querySelector(STOPS));
  return after ?? before.filter(isQuiet).at(-1) ?? home;
}
