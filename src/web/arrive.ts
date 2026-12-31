// How somebody comes to a page. Whoever has been there before begins where they were, and the rows can come a bit later,
// because an app has to ask for them first. For everybody else, what both pages have stays where it is, and the rest
// begins at its start, with the focus on the title.
import type { Tree } from "#bones/tree";
import { earlyOn, focusedIn, focusFirst, isCheck, isField, lend } from "#web/focus";
import { hasBox, type Name, spotOf, turnedOf } from "#web/names";
import type { PageSize } from "#web/page-size";
import { type PagePlace, placeOn, soundPlace, type View } from "#web/place";
import { type Looking, Rest } from "#web/rest";
import { pull, scrollersIn } from "#web/scroller";
import type { Twin } from "#web/twin";
import { linksIn } from "#web/words";

export { PageSize } from "#web/page-size";
export { Paper } from "#web/paper";
export type { PagePlace } from "#web/place";
/** The page that they come from, as it still stands there. */
export interface From {
  readonly twin: Twin;
  readonly tree: Tree;
  /** It's the same page, and only about something else now. */
  readonly isSame: boolean;
}

/** Closer than this, something is scrolled to the same place. Some browsers only know whole pixels. */
const SAME = 1.5;
/** So long a page waits for what isn't there yet, in milliseconds. */
const LONG = 2000;
/** Whoever does any of this is there already. From then on, nothing moves by itself any more. */
const DOES = ["pointerdown", "keydown", "wheel"] as const;
/** A swipe to the side is how one goes back, and it can end when the page before is there already. */
const isSwipe = (event: Event): boolean =>
  event instanceof WheelEvent && Math.abs(event.deltaX) > Math.abs(event.deltaY);

export class Arrival {
  /** What somebody sees who is there. */
  readonly rest: Rest;
  private readonly root: HTMLElement;
  private readonly size: PageSize;
  /** Where somebody is on their way to, as long as something of that can still come. */
  private place: PagePlace | undefined;
  /** The page has just begun, and its title gets the focus, unless something else has it. */
  private needsTitle = false;
  /** The page has only changed its shape, as for a narrower or wider window. */
  private isTurn = false;
  /** Whether there was a ring around what had the focus before, as for whoever uses the keyboard. */
  private hasRing = false;
  /** The titles of the page before. */
  private heard: ReadonlySet<string> = new Set();
  private over = new AbortController();
  constructor(root: HTMLElement, size: PageSize) {
    [this.root, this.size] = [root, size];
    this.rest = new Rest(size);
  }
  /**
   * Somebody comes to another page, to where they were on it, or to its start. When neither is said, the page has only
   * changed its shape, as for a narrow window. Then the focus stays, too.
   */
  begin(at: PagePlace | "start" | undefined, { twin, tree, isSame }: From): void {
    const { root } = this;
    const [here, focused] = [this.placeOn(twin, tree), focusedIn(root)];
    this.end();
    this.isTurn = at === undefined;
    if (at === "start") {
      // Whoever types goes on with it, when that field is on the next page as well.
      const { focus } = isField(focused) ? here : {};
      this.place = { ...(focus && { focus }), views: isSame ? sameLists(here) : here.views };
    } else {
      this.place = at ? soundPlace(at) : here;
    }
    this.needsTitle = at !== undefined || root.contains(focused);
    this.wait(focused);
  }
  /**
   * The app begins, and somebody was on its page before. A build may have written that page, and then they can have done
   * something there before this code came. In that case, they stay where they are.
   */
  start(at: PagePlace | undefined, twin: Twin, tree: Tree): void {
    const place = soundPlace(at);
    const isUsed = twin.isTaken && hasBeenUsed(place, twin, tree);
    if (at && !isUsed) {
      this.place = place;
      this.wait(focusedIn(this.root));
    }
  }
  private wait(focused: Element | null): void {
    const { root } = this;
    const ringAt = (one: Element | null): boolean =>
      one !== null && getComputedStyle(one).outlineStyle !== "none";
    this.hasRing = ringAt(focused) || (isCheck(focused) && ringAt(focused.parentElement));
    this.heard = new Set(titlesIn(root).map(({ textContent }) => textContent ?? ""));
    this.over = new AbortController();
    const { signal } = this.over;
    const timer = setTimeout(() => this.end(), LONG);
    signal.addEventListener("abort", () => clearTimeout(timer));
    const done = (event: Event): void => {
      if (!isSwipe(event)) {
        this.end();
      }
    };
    for (const name of DOES) {
      window.addEventListener(name, done, { signal, capture: true, passive: true });
    }
  }
  end(): void {
    this.over.abort();
    this.place = undefined;
    this.isTurn = false;
  }
  /** Nobody looks at the page any more. */
  close(): void {
    this.end();
    this.rest.end();
  }
  /** Whether somebody is still on their way to where they were. */
  get isOn(): boolean {
    return this.place !== undefined;
  }
  /**
   * This is scrolled elsewhere now. Says whether somebody did that, and the picture doesn't show it yet. When we do it
   * ourselves, to keep something in its place, it does. And a browser does it when there is less room, or more: right after
   * that, the page is measured.
   */
  scrolled(stage: Looking, view: Element): boolean {
    this.rest.follow(stage, view);
    const isHand = stage.twin.isScrolled(view) && !this.size.isNews;
    if (isHand) {
      pull(view);
      this.end();
    }
    return isHand;
  }
  /** Where somebody is. Whoever is still on their way is where they go. */
  placeOn(twin: Twin, tree: Tree): PagePlace {
    return { ...placeOn(twin, tree), ...this.place };
  }

