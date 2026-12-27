// What somebody only looks at in the editor, before they choose it: the page as it would be. The mouse goes over a list, or a
// number goes up and down, and the board shows it. Nothing comes of that by itself.
import type { Change } from "#bones/act";
import { change } from "#bones/change";
import { now } from "#board/follow";
import { layPage } from "#board/lay";
import { choose, lookingAfter, NO_STATES } from "#board/states";
import type { Act, Ghost } from "#web/board/act";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export class Preview implements Act {
  readonly cursor = "";
  readonly ghosts: readonly Ghost[];
  private readonly selected: string | undefined;
  private readonly parts: readonly Sheet["laid"]["part"][];

  /** It's about what is selected right now, on these pages as they were. */
  constructor(ghosts: readonly Ghost[], { selected }: Surface, sheets: readonly Sheet[]) {
    [this.ghosts, this.selected] = [ghosts, selected];
    this.parts = sheets.map(({ laid }) => laid.part);
  }
  /** Whether it's still about that, and nobody has drawn on those pages since. */
  isStill({ selected, sheets }: Surface): boolean {
    const all = new Set(sheets.all.map(({ laid }) => laid.part));
    return selected === this.selected && this.parts.every((part) => all.has(part));
  }
  move(): void {
    // The mouse is somewhere else, over the editor.
  }
  end(): void {
    // Whoever chooses it makes the changes themselves.
  }
  show(): void {
    // The page itself shows it.
  }
}
/**
 * These pages after the changes. `path` is the box that all of them are about, if it's only one. It's selected already, so
 * nothing else marks it, and one sees it just as it would be.
 */
export function changed(
  sheets: readonly Sheet[],
  changes: readonly Change[],
  path?: string,
): readonly Ghost[] {
  const [first] = sheets;
  if (!first) {
    return [];
  }
  const { tree, moved } = change(first.laid.tree, changes);
  const to = (address: string): string => now(address, moved);
  return sheets.map(({ name, laid }) => {
    // One still looks at the same states. Otherwise the page would jump back to the first of them.
    const means = lookingAfter(laid.means, changes);
    const over = means.over && { over: to(path ?? means.over) };
    const after = layPage(tree, to(name), { ...means, ...over });
    return { page: name, laid: after, ...(moved.size > 0 && { moved }) };
  });
}
/** The page while this box shows another state, or none of them. */
export function turned({ name, laid }: Sheet, box: string, state: string | undefined): Ghost {
  const { tree, means } = laid;
  const states = choose(tree, means.states ?? NO_STATES, box, state);
  return { page: name, laid: layPage(tree, name, { ...means, states }) };
}
