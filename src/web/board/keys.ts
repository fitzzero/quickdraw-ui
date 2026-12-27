// The keys of a board. A letter chooses a tool. The others are about what is selected, take back, find a page, or are
// about what one sees. Whoever may only look has less of them.
import { isSameTurn, TURNS } from "#board/turn";
import { around } from "#bones/address";
import { duplicate, remove } from "#web/board/changes";
import { look } from "#web/board/commands";
import { DrawArrow } from "#web/board/draw-arrow";
import type { Field } from "#web/board/field";
import { zoomBy, zoomTo } from "#web/board/foot";
import { isFind, turnPages } from "#web/board/pages";
import type { Surface } from "#web/board/surface";

/** Says whether the key was one of the board's. */
export function takeKey(event: KeyboardEvent, surface: Surface, field: Field): boolean {
  const { act, picked, canDraw, ears } = surface;
  if (act) {
    return act.key?.(event.key) === true;
  }
  if (isFind(event)) {
    // With only a few pages, there is nothing to find, and this key belongs to the browser.
    return turnPages(surface);
  }
  if (event.ctrlKey || event.metaKey) {
    return takeWithCtrl(event, surface);
  }
  if (event.key === ">" && picked !== undefined && canDraw) {
    surface.act = new DrawArrow(
      surface,
      picked,
      (name, isNew) => isNew && field.change(name, true),
    );
    ears.wake();
    return true;
  }
  return (
    !event.altKey &&
    (takeForFace(event.key, surface) ||
      takeForView(event.key, surface) ||
      takePlain(event.key, surface, field))
  );
}
/**
 * The number on a face of the die is also its key, on a number block and above the letters. Somebody can hold it down,
 * so the one from which they look already does nothing.
 */
function takeForFace(key: string, surface: Surface): boolean {
  const to = TURNS[Number(key) - 1];
  if (to && !isSameTurn(to, surface.angle.goal)) {
    surface.turnTo(to);
  }
  return to !== undefined;
}
/** What one sees. */
function takeForView(key: string, surface: Surface): boolean {
  switch (key) {
    case "Home":
      look(surface, "all");
      return true;
    case "+":
    case "-":
      zoomBy(surface, key === "+");
      return true;
    case "0":
      zoomTo(surface, 1);
      return true;
    case "e":
    case "E":
    case "F2":
      surface.ears.edit?.(key === "F2" ? "name" : "turn");
      return surface.canDraw;
    default:
      return false;
  }
}
/** The same with Ctrl, or with Cmd on a Mac. */
function takeWithCtrl(event: KeyboardEvent, surface: Surface): boolean {
  const { canDraw, picked } = surface;
  const key = event.key.toLowerCase();
  const isBack = canDraw && (key === "z" || key === "y");
  // With nothing selected, this key belongs to the browser.
  const isCopy = canDraw && key === "d" && !event.shiftKey && picked !== undefined;
  if (isBack) {
    surface.undo(event.shiftKey || key === "y");
  } else if (isCopy) {
    duplicate(surface);
  }
  return isBack || isCopy;
}
function takePlain(key: string, surface: Surface, field: Field): boolean {
  const { tools, picked, selected, canDraw } = surface;
  if (key === "Escape") {
    surface.pick((picked && around(picked)) || undefined);
    return selected !== undefined;
  }
  if (selected !== undefined && canDraw && (key === "Delete" || key === "Backspace")) {
    remove(surface);
    return true;
  }
  if (key === "Enter" && tools.now.does === "try") {
    surface.ears.tryPage?.(picked);
    return true;
  }
  if (selected !== undefined && canDraw && key === "Enter") {
    write(surface, field);
    return true;
  }
  return tools.chooseBy(key);
}
function write({ picked, selected = "" }: Surface, field: Field): void {
  if (picked === undefined) {
    field.change(selected);
  } else {
    field.write(picked);
  }
}
