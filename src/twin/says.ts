// What an element says about its box, as attributes. It's the same for a page as text and for one that runs, so it stands only here.
import { isPicture } from "#bones/place";
import { isInput, isUsed } from "#bones/tree";
import { faceOf } from "#engine/face";
import { handsOf, holdsMore, isOff, isOn, type Part, typedIn } from "#engine/given";
import { hasLabel, heardName, isMute, isPlainName, isToldInside, isUnit } from "#engine/heard";
import { canSort, type Cell, hasCheck, isLifted, isScroller } from "#engine/page";
import { choiceKit, sliderKit, tableKit } from "#engine/kits";
import { sketchOf } from "#engine/sketch";
import { fieldNow, idIn, isPressed, meantFor, toldBy, wrongIn } from "#twin/field";
import { chosenOf, SORTED } from "#twin/lists";

/** By their names. `undefined` means that an element doesn't have this one. */
export type Attributes = Readonly<Record<string, string | undefined>>;
export function written(attributes: Attributes): string {
  let text = "";
  for (const name of Object.keys(attributes)) {
    const value = attributes[name];
    if (value !== undefined) {
      text += value === "" ? ` ${name}` : ` ${name}="${clean(value)}"`;
    }
  }
  return text;
}
/** One that is there or isn't, and says nothing else. */
export const mark = (is: boolean): string | undefined => (is ? "" : undefined);
const MARKS: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
export const clean = (text: string): string =>
  text.replace(/[&<>"]/g, (sign) => MARKS[sign] ?? sign);
/** An address that a link can lead to. One such as `javascript:` would run whatever stands in it. */
export const isSafe = (to: string): boolean => {
  const scheme = /^([^/?#:]*):/.exec(to)?.[1];
  return scheme === undefined || /^\s*(https?|mailto|tel)$/i.test(scheme);
};
/** Whether a box stands in a table, and only puts its rows or their boxes in order. */
export const isInTable = ({ lined, isBetween, column }: Cell): boolean =>
  (lined ?? isBetween ?? column) !== undefined;

/**
 * Whether any of that can change while the page runs. Of a picture, one hears nothing when its name stands beside it, and of a
 * sign such as "%" only when a number does. Where other boxes stand in a field or a choice, or lie over a slider, there is nothing to type
 * into, to choose in or to pull, and its element says nothing.
 */
export const canChange = ({ needed, box, field, holds, tab, tabpanel, folds }: Cell): boolean =>
  !(holds && isInput(box.kind)) &&
  ((needed ?? field ?? tab ?? tabpanel ?? folds) !== undefined ||
    isPicture(box.kind) ||
    isUnit(box));
/** What one reads in a field or a choice as long as it's empty. Without words, the name of the box is better than nothing. */
export function hintIn(part: Part, cell: Cell): string {
  const says = part.words[cell.at] ?? "";
  return says.trim() === "" ? (hasLabel(part, cell) ? "" : cell.box.name) : says;
}
/**
 * What an element says about its box beside the words, as far as code can change it. For a field
 * that's the input, wherever it stands, and for a choice or a slider the element in which one chooses.
 */
export function saidOf(part: Part, cell: Cell): Attributes {
  const { at, box, holds } = cell;
  const [says = "", name] = [part.words[at], heardName(part, cell)];
  const sign = canSort(cell) ? { [SORTED]: handsOf(part.given[at]).sorted } : {};
  if (!isUsed(box.kind)) {
    return { ...pressOf(part, cell, says, name), ...sign, ...meantFor(part, cell) };
  }
  const isLabelled = hasLabel(part, cell);
  const isTold = holds ? name === box.name && isToldInside(part, cell) : name === says;
  return {
    ...usedOf(part, cell, isLabelled ? undefined : name),
    ...labelIf(!isLabelled && (isInput(box.kind) || !isTold), name),
    ...toldBy(part, cell),
    ...sign,
  };
}
/** Whether the menu of a button is open, and which one that is. The drawing says that it belongs to it. */
function menuOf(part: Part, { menus }: Cell): Attributes {
  const { isThere, open } = part;
  const isOpen = menus?.some(({ id, at }) => (at === undefined ? open.has(id) : isThere[at]));
  const alone = menus?.filter(({ isOne }) => isOne) ?? [];
  return menus
    ? {
        "aria-expanded": String(isOpen === true),
        "aria-controls": alone.map(({ id }) => idIn(PAGE, id)).join(" ") || undefined,
      }
    : {};
}
/** There's only one of such a menu, so it stands in no row. */
const PAGE = { key: "" };
function foldOf(part: Part, { folds }: Cell): Attributes {
  return folds
    ? {
        "aria-expanded": String(folds.some(({ at }) => part.isThere[at] === true)),
        "aria-controls": folds.map(({ id }) => idIn(part, id)).join(" ") || undefined,
      }
    : {};
}
function isTabStop(part: Part, cell: Cell): boolean {
  const tabs = (cell.tab?.tabs ?? [])
    .map((at) => part.list.cells[at])
    .filter(
      (one): one is Cell =>
        one !== undefined && part.isThere[one.at] === true && !isOff(one, part.given[one.at]),
    );
  const stop = tabs.find((one) => isOn(one, part.given[one.at], part)) ?? tabs[0];
  return stop === cell;
}
export const tablistSays = ({ along, box: { name } }: Cell): Attributes => ({
  role: "tablist",
  "aria-label": isPlainName(name) ? undefined : name,
  "aria-orientation": along === 1 ? "vertical" : undefined,
});
/** One that grows is one line high while it's empty, and Safari would end a line where the words do. */
function lineOf(part: Part, cell: Cell): string | undefined {
  const hint = hintIn(part, cell);
  return (cell.upTo === undefined ? hint : hint.replaceAll(/\s+/g, " ")) || undefined;
}
/**
 * What a field asks for. The browser's own elements for a day, a time, a color and files show no such words. So those lie on them (picked.ts),
 * and whoever listens hears them beside the name for as long as nothing is chosen.
 */
function askOf(part: Part, cell: Cell, name: string | undefined): Attributes {
  const hint = lineOf(part, cell);
  if (!cell.picks) {
    return { placeholder: hint };
  }
  const isAsked = name === undefined && typedIn(cell, part.given[cell.at]) === "";
  return { "aria-description": isAsked ? hint : undefined };
}
function linkOf(given: unknown, isTurned: boolean, isDead: boolean): Attributes {
  const { to = "" } = handsOf(given);
  return {
    href: isSafe(to) && to !== "" && !isDead ? to : undefined,
    "aria-current": isTurned ? "page" : undefined,
    // Without an address, a browser takes it for words.
    ...(isDead ? DEAD_LINK : NO_LINK),
  };
}
function buttonOf(
  part: Part,
  cell: Cell,
  isTurned: boolean,
  disabled: string | undefined,
): Attributes {
  if (cell.tab) {
    const menu = menuOf(part, cell);
    const controls = [idIn(part, cell.tab.paneId), menu["aria-controls"]].filter(Boolean).join(" ");
    return {
      ...menu,
      role: "tab",
      "aria-selected": String(isTurned),
      "aria-controls": controls,
      tabindex: disabled === undefined ? (isTabStop(part, cell) ? "0" : "-1") : undefined,
      "aria-pressed": undefined,
      disabled,
    };
  }
  return {
    "aria-pressed": isTurned ? "true" : undefined,
    ...(cell.menus ? menuOf(part, cell) : foldOf(part, cell)),
    disabled,
  };
}
/** What somebody can use says how it is right now, too. */
function usedOf(part: Part, cell: Cell, name: string | undefined): Attributes {
  const given = part.given[cell.at];
  const { onType } = handsOf(given);
  const isTurned = isOn(cell, given, part);
  const disabled = mark(isOff(cell, given));
  if (hasCheck(cell)) {
    return { ...wrongIn(given), disabled };
  }
  switch (cell.box.kind) {
    case "field":
      return {
        ...{ ...askOf(part, cell, name), "aria-label": name, ...fieldNow(part, cell) },
        ...(onType === null && !isPressed(cell.picks) ? WAITING : { ...TYPING, disabled }),
      };
    case "choice":
      return { ...choiceKit().twin?.choiceSays(part, cell), ...wrongIn(given), disabled };
    case "slider":
      return { ...sliderKit().twin?.rangeSays(cell, given), ...wrongIn(given), disabled };
    case "toggle":
      return {
        ...{ role: "switch", "aria-checked": String(isTurned) },
        ...{ ...wrongIn(given), disabled },
      };
    case "link":
      return { ...linkOf(given, isTurned, disabled !== undefined), ...menuOf(part, cell) };
    default:
      return buttonOf(part, cell, isTurned, disabled);
  }
}
/**
 * Code has turned a field off, and somebody may be in it. A real `disabled` would take the focus and the cursor away, and
 * close the keyboard of a phone.
 */
const WAITING: Attributes = { readonly: "", "aria-disabled": "true", disabled: undefined };
const TYPING: Attributes = { readonly: undefined, "aria-disabled": undefined };
const NO_MENU: Attributes = { "aria-expanded": undefined, "aria-controls": undefined };
const DEAD_LINK: Attributes = { role: "link", "aria-disabled": "true" };
const NO_LINK: Attributes = { role: undefined, "aria-disabled": undefined };
/** What stands in an element is its name already. */
const labelIf = (is: boolean, name: string): Attributes => ({
  "aria-label": is ? name : undefined,
});
/** What somebody drew as a picture, or as a solid thing. No words stand in there. */
const isDrawn = ({ box, holds }: Cell): boolean => !holds && isPicture(box.kind);
/** Whether its element says that it's a picture. One that code gives has another element in there for that. */
function isShown(part: Part, cell: Cell, says: string | undefined): boolean {
  const face = faceOf(part, cell);
  return face ? face.src === undefined && says !== undefined : isDrawn(cell);
}
/** What a box is in a table, and what one hears about it there. */
const saysIn = (part: Part, cell: Cell): Attributes =>
  (isInTable(cell) ? tableKit().roles?.saysIn(part, cell) : undefined) ?? {};
const boxRoleOf = (
  role: string | undefined,
  isButton: boolean,
  isImage: boolean,
): string | undefined => role ?? (isButton ? "button" : isImage ? "img" : undefined);
const stopIndexOf = (canPress: boolean, up: number): string | undefined =>
  canPress ? (up < 0 ? "-1" : "0") : undefined;

function panelRoleOf(part: Part, cell: Cell): Attributes {
  if (cell.tablist && !isScroller(cell) && !cell.isShared) {
    return tablistSays(cell);
  }
  if (!cell.tabpanel) {
    return {};
  }
  const activeAt = cell.tabpanel.find((tabAt) => {
    const tab = part.list.cells[tabAt];
    return tab !== undefined && part.isThere[tabAt] === true && isOn(tab, part.given[tabAt], part);
  });
  const active = activeAt === undefined ? undefined : part.list.cells[activeAt];
  return { role: "tabpanel", "aria-labelledby": active ? idIn(part, active.id) : undefined };
}
function pressOf(part: Part, cell: Cell, says: string, name: string): Attributes {
  const { at, up } = cell;
  const canPress = typeof handsOf(part.given[at]).onPress === "function";
  if (cell.isListOption) {
    return choiceKit().twin?.listOptionPressOf(part, cell, canPress) ?? {};
  }
  const isSilent = isMute(part, cell);
  const isImage = !isSilent && isShown(part, cell, says === "" ? undefined : says);
  const { role, ...more } = saysIn(part, cell);
  // Nobody would find a button inside of a button, and a link neither. And in a table, a row that one can press is still a row.
  const isButton = canPress && !holdsMore(part, cell) && role === undefined;
  return {
    ...labelIf(isImage || (isButton && !isTold(part, cell, says, name)), name),
    role: boxRoleOf(role, isButton, isImage),
    ...panelRoleOf(part, cell),
    "aria-hidden": isSilent ? "true" : undefined,
    ...chosenOf(part, cell),
    ...more,
    ...(cell.menus && (isButton ? menuOf(part, cell) : NO_MENU)),
    // Of all rows, Tab goes to one, and the player says which.
    tabindex: stopIndexOf(canPress, up),
    "data-press": mark(canPress),
    ...sketchedIn(part, cell, name),
  };
}
/** Whether what stands in a box says its name already. */
const isTold = (part: Part, cell: Cell, says: string, name: string): boolean =>
  cell.holds ? isToldInside(part, cell) : !isDrawn(cell) && name === says;
/**
 * Whether somebody uses what code draws there, or it hears of a finger. What they use by its own keys is no picture, and what
 * stands in it can be read. When it does neither and lies on top, every hand goes through it to what is below.
 */
function sketchedIn(part: Part, cell: Cell, name: string): Attributes {
  const sketch = sketchOf(part, cell);
  const { isUsed: isTaken = false, isPointed = false } = sketch ?? {};
  const about = {
    ...{ "data-used": mark(isTaken), "data-pointed": mark(isPointed) },
    "data-through": mark(isLifted(cell) && sketch !== undefined && !isTaken && !isPointed),
  };
  return isTaken ? { ...about, role: "group", tabindex: "0", "aria-label": name } : about;
}
