// What stays of an open page when its drawing is another one: the element of each box that is still there. So whoever
// types, scrolls or holds down a button in that moment goes on with it, and nobody has to put anything back.
import type { Cell, Cells, Page } from "#engine/page";
import {
  focusedIn,
  focusFirst,
  isField,
  isRange,
  moveBefore,
  setCursor,
  unheard,
} from "#web/focus";
import { Sight } from "#web/still";
import { Twin } from "#web/twin";
import { OURS } from "#web/words";

/** Where a box is now that had this address before. */
export type Follow = (path: string) => string;

/**
 * Brings an open page in line with the same one in another drawing. Every box that both of them have keeps its element,
 * and that stays in the document all the time, wherever it goes. After that, another twin takes over the page. What comes
 * back puts right for it what one only sees then.
 */
export function stay(twin: Twin, page: Page, values: unknown, to: Follow): (now: Twin) => void {
  const { root, fields } = twin;
  const [sight, focused] = [new Sight(twin), focusedIn(root)];
  const next = new Twin(document.createElement("div"), page, values);
  const [before, after] = [
    keysOf(twin.elementAt(twin.part, 0), namesOf(twin.page, to)),
    keysOf(
      next.elementAt(next.part, 0),
      namesOf(page, (path) => path),
    ),
  ];
  match(before, after, focused, () => goOnIn(focused, before, after));
  return (now) => {
    sight.hold();
    if (focused && focusedIn(root) !== focused && root.contains(focused)) {
      focusFirst([focused]);
    }
    now.fields.composing = fields.composing;
    // A field that stays may have to say something else now.
    now.follow(values);
  };
}
/** A field for one line is another element than one for many. Whoever types in there goes on in the new one. */
function goOnIn(focused: Element | null, before: Keys, after: Keys): void {
  if (!isField(focused)) {
    return;
  }
  const key = before.get(focused.matches(".in") ? (focused.parentElement ?? focused) : focused);
  const [own] = [...after].find(([, one]) => one === key) ?? [];
  const field = [own, own?.firstElementChild].find(isField);
  if (key !== undefined && field && field.tagName !== focused.tagName) {
    const { selectionStart, selectionEnd } = focused;
    focusFirst([field]);
    setCursor(field, selectionStart, selectionEnd);
  }
}

const pathIn = (cells: readonly Cell[], home: string, at: number): string => {
  const { within = -1, box } = cells[at] ?? {};
  return within < 0 || !box ? home : `${pathIn(cells, home, within)}.${box.name}`;
};

/** The boxes of a page by the class of their elements, each with its address there. */
export function namesOf(page: Page, to: Follow): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const walk = ({ cells }: Cells, home: string, isMapped = false): void => {
    const rawPathOf = (at: number): string => pathIn(cells, home, at);
    const mappedPathOf = (at: number): string => {
      if (isMapped) {
        return rawPathOf(at);
      }
      const cell = cells[at];
      if (!cell) {
        return to(home);
      }
      if (cell.isOptions) {
        return `${optionsOwnerPath(cells, cell, to, home)}.${cell.box.name}`;
      }
      const { within = -1, box } = cell;
      return within >= 0 && cells[within]?.isOptions
        ? `${mappedPathOf(within)}.${box.name}`
        : to(rawPathOf(at));
    };
    for (const cell of cells) {
      const { id, at, rows } = cell;
      const mapped = mappedPathOf(at);
      // A list has the address of the box that it has many of.
      names.set(`b${id}`, rows ? `${mapped} many` : mapped);
      if (rows) {
        const inOptions = isMapped || (cell.within >= 0 && cells[cell.within]?.isOptions === true);
        walk(rows, inOptions ? mapped : rawPathOf(at), inOptions);
      }
    }
  };
  walk(page, page.screen);
  return names;
}
function optionsOwnerPath(
  cells: readonly Cell[],
  cell: Cell,
  to: Follow,
  fallback: string,
): string {
  if (cell.choiceAt !== undefined) {
    return to(pathIn(cells, fallback, cell.choiceAt));
  }
  if (!cell.rowChoice) {
    return to(fallback);
  }
  let raw = pathIn(cells, fallback, cell.rowChoice[0]);
  let current: Cell | undefined = cells[cell.rowChoice[0]];
  for (const step of cell.rowChoice.slice(1)) {
    const rows: Cells | undefined = current?.rows;
    if (rows) {
      raw = pathIn(rows.cells, raw, step);
      current = rows.cells[step];
    }
  }
  return to(raw);
}
/** What stands in an element, but for the words that stand out in a text. Those belong to the words around them. */
const kidsOf = (element: Element): readonly Element[] =>
  [...element.children].filter((kid) => !kid.matches(OURS));
