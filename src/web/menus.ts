// An open menu, with the keyboard. It says nothing of `role="menu"`, because that promises more than a list of buttons and
// links can do. The arrows go through it, and whoever leaves it with Tab goes on behind its button.
import { TYPED } from "#twin/picked";
import { focusedIn, focusFirst, isList, isRange, takesWords } from "#web/focus";
import { goFrom } from "#web/rows";
import type { Twin } from "#web/twin";

/** Which way a key goes through a menu, and whether it goes all the way. */
interface Way {
  readonly isBack: boolean;
  readonly isEnd: boolean;
}
const KEYS: ReadonlyMap<string, Way> = new Map([
  ["ArrowDown", { isBack: false, isEnd: false }],
  ["ArrowUp", { isBack: true, isEnd: false }],
  ["Home", { isBack: false, isEnd: true }],
  ["End", { isBack: true, isEnd: true }],
]);

/** What the arrows go to: whatever somebody can use, and rows that they can press. What stands in such a row, Tab finds. */
export function thingsIn(menu: Element): readonly HTMLElement[] {
  const all = menu.querySelectorAll<HTMLElement>(
    "button:enabled,a,input:enabled,textarea:enabled,select:enabled,[data-press]",
  );
  return [...all].filter((one) => {
    const row = one.parentElement?.closest("[data-press]");
    return !(row && menu.contains(row)) && !isHidden(one, menu);
  });
}
/** Something in a menu can belong to another state of it. */
function isHidden(one: Element, menu: Element): boolean {
  const hidden = one.closest("[hidden]");
  return hidden !== null && menu.contains(hidden);
}

/**
 * Goes one step through a menu, or to one of its ends. From its button, that's the first thing in it, or the last one. Says
 * whether the key is one for that.
 */
export function stepIn(twin: Twin, menu: Element, from: Element, key: string): boolean {
  const way = KEYS.get(key);
  const things = way ? thingsIn(menu) : [];
  // Whoever is in a list of a browser goes through that with the same keys.
  if (!way || things.length === 0 || isList(from) || isForWords(menu, from, way)) {
    return false;
  }
  // Rows know the way to the next one by themselves, also when that isn't there yet.
  const isNext = !way.isEnd && isRow(from) && goFrom(twin, from, key);
  if (!isNext || focusedIn(twin.root) === from) {
    const at = way.isEnd ? -1 : things.findIndex((one) => one.contains(from));
    const before = at < 0 ? things : things.slice(0, at);
    focusFirst(way.isBack ? [...before].reverse() : things.slice(at + 1));
    arrive(twin, from, way);
  }
  return true;
}
/** Of a long list, not every row is there. So it knows best which one is the first, and which the last. */
function arrive(twin: Twin, from: Element, { isBack }: Way): void {
  const listOf = (one: Element): Element | undefined =>
    one.closest(".r")?.parentElement ?? undefined;
  const now = focusedIn(twin.root);
  if (isRow(now) && listOf(now) !== listOf(from)) {
    goFrom(twin, now, isBack ? "End" : "Home");
  }
  focusedIn(twin.root)?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
const isRow = (one: Element | null): one is HTMLElement => one?.matches("[data-press]") === true;
/**
 * In a field, Home and End are for its words, and so is the way up, unless the field is in the menu. With many lines, both
 * ways are, until there are no more words on them. And in a day or a time, all of these keys change a part of that, and on a slider they
 * move the knob.
 */
function isForWords(menu: Element, from: Element, { isBack, isEnd }: Way): boolean {
  if (from.matches(TYPED) || isRange(from)) {
    return true;
  }
  const [isTyped, isInside] = [takesWords(from), menu.contains(from)];
  const isOnWay =
    from instanceof HTMLTextAreaElement &&
    (isBack ? from.selectionStart > 0 : from.selectionEnd < from.value.length);
  return isOnWay || (isInside ? isTyped && isEnd : isEnd || (isTyped && isBack));
}

/** Whether Tab leaves a menu from here. */
export function isAtEnd(menu: Element, from: Element, isBack: boolean): boolean {
  const all = menu.querySelectorAll<HTMLElement>(
    "button:enabled,a[href],input:enabled,textarea:enabled,select:enabled,[tabindex]",
  );
  const stops = [...all].filter((one) => one.tabIndex >= 0 && !isHidden(one, menu));
  return stops.at(isBack ? 0 : -1) === from;
}
