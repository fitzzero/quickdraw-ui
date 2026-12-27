// The keys of a board. All of them are about what is selected, except for the ones that take back. Whoever may
// only look has two of them.
import { around } from "#bones/address";
import { duplicate, remove } from "#web/board/changes";
import { look } from "#web/board/commands";
import type { Field } from "#web/board/field";
import type { Surface } from "#web/board/surface";

/** Says whether the key was one of the board's. */
export function takeKey(event: KeyboardEvent, surface: Surface, field: Field): boolean {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const { canDraw, picked } = surface;
  if (event.ctrlKey || event.metaKey) {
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
  if (key === "Home") {
    look(surface, "all");
    return true;
  }
  return !event.altKey && takeForPicked(event.key, surface, field);
}
function takeForPicked(key: string, surface: Surface, field: Field): boolean {
  const { picked, noted, canDraw } = surface;
  if ((picked === undefined && noted === undefined) || (!canDraw && key !== "Escape")) {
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
function write({ picked, noted }: Surface, field: Field, first: string): void {
  if (picked !== undefined) {
    field.write(picked, first);
  } else if (noted !== undefined) {
    field.change(noted, first);
  }
}