  /**
   * After every change of the page: whatever is on it by now is where it was, and every row that one sees there exists. Says
   * whether something can have been scrolled.
   */
  arrive(twin: Twin, tree: Tree): boolean {
    const { root, needsTitle } = this;
    if (!this.place) {
      return false;
    }
    // Only what this page has at all.
    const has = (name: Name): boolean => hasBox(twin, tree, name);
    const views = this.place.views.filter(({ box }) => has(box));
    let focus = focusOn(twin, tree, this.place.focus, this.isTurn);
    this.needsTitle = false;
    scrollTo(views, twin, tree);
    const focused = focusedIn(root) ?? document.body;
    // Whoever is elsewhere in the document stays there.
    if (focused === document.body || root.contains(focused)) {
      if (focus && this.focus(entriesOf(twin, tree, focus))) {
        // That has arrived, and from now on it can go elsewhere.
        focus = undefined;
      } else if (needsTitle && !focused.closest("input,textarea,select,dialog")) {
        // Whoever types in a field that is still there goes on with it, or chooses there, and an open dialog has the focus already.
        this.focusTitle(twin);
      }
    }
    this.place = { ...(focus && { focus }), views };
    if (!focus && views.length === 0) {
      this.end();
    }
    twin.reach();
    return true;
  }
  /** Says whether it has the focus after that. */
  private focus(all: readonly Element[]): boolean {
    const hasIt = (): boolean => all.some((one) => one.matches(":focus"));
    if (!hasIt()) {
      focusFirst(all);
      const field = hasIt() ? focusedIn(this.root) : null;
      if (isField(field)) {
        // Whoever typed there goes on at the end. A browser would begin before it, or mark all of it.
        field.setSelectionRange(field.value.length, field.value.length);
      }
    }
    return hasIt();
  }
  /**
   * Whoever listens hears the first title that says something new, because many pages borrow a frame with the name of the
   * app. Without one, it's the last title that one sees, or else the page's own part, or the page itself.
   */
  private focusTitle(twin: Twin): void {
    const { root, page } = twin;
    const [found] = root.getElementsByTagName("main");
    const main = found && isSeen(found) ? found : twin.elementAt(twin.part, 0);
    const titles = titlesIn(root);
    const title =
      titles.find(({ textContent }) => !this.heard.has(textContent ?? "")) ?? titles.at(-1) ?? main;
    if (!title) {
      return;
    }
    if (title === main) {
      const { words, name = "" } = page.cells[0]?.box ?? {};
      title.setAttribute("aria-label", words ?? name);
    }
    lend(title, this.hasRing);
  }
}

