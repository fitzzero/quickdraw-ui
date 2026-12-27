// What somebody only looks at in the editor, before they choose it: the page as it would be. The mouse goes over a list, or a
// number goes up and down, and the board shows it. Nothing comes of that by itself.
import type { Change } from "#bones/act";
import { change } from "#bones/change";
import { layPage } from "#board/lay";
import { choose, lookingAfter, NO_STATES } from "#board/states";
import type { Act, Ghost } from "#web/board/act";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export class Preview implements Act {
  readonly cursor = "";
  readonly ghosts: readonly Ghost[];
  private readonly path: string;
  private readonly from: Sheet["laid"];

  /** `path` is the box that it's about, on this page as it was. */
  constructor(ghost: Ghost, path: string, { laid }: Sheet) {
    [this.ghosts, this.path, this.from] = [[ghost], path, laid];
  }
  /** Whether it's still about what is selected, and nobody has drawn on that page since. */
  isStill({ picked, sheets }: Surface): boolean {
    const sheet = sheets.all.find(({ laid }) => laid.part === this.from.part);
    return sheet !== undefined && picked === this.path;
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
 * The page after these changes. `path` is the box that all of them are about. It's selected already, so nothing else marks it,
 * and one sees it just as it would be.
 */
export function changed({ name, laid }: Sheet, path: string, changes: readonly Change[]): Ghost {
  const { tree, moved } = change(laid.tree, changes);
  const [box, screen] = [path, name].map((one) => moved.get(one) ?? one) as [string, string];
  // One still looks at the same states. Otherwise the page would jump back to the first of them.
  const means = lookingAfter(laid.means, changes);
  const after = layPage(tree, screen, { ...means, ...(means.over && { over: box }) });
  return { page: name, laid: after, ...(moved.size > 0 && { moved }) };
}
/** The page while this box shows another state, or none of them. */
export function turned({ name, laid }: Sheet, box: string, state: string | undefined): Ghost {
  const { tree, means } = laid;
  const states = choose(tree, means.states ?? NO_STATES, box, state);
  return { page: name, laid: layPage(tree, name, { ...means, states }) };
}
