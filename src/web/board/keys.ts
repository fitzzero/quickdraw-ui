// The keys of a board. All of them are about what is selected, except for the ones that take back.
import { around } from "#bones/address";
import { remove } from "#web/board/changes";
import { look } from "#web/board/commands";
import { DrawArrow } from "#web/board/draw-arrow";
import type { Field } from "#web/board/field";
import type { Surface } from "#web/board/surface";

/** Says whether the key was one of the board's. */
export function takeKey(event: KeyboardEvent, surface: Surface, field: Field): boolean {
  const { act, picked, ears } = surface;
  if (act) {
    return act.key?.(event.key) === true;
  }
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (event.ctrlKey || event.metaKey) {
    const isTaken = key === "z" || key === "y";
    if (isTaken) {
      surface.undo(event.shiftKey || key === "y");
    }
    return isTaken;
  }
  if (key === "Home") {
    look(surface, "all");
    return true;
  }
  if (key === ">" && picked !== undefined) {
    surface.act = new DrawArrow(surface, picked, (name) => field.change(name, "", true));
    ears.wake();
    return true;
  }
  return !event.altKey && takeForPicked(event.key, surface, field);
}
function takeForPicked(key: string, surface: Surface, field: Field): boolean {
  const { picked, noted = surface.led } = surface;
  if (picked === undefined && noted === undefined) {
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
function write({ picked, led, noted = led }: Surface, field: Field, first: string): void {
  if (picked !== undefined) {
    field.write(picked, first);
  } else if (noted !== undefined) {
    field.change(noted, first);
  }
}