/** Each element of a page, and what it is in words that are the same before and after. The page itself comes first. */
type Keys = ReadonlyMap<Element, string>;
function keysOf(main: Element, names: ReadonlyMap<string, string>): Keys {
  const keys = new Map<Element, string>();
  const walk = (element: Element, key: string, row: string): void => {
    keys.set(element, key);
    for (const [k, kid] of kidsOf(element).entries()) {
      const { className, classList, firstElementChild } = kid;
      const name = names.get(className);
      if (name !== undefined) {
        walk(kid, name + row, row);
      } else if (className === "r") {
        const number = `${row}/${kid.getAttribute("aria-posinset") ?? k + 1}`;
        walk(kid, `${key} row ${number}`, number);
      } else {
        // What lies on top has an element around it, and both of them come and go together.
        const isTop = classList.contains("o");
        const over = isTop ? names.get(firstElementChild?.className ?? "") : undefined;
        walk(kid, over === undefined ? `${key} ${className} ${k}` : `over ${over}${row}`, row);
      }
    }
  };
  walk(main, "", "");
  return keys;
}

/**
 * Makes the first page the second one, out of as many of its own elements as possible. `onSwap` comes while those that go
 * are still there, beside the new ones.
 */
function match(before: Keys, after: Keys, focused: Element | null, onSwap: () => void): void {
  const known = new Map([...before].map(([element, key]) => [key, element]));
  const ownOf = (made: Element): Element => {
    const own = known.get(after.get(made) ?? "");
    return own && isAlike(own, made) ? own : made;
  };
  const used = new Set<Element>();
  const words: (() => void)[] = [];
  const settle = (own: Element, made: Element): void => {
    const kids = kidsOf(made).map((kid) => [ownOf(kid), kid] as const);
    used.add(own);
    if (own !== made) {
      const { innerHTML } = made;
      if (!isInHand(own)) {
        dress(own, made, focused);
      }
      words.push(() => say(own, kids.length === 0 ? innerHTML : null));
    }
    put(
      own,
      kids.map(([kid]) => kid),
    );
    // From the outside in: so whatever an element goes into is in the document already.
    for (const [kid, other] of kids) {
      settle(kid, other);
    }
  };
  const [[main], [made]] = [[...before.keys()], [...after.keys()]];
  if (main && made) {
    const own = ownOf(made);
    if (own !== main) {
      main.after(own);
    }
    settle(own, made);
  }
  onSwap();
  // Only now, when everything that stays has left them. In a new element, something from before can stand for its own.
  for (const element of [...before.keys(), ...after.keys()]) {
    if (!used.has(element)) {
      element.remove();
    }
  }
  for (const write of words) {
    write();
  }
}
/**
 * Whether one can become the other. Which title is the main one, the next twin says in `aria-level`. But where a field comes in the place of
 * a slider, nobody holds a knob any more, and its number would be the words in there.
 */
const isAlike = (own: Element, made: Element): boolean =>
  (own.tagName === made.tagName && isRange(own) === isRange(made)) ||
  (own.matches(TITLE) && made.matches(TITLE));
const TITLE = "h1,h2";
/** What one sees of a slider lies right behind its element. As long as somebody pulls that one, the knob stays where their hand has it. */
const isInHand = (one: Element): boolean =>
  one.matches(".t") && unheard.has(one.previousElementSibling as Element);
function isFocusedOpenCombobox(own: Element, made: Element, focused: Element | null): boolean {
  return (
    own === focused &&
    own.getAttribute("role") === "combobox" &&
    own.getAttribute("aria-expanded") === "true" &&
    made.getAttribute("role") === "combobox" &&
    !made.hasAttribute("disabled") &&
    made.getAttribute("aria-disabled") !== "true"
  );
}
/**
 * Gives an element all that the other one says about itself. The number of a slider stays in its element, whatever the attributes say, and
 * in a row nobody writes it again after this.
 */
function dress(own: Element, made: Element, focused: Element | null): void {
  const keepOpen = isFocusedOpenCombobox(own, made, focused);
  const prevActive = keepOpen ? own.getAttribute("aria-activedescendant") : null;
  for (const { name } of [...own.attributes]) {
    if (!made.hasAttribute(name)) {
      own.removeAttribute(name);
    }
  }
  for (const { name, value } of made.attributes) {
    if (own.getAttribute(name) !== value) {
      own.setAttribute(name, value);
    }
  }
  if (keepOpen) {
    own.setAttribute("aria-expanded", "true");
    if (prevActive && !made.hasAttribute("aria-activedescendant")) {
      own.setAttribute("aria-activedescendant", prevActive);
    }
  }
  if (isRange(own) && !unheard.has(own)) {
    own.value = (made as HTMLInputElement).value;
  }
}
/** Its words as HTML, or none where it holds other boxes. What stands in a field is no part of the drawing. */
function say(own: Element, words: string | null): void {
  if (isField(own)) {
    return;
  }
  if (words === null) {
    for (const node of [...own.childNodes]) {
      if (node instanceof Text) {
        node.remove();
      }
    }
  } else if (own.innerHTML !== words) {
    own.innerHTML = words;
  }
}
/** Puts these into an element, in this order. One that is there already only moves for it when it has to. */
function put(home: Element, kids: readonly Element[]): void {
  const own = new Set(kids);
  let next = home.firstElementChild;
  for (const kid of kids) {
    while (next && !own.has(next)) {
      next = next.nextElementSibling;
    }
    if (kid === next) {
      next = next.nextElementSibling;
    } else {
      moveBefore(home, kid, next);
    }
  }
}
