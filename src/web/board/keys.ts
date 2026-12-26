// The keys of a board. All of them are about what is selected, except for the ones that take back.
import { around } from "#bones/address";
import { look, remove } from "#web/board/commands";
import type { Field } from "#web/board/field";
import type { Surface } from "#web/board/surface";

/** Says whether the key was one of the board's. */
export function takeKey(event: KeyboardEvent, surface: Surface, field: Field): boolean {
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
  const { picked } = surface;
  return picked !== undefined && !event.altKey && takeFor(picked, event.key, surface, field);
}
function takeFor(picked: string, key: string, surface: Surface, field: Field): boolean {
  switch (key) {
    case "Delete":
    case "Backspace":
      remove(surface);
      return true;
    case "Escape":
      surface.pick(around(picked) || undefined);
      return true;
    case "Enter":
      field.write(picked);
      return true;
    default:
      if (key.length !== 1 || key === " ") {
        return false;
      }
      // Whoever types means what is selected.
      field.write(picked, key);
      return true;
  }
}
