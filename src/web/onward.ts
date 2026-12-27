// Where the focus goes when what had it is gone. Whoever presses "Edit" wants to type, so the field that has come in its
// place gets it, and no app writes a line for that. After "Save" it's back at "Edit", by the same rule. And what goes without
// a press of one's own hands it to nobody by force: the focus waits right there, where no key does anything by mistake.
import {
  focusedIn,
  focusFirst,
  isField,
  isGone,
  isNowhere,
  isOut,
  lend,
  markAll,
  outwards,
} from "#web/focus";
import type { Own } from "#web/own";
import { isRow, rowNow } from "#web/rows";
import { bringIntoSight } from "#web/scroller";
import type { Tops } from "#web/tops";
import type { Twin } from "#web/twin";

/** So long an app can ask its server, in milliseconds. Whatever comes after that is no answer to a press any more. */
const LONG = 2000;
/** Whoever does any of this has gone on by themselves. */
const DOES = ["pointerdown", "keydown", "wheel"] as const;
const FIELDS = "input:enabled,textarea:enabled";
/** What somebody can use. */
const USED = `button:enabled,a[href],${FIELDS},[data-press]`;

/** An element, and then everything around it. */
type Way = readonly Element[];
/** What somebody has pressed, for as long as something can still come of it. */
interface Press {
  readonly element: Element;
  readonly until: number;
  /** What had the focus at that moment. Not every press takes it along: a screen reader's doesn't. */
  readonly before: Element | null;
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
  /** Where the focus waits, because there was nothing better. */
  private resting: Element | undefined;
  /** With which step somebody has pressed something last. */
  private readonly turns = new WeakMap<Element, number>();

  constructor(
    root: HTMLElement,
    stage: { readonly twin: Twin },
    tops: Tops,
    own: Own,
    signal: AbortSignal,
  ) {
    [this.root, this.stage, this.tops, this.own] = [root, stage, tops, own];
    const done = (event: Event): void => {
      // Whoever only holds a key down does nothing new.
      if (!(event instanceof KeyboardEvent && event.repeat)) {
        this.last = undefined;
      }
    };
    for (const name of DOES) {
      window.addEventListener(name, done, { signal, capture: true, passive: true });
    }
  }

  /** Somebody presses this, or a key in this field, and code is about to hear of it. */
  press(element: Element): void {
    const { twin } = this.stage;
    twin.step += 1;
    this.turns.set(element, twin.step);
    const [until, before] = [performance.now() + LONG, focusedIn(this.root)];
    this.last = { element, until, before, ways: [], known: twin.step, there: [] };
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
  /** After that, when dialogs and menus have taken the focus, or given it back. */
  settle(): void {
    const { last, had, root } = this;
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
  }
  /** Whether somebody is still at this element, because they are in something that has been opened from there. */
  isFrom(element: Element): boolean {
    return this.waysFrom(focusedIn(this.root)).some((way) => way.includes(element));
  }

  /** Nobody has chosen what has the focus right now: it's around what somebody has pressed, or only waits there. */
  private isFree(focused: Element, { ways, given }: Press): boolean {
    const isWaiting = focused === given || focused === this.resting;
    return isWaiting || focused.contains(this.root) || ways.some((way) => way.includes(focused));
  }
  /**
   * A way ends with the page, or with what lies on top of that. From there, the next one goes on from whatever has opened it,
   * or from what is below. When a menu has opened a dialog and is closed by now, what has opened the menu comes behind that.
   */
  private waysFrom(element: Element | null): readonly Way[] {
    const ways: Way[] = [];
    const isEnd = (one: Element): boolean => one.parentElement === this.root;
    let path: Way = [...outwards(element, this.root)];
    for (const tops = new Set<Element>(); path.length > 0; ) {
      const at = path.findIndex((one) => isEnd(one) || one.matches(".o"));
      const top = path[at];
      ways.push(path.slice(0, at + 1));
      if (!top || isEnd(top) || tops.has(top)) {
        break;
      }
      tops.add(top);
      const below = path.slice(at + 1);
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
    if (isField(last.given)) {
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
    if (!last.hasGone) {
      return !isElsewhere && this.isOnAgain(last);
    }
    if (isElsewhere && focused !== last.before) {
      // It has gone there since then, such as into a dialog.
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
    focusFirst([next], isField(next) ? undefined : this.tops.isByKey);
    this.mark(last);
    this.show(next);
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
      .filter(({ one }) => isField(one))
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
    const same = row?.parentElement?.querySelector(`.${way[0]?.className}`);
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
  /** Whoever goes on there sees it. A ring around it is only for whoever uses the keyboard. */
  private show(now: Element): void {
    if (!isField(now)) {
      lend(now, this.tops.isByKey);
    }
    bringIntoSight(this.stage.twin, now);
  }

  // --- when there is nothing to go on with

  /**
   * The focus waits at the nearest thing that is still there. Tab goes on from there, and a screen reader says where one is.
   * It's nothing that one could press: whoever is typing, or about to press Enter, would do something to another thing.
   */
  private rest(ways: readonly Way[]): void {
    const { way, home, gone, row } = this.placeOf(ways) ?? {};
    // Nobody gets to what lies below a dialog.
    const front = this.stage.twin.dialogs.filter((one) => one.open).at(-1);
    const nearest = gone && home ? [row ?? besideOf(gone, home)] : [];
    const all = [...nearest, ...(way?.slice(home ? way.indexOf(home) : 0) ?? [])];
    this.resting = [...all, ...(front ? [front] : [])].find((one) => lend(one, false));
  }
}

/** What stands behind something that is gone, or before it, or else what is around both. From there, Tab goes on. */
function besideOf(gone: Element, home: Element): Element {
  const kids = [...home.children];
  const at = kids.indexOf(gone);
  const isQuiet = (kid: Element): boolean => !isGone(kid) && !kid.matches(`.o,.s,${USED}`);
  const [after] = kids.slice(at + 1).filter(isQuiet);
  // Tab goes into what is in it, and that would be one step back.
  const before = kids.slice(0, Math.max(0, at)).filter((kid) => !kid.querySelector(USED));
  return after ?? before.filter(isQuiet).at(-1) ?? home;
}
