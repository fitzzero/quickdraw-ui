// The rows of a list. A row belongs to its item, by the item's id, for as long as that is in the list.
// So it keeps its elements, its focus and its shapes when it moves. And it runs again only when its
// item is another one, or what all rows share.
import type { Item, Rows } from "#draw/needs";
import { newPart, type Part } from "#engine/given";
import type { Cells } from "#engine/page";

type Id = string | number;
const idOf = (item: Item): Id => (typeof item === "object" ? item.id : item);
const NOTHING: Rows<unknown> = { items: undefined, row: () => undefined, shared: undefined };

export class List {
  /** The boxes of one row. */
  readonly cells: Cells;
  /** The rows in their order. It stays the same array for as long as nothing in that changes. */
  rows: readonly Part[] = [];
  private given = NOTHING;
  private byId: ReadonlyMap<Id, Part> = new Map();
  private readonly items = new WeakMap<Part, Item>();
  constructor(cells: Cells) {
    this.cells = cells;
  }

  /** Takes what `each` gave. Says which rows have to run: new ones, and those that show something else. */
  give(given = NOTHING): readonly Part[] {
    const { given: before, byId, rows } = this;
    const { items, shared } = given;
    const isShared = shared === before.shared;
    this.given = given;
    if (isShared && items === before.items) {
      return [];
    }
    const now = new Map<Id, Part>();
    const old: Part[] = [];
    const next = (items ?? []).map((item) => {
      const id = idOf(item);
      // Of two items with the same id, only one can have the row from before.
      const known = now.has(id) ? undefined : byId.get(id);
      const row = known ?? newPart(this.cells);
      now.set(id, row);
      if (!known || !isShared || this.items.get(row) !== item) {
        this.items.set(row, item);
        old.push(row);
      }
      return row;
    });
    this.byId = now;
    if (next.length !== rows.length || next.some((row, at) => row !== rows[at])) {
      this.rows = next;
    }
    return old;
  }
  /**
   * What a row shows right now. A press takes its function from here, so it never gets an old one: the
   * row itself may have run long ago. `given` is what `each` would give by now.
   */
  valuesOf(row: Part, { row: show, shared } = this.given): unknown {
    return show(this.items.get(row) as never, shared as never);
  }
}
