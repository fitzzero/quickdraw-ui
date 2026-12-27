// The keys of a board. Most of them are about what is selected. The others take back, find a page, or show the whole
// board. Whoever may only look has the last two of those, and Escape.
import { around } from "#bones/address";
import { duplicate, remove } from "#web/board/changes";
import { look } from "#web/board/commands";
import { DrawArrow } from "#web/board/draw-arrow";
import type { Field } from "#web/board/field";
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
  if (event.key === "Home") {
    look(surface, "all");
    return true;
  }
  if (event.key === ">" && picked !== undefined && canDraw) {
    surface.act = new DrawArrow(surface, picked, (name) => field.change(name, "", true));
    ears.wake();
    return true;
  }
  return !event.altKey && takeForPicked(event.key, surface, field);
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
function takeForPicked(key: string, surface: Surface, field: Field): boolean {
  const { picked, selected, canDraw } = surface;
  if (selected === undefined || (!canDraw && key !== "Escape")) {
    return false;
  }
  switch (key) {
    case "Delete":
    case "Backspace":
      remove(surface);
      return true;
    case "Escape":
      surface.pick((picked && around(picked)) || undefined);
      return true;
    default: {
      const isLetter = key.length === 1 && key !== " ";
      if (isLetter || key === "Enter") {
        // Whoever types means what is selected.
        write(surface, field, isLetter ? key : "");
      }
      return isLetter || key === "Enter";
    }
  }
}
function write({ picked, selected = "" }: Surface, field: Field, first: string): void {
  if (picked === undefined) {
    field.change(selected, first);
  } else {
    field.write(picked, first);
  }
}