const focusOn = (
  twin: Twin,
  tree: Tree,
  focus: Name | undefined,
  isTurn: boolean,
): Name | undefined =>
  focus && (isTurn ? turnedOf(twin, tree, focus) : hasBox(twin, tree, focus) ? focus : undefined);

/**
 * The same page is about something else now. A list is still the same one when a row that one saw is still in it. All
 * others begin at their start.
 */
const sameLists = ({ views }: PagePlace): readonly View[] =>
  views.map(({ box, sees }) => ({
    ...{ box, by: 0 },
    sees: sees.filter(([name]) => name.length > box.length),
  }));
const isSeen = (element: Element): boolean => element.getClientRects().length > 0;
const titlesIn = (root: HTMLElement): readonly HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>("h1,h2")].filter(
    (one) => isSeen(one) && one.textContent?.trim(),
  );
/** Whether somebody has scrolled, pressed or typed on a page before its code came. */
function hasBeenUsed({ views }: PagePlace, twin: Twin, tree: Tree): boolean {
  const { root } = twin;
  // Chrome also says it of a page that a script has loaded again, when somebody has pressed something before that. So where the HTML has
  // written it down itself, that counts.
  const hasActed = earlyOn(root)?.hasActed ?? navigator.userActivation?.hasBeenActive === true;
  if (root.contains(focusedIn(root)) || hasActed) {
    return true;
  }
  const kept = new Map(views.map(({ box, by }) => [elementOf(twin, tree, box), by]));
  return scrollersIn(twin).some(({ view, by }) => {
    // When the HTML says how far it has scrolled this, anything else was a hand, also all the way back.
    const { scrolled } = view.dataset;
    const own = scrolled ? [Number(scrolled)] : [0, kept.get(view.parentElement as HTMLElement)];
    return own.every((one = 0) => Math.abs(by - one) > SAME);
  });
}
function elementOf(twin: Twin, tree: Tree, name: Name): HTMLElement | undefined {
  const { part, at } = spotOf(twin, tree, name) ?? {};
  return part && at !== undefined ? twin.elementAt(part, at) : undefined;
}
/** What can have the focus in the box that is called like that. The first of these that takes it gets it. */
function entriesOf(twin: Twin, tree: Tree, name: Name): readonly Element[] {
  const [spot, element] = [spotOf(twin, tree, name), elementOf(twin, tree, name)];
  if (!spot || !element) {
    return [];
  }
  // What scrolls takes it one step inside of its box, and so do some fields. In a scene, it can be one of the things, and in a text a link.
  const told = twin.faces?.sketched?.entryIn(spot);
  const checks = [
    ...element.querySelectorAll("input.e:checked:enabled"),
    ...element.querySelectorAll("input.e:enabled"),
  ];
  const links = spot.part.marks[spot.at] ? linksIn(element) : [];
  return [
    ...(told ? [told] : []),
    ...checks,
    element,
    element.firstElementChild ?? element,
    ...links,
  ];
}

function scrollTo(views: readonly View[], twin: Twin, tree: Tree): void {
  const wanted = new Map(
    views.flatMap((view) => {
      const element = elementOf(twin, tree, view.box);
      return element ? [[element, view] as const] : [];
    }),
  );
  for (const scroller of scrollersIn(twin)) {
    const { view } = scroller;
    const { by = 0, sees = [] } = (view.parentElement && wanted.get(view.parentElement)) ?? {};
    const [there, from] = nearestOf(sees, (name) => {
      const element = elementOf(twin, tree, name);
      return element && view.contains(element) && isSeen(element) ? element : undefined;
    });
    // When nothing of that is there, or not yet, the pixels are the best guess.
    scroller.goTo(there ? scroller.by + scroller.from(there) - from : by);
  }
}
/** The first of these that is still there. */
function nearestOf(
  sees: View["sees"],
  find: (name: Name) => HTMLElement | undefined,
): readonly [there: HTMLElement | undefined, from: number] {
  for (const [name, from] of sees) {
    const there = find(name);
    if (there) {
      return [there, from];
    }
  }
  return [undefined, 0];
}
