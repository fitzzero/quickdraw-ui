// For tests only: a page whose lists change, as a player has it, only without a browser. Where one sees a row is read from
// the table of places, so it's what a painter gets.
import type { Tree } from "#bones/tree";
import { BARE } from "#engine/fixture";
import { Composer, type View } from "#engine/frame";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { layOut, layOutRow, type Ruler } from "#engine/layout";
import { List } from "#engine/list";
import { Moves } from "#engine/moves";
import { type Cell, isHanging, prepare } from "#engine/page";
import { newDrawn } from "#engine/part";
import { PLACE } from "#engine/places";

export const [WIDE, HIGH, LETTER] = [300, 400, 8];

/** Where one sees a row, and how much of it. */
export interface Seen {
  readonly says: string;
  readonly at: number;
  readonly much: number;
}
export class Page {
  readonly part: Part;
  readonly moves: Moves;
  readonly view: View;
  /** How far the box that scrolls is scrolled. From its end, that's below zero. */
  scrolled = 0;
  /** The name of the box in each row that somebody reads there. Without it, it's the row that counts. */
  private readonly reads: string | undefined;
  private readonly lists = new Map<Part, Map<number, List>>();
  constructor(tree: Tree, values: unknown, { skin = BARE, scale = 1, reads = "" } = {}) {
    this.reads = reads;
    this.part = newPart(prepare(tree, "Home", skin));
    this.view = {
      ...{ x: 0, y: 0, scale },
      clip: { left: 0, top: 0, right: WIDE * scale, bottom: HIGH * scale, round: 0 },
    };
    const listAt = (part: Part, at: number): List | undefined => this.lists.get(part)?.get(at);
    this.moves = new Moves({ listAt, scrolledTo: () => this.scrolled }, scale);
    this.fill(this.part, values);
    this.reach();
    this.layOut();
  }
  /** Shows other values, and brings the page `scrolled` that far, so that nobody gets pushed. */
  show(values: unknown, scrolled = this.scrolled): void {
    const glide = this.moves.remember(this.part, this.view);
    this.fill(this.part, values);
    this.scrolled = scrolled;
    this.reach();
    glide(() => this.layOut());
  }
  /** What a painter gets at this time, from the back to the front. */
  at(time: number): readonly Seen[] {
    this.moves.step(time);
    return this.seen();
  }
  seen(): readonly Seen[] {
    return this.drawn().map(({ says, at, much }) => ({ says, at, much }));
  }
  /** Those of which one sees anything. One that holds others only counts while one sees its beginning. */
  inSight(): readonly Seen[] {
    const { scale } = this.view;
    const seen = this.drawn().filter(({ part, high, at, much }) => {
      const isGroup = part.list.cells.some(({ rows }) => rows);
      // A strip of less than a pixel and a half counts for nothing.
      const least = isGroup ? 0 : 1.5 - high;
      return much > 0.01 && at >= least * scale && at <= (HIGH - 1.5) * scale;
    });
    return seen.map(({ says, at, much }) => ({ says, at, much }));
  }
  private drawn(): readonly (Seen & { readonly part: Part; readonly high: number })[] {
    const rows: { readonly part: Part; readonly first: number }[] = [];
    const composer = new Composer({
      rowsOf: (part, at) => this.rowsAt(part, at),
      scrolledTo: () => this.scrolled,
      drawnOf: (part) => {
        rows.push({ part, first: composer.places.count });
        const drawn = newDrawn();
        for (const { at, rows: own } of part.list.cells) {
          if (own && part.isThere[at]) {
            drawn.cuts.push({ before: 0, at });
          }
        }
        return drawn;
      },
    });
    composer.add(this.part, {
      ...this.view,
      more: this.moves.isInRows ? this.view.clip.bottom : 0,
    });
    const { data } = composer.places;
    return rows.slice(1).map(({ part, first }) => {
      const read = part.list.cells.find(({ box }) => box.name === this.reads);
      const top = data[first * PLACE + 1] ?? 0;
      return {
        part,
        says: read ? (part.words[read.at] ?? "") : saysOf(part),
        at: top + (part.y[read?.at ?? 0] ?? 0) * this.view.scale,
        high: part.h[read?.at ?? 0] ?? 0,
        much: Math.round((data[first * PLACE + 8] ?? 0) * 1000) / 1000,
      };
    });
  }
  listOf(name: string, part = this.part): List {
    const { at } = part.list.cells.find(({ box, rows }) => rows && box.name === name) as Cell;
    return this.lists.get(part)?.get(at) as List;
  }
  private rowsAt(part: Part, at: number): readonly Part[] {
    const list = this.lists.get(part)?.get(at) as List;
    const rows = this.moves.inOrder(list, list.isLong ? list.around(0) : list.rows);
    for (const one of rows.filter(({ number }) => list.isLong && number >= 0)) {
      layOutRow(one, this.ruler, part, at);
    }
    return rows;
  }
  private fill(part: Part, values: unknown): void {
    take(part, values);
    const lists = this.lists.get(part) ?? new Map<number, List>();
    this.lists.set(part, lists);
    for (const cell of part.list.cells.filter(({ rows }) => rows)) {
      const list = lists.get(cell.at) ?? new List(cell.rows as never, cell.pitch);
      lists.set(cell.at, list);
      for (const one of list.give(part.isThere[cell.at] ? rowsOf(part, cell) : undefined)) {
        this.fill(one, list.valuesOf(one));
      }
    }
  }
  private reach(): void {
    const lists = [...(this.lists.get(this.part)?.values() ?? [])];
    const highOf = (all: readonly List[]): number =>
      all.reduce((sum, { count, pitch }) => sum + count * pitch, 0);
    for (const [k, list] of lists.entries()) {
      if (list.isLong) {
        // What opens at its end begins far above that. And others can stand before this one, or after it.
        const isFromEnd = this.part.list.cells.some(isHanging);
        const from =
          this.scrolled + (isFromEnd ? highOf(lists.slice(k)) - HIGH : -highOf(lists.slice(0, k)));
        const fresh = list.see(from, from + HIGH, 0, ({ glide }) => glide !== undefined);
        for (const one of fresh) {
          this.fill(one, list.valuesOf(one));
        }
      }
    }
  }
  private layOut(): void {
    layOut(this.part, this.ruler, { wide: WIDE, high: HIGH });
  }
  private readonly ruler: Ruler = {
    wide: (part, at) => (part.words[at] ?? "").length * LETTER,
    lines: (part, at, wide) =>
      Math.max(1, Math.ceil(((part.words[at] ?? "").length * LETTER) / Math.max(1, wide))),
    rows: (part, at) => {
      const list = this.lists.get(part)?.get(at);
      return list?.isLong ? list.count : (list?.rows ?? []);
    },
    bar: () => 0,
  };
}
const saysOf = ({ words }: Part): string => words.find((one) => one) ?? "";
