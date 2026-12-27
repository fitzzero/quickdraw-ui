// "States" and "Many" in the bar at the selected box, and what it shows for a part that is used again. Everything about
// them is in here, so that whoever shows them only has to ask for them.
import { canHold } from "#board/home";
import { cellAt, numberOf, statesAt } from "#board/lay";
import { alwaysThere, type Given, newState, turnsTo } from "#board/states";
import { entryAt, find } from "#bones/address";
import type { Cell } from "#engine/page";
import type { Item } from "#web/board/bar";
import type { Field } from "#web/board/field";
import { bringIntoSight } from "#web/board/sight";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";

/** The selected box on its page, with the facts of the part that it repeats, and what one knows about its states. */
function pickedOn(surface: Surface): { readonly cell: Cell; readonly given?: Given } | undefined {
  const { picked = "" } = surface;
  const { page, part } = surface.sheetNamed(picked.split(".")[0])?.laid ?? {};
  const at = page ? numberOf(page, picked) : -1;
  const given = part && statesAt(part, at);
  return page && at >= 0 ? { cell: cellAt(page, at), ...(given && { given }) } : undefined;
}
/** Every state of the selected box, a new one, and that this box is there in all states of the one around it. */
export function statesOfPicked(surface: Surface, field: Pick<Field, "ask">): Item {
  const { picked = "", copy } = surface;
  const { cell, given } = pickedOn(surface) ?? {};
  const isHome = cell !== undefined && canHold(cell);
  const isLate = entryAt(copy.shown, picked)?.box.onlyIn !== undefined;
  const itemFor = (says: string, id: string, onPress: () => void): Item => ({
    ...{ icon: "states", id, says, onPress },
  });
  const states = (given?.states ?? []).map((says): Item => {
    const press = (): void => surface.choose(picked, given && turnsTo(given, says));
    return { ...itemFor(says, `state ${says}`, press), isOn: says === given?.is };
  });
  const news = itemFor("New state", "new state", () =>
    field.ask(picked, "New state", (path, words) => addState(surface, path, words)),
  );
  const always = itemFor("Always there", "always", () => surface.make(alwaysThere(picked)));
  return {
    ...{ icon: "states", says: "States", isSlim: true, isOff: !isHome && !isLate, isList: true },
    opens: [...(isHome ? [...states, news] : []), ...(isLate ? [always] : [])],
  };
}
/** Somebody has typed how the new state is called. What was in the box goes along in the same step, and then it's empty. */
export function addState(surface: Surface, path: string, words: string): void {
  const news = surface.has(path) ? newState(surface.copy.shown, path, words) : undefined;
  if (!surface.has(path)) {
    surface.lose(path);
  } else if (news && (news.changes.length === 0 || surface.make(news.changes))) {
    surface.choose(path, news.state);
  }
}
/**
 * Whether this is so for the selected box, and whether nobody can change that: a page is always there once and lies on
 * nothing, and what a part says about itself, nobody can take away where it's used again.
 */
export function isSoFor(
  surface: Surface,
  fact: "many" | "over",
): { readonly isOn: boolean; readonly isOff: boolean } {
  const { picked = "", copy } = surface;
  const isOn = pickedOn(surface)?.cell.box[fact] !== undefined;
  const isOwn = entryAt(copy.shown, picked)?.box[fact] !== undefined;
  return { isOn, isOff: !picked.includes(".") || (isOn && !isOwn) };
}
/** A box that can be there any number of times. */
export function manyOfPicked(surface: Surface): Item {
  const { picked = "" } = surface;
  const { isOn: isMany, isOff } = isSoFor(surface, "many");
  return {
    ...{ icon: "many", says: "Many", isSlim: true, isOn: isMany, isOff },
    onPress: () => {
      const change = isMany
        ? { facts: {}, not: ["many" as const] }
        : { facts: { many: true as const } };
      surface.make([{ do: "set", box: picked, ...change }]);
    },
  };
}

// --- a part used again

/** The part that the selected box repeats, by its address. */
export function partOfPicked({ picked = "", copy }: Surface): string | undefined {
  const { same } = entryAt(copy.shown, picked)?.box ?? {};
  return same === undefined ? undefined : find(copy.shown, same).path;
}
/** The name of the selected box, and where the same one stands. */
export function nameOfPicked(surface: Surface, says: string): Pick<Item, "says" | "also"> {
  const part = partOfPicked(surface);
  const [page = "", ...inside] = part?.split(".") ?? [];
  const how = inside.length > 0 ? "as on" : "as";
  return { says, ...(part !== undefined && { also: ["same", how, page] }) };
}
/** Selects the part itself and shows it. There, one can change it. */
export function goToPart(surface: Surface): void {
  const part = partOfPicked(surface);
  if (part !== undefined) {
    bringIntoSight(surface, part, surface.pane.high);
  }
}
/** A narrow window only has room for the sign. */
export function goThere(surface: Surface): Item {
  const isSlim = surface.pane.wide < WIDE;
  return {
    ...{ icon: "go", id: isSlim ? "go" : "go there", says: "Go there", isSlim },
    isAway: partOfPicked(surface) === undefined,
    onPress: () => goToPart(surface),
  };
}
