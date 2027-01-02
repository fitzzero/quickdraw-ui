// The columns of a table on a page that runs. If all rows shared one grid, a browser would take longer for a page of them than
// for a picture. So each row is a grid of its own. Here we ask once how wide the things in it want to be, when it's new or says
// something else, and then all rows of the table get the same numbers.
//
// Of a long list, only those rows count that somebody has seen. So a column can get wider while one scrolls, and never
// narrower. When the items are others, it only counts those that are still in there.
import {
  besideIn,
  fitsClampIn,
  isLow,
  leastBy,
  type Measured,
  saysOf,
  spanOf,
  startOf,
  wantedBy,
} from "#engine/columns";
import type { Part, Spot } from "#engine/given";
import { type Id, idOf, type List } from "#engine/list";
import { type Cell, isRowList } from "#engine/page";
import {
  BAR,
  countOf,
  filledBy,
  kidsOf,
  LEAST,
  type Lined,
  linedAt,
  linedIn,
  measuredTracks,
  type RowsAt,
  SHARES,
  type Sign,
  signOf,
  TRACKS,
  WANTS,
} from "#twin/table";
import { barOf } from "#web/bar";
import { type Asked, longestWord, type Sizes, sizesOf, widest, widthsOf } from "#web/row-sizes";
import { sayRows, saySorted } from "#web/table-says";
import type { Twin } from "#web/twin";

/** What was found out about a row, by its columns. Below zero, nothing is there. */
interface Row {
  /** By this, one knows whether it still says the same. */
  readonly says: string | number;
  readonly most: Sizes;
  /** Only asked for once a table has too little room. */
  least: Sizes | undefined;
}
/** The rows of a long list that somebody has seen, by the ids of their items. */
interface Past {
  readonly rows: Map<Id, Row>;
  /** The items by which that was last put in order. */
  items: unknown;
}
/** What is known about a table. */
interface Known {
  /** By the part that a row is in, and its number there. */
  readonly rows: WeakMap<Part, Map<number, Row>>;
  readonly past: Map<List, Past>;
  measured: Measured;
  /** All by which its columns were made. As long as that is the same, they are. */
  made: readonly unknown[];
  /** What its element says about them. */
  written: readonly string[];
  /** It has less room than its columns want. So how narrow each of them can get counts as well. */
  isNarrow: boolean;
  /** The table is wider than its place. */
  isCut: boolean;
}
interface Table extends Spot {
  readonly cell: Cell;
  readonly known: Known;
}

/** After so many turns, each table has the place that its columns give it. */
const TURNS = 2;

export class Tables {
  private readonly twin: Twin;
  private readonly all = new Map<Part, Map<number, Known>>();
  /** A column has got another width since somebody asked last. */
  private isOther = false;
  /** One of them has become wider than its place, or fits into it again. */
  private isTurned = false;
  /** How wide a scroll bar is. */
  private bar: number | undefined;
  private readonly rowsAt: RowsAt = (part, { at }) => this.twin.rowsAt(part, at);
  constructor(twin: Twin) {
    this.twin = twin;
  }
  /** Another table has come. */
  begin(part: Part, { at }: Cell): void {
    this.all.set(part, (this.all.get(part) ?? new Map<number, Known>()).set(at, newKnown()));
  }
  /** What its rows say about where they stand can be something else by now. */
  count(part: Part): void {
    for (const at of this.all.get(part)?.keys() ?? []) {
      sayRows(this.twin, part, at);
    }
  }
  sort(...[part, cell, element]: Parameters<typeof saySorted>): void {
    saySorted(part, cell, element);
  }
  /** The sign behind the words of a head by which the rows are sorted. */
  signAt(part: Part, at: number): Sign | undefined {
    return signOf(part, part.list.cells[at] as Cell);
  }
  /** How wide the longest word of a box is. */
  wordAt(part: Part, at: number): number {
    return longestWord(this.twin, part, at);
  }
  /** What stands in the columns of a table, for whoever lays it out. */
  measured(part: Part, at: number): Measured | undefined {
    return this.all.get(part)?.get(at)?.measured;
  }
  /** All letters look otherwise now. So everything has to be measured again. */
  forget(): void {
    for (const tables of this.all.values()) {
      for (const at of tables.keys()) {
        tables.set(at, newKnown());
      }
    }
  }
  /** Whether a column has got another width since the last time. */
  hasMoved(): boolean {
    const { isOther } = this;
    this.isOther = false;
    return isOther;
  }
  /** Whether a table is wider than its place. Only then can somebody scroll it to the side. */
  isCut(part: Part, at: number): boolean {
    return this.all.get(part)?.get(at)?.isCut === true;
  }
  /** Whether that is otherwise for one of them since the last time. */
  hasTurned(): boolean {
    const { isTurned } = this;
    this.isTurned = false;
    return isTurned;
  }
  /** Somebody else has written into these, such as a translator. So what stands in the rows around them is as wide as it is now. */
  renew(changed: readonly Node[]): void {
    const tables = [...this.tables()];
    for (const node of tables.length > 0 ? changed : []) {
      const element = node instanceof Element ? node : node.parentElement;
      const { part, at } = this.twin.boxAt(element?.closest("[role=row]")) ?? {};
      for (const { known } of part ? tables : []) {
        known.rows.get(part as Part)?.delete(at ?? 0);
      }
    }
    this.fit();
  }
  /**
   * Gives all columns the room that they need by now. With `isWhole`, all rows count that are there, also those of a long list
   * that nobody has seen. On paper, a table can get any width, so there it says how narrow it can get.
   */
  fit(isWhole = false, isOnPaper = false): void {
    // One that stands in a row of another comes first, because it says how wide its column wants to be.
    const tables = [...this.tables()].reverse();
    if (tables.length === 0) {
      return;
    }
    const bar = barOf(this.twin);
    if (this.bar !== bar) {
      this.bar = bar;
      this.twin.root.style.setProperty(BAR, `${bar}px`);
    }
    // A page can be there before its code, and somebody has scrolled a table to the side in it. While all of its rows are measured, a
    // browser would take it back.
    const back =
      isWhole && !isOnPaper ? tables.map(({ part, at }) => this.twin.hold(part, at)) : [];
    let open = tables.map((table) => {
      const rows = this.rowsIn(table, isWhole);
      this.ask(table, this.freshIn(table, rows));
      return [table, rows, this.settle(table, rows, isOnPaper)] as const;
    });
    // With other columns, a table can get another place, and so can those beside it. One only knows once they have them.
    for (let turn = 0; turn < TURNS && open.some(([, , isOther]) => isOther); turn++) {
      open = open.map(([table, rows]) => [table, rows, this.settle(table, rows, isOnPaper)]);
    }
    for (const goBack of back) {
      goBack();
    }
  }
  /**
   * Somebody may see a row of one of these long lists for the first time, with a word that is wider than all before. Nothing else in
   * the table is new then. So nobody looks at all of its rows, or it would cost more the further one gets.
   */
  look(longs: Iterable<readonly [List, Spot]>): void {
    if (this.bar !== undefined && this.bar !== barOf(this.twin)) {
      // Somebody has zoomed in or out.
      this.fit();
    }
    for (const [list, home] of longs) {
      const table = this.tableOf(home);
      const rows = table ? list.seen.filter((row) => !table.known.rows.has(row)) : [];
      if (table && rows.length > 0) {
        const [first] = list.cells.cells;
        this.add(
          table,
          rows.flatMap((row) => [...linedAt(row, first as Cell, this.rowsAt)]),
        );
      }
    }
  }
  /** The table that a list stands in, also when that is a row of another list. */
  private tableOf({ part, at }: Spot): Table | undefined {
    const { cells } = part.list;
    let cell = cells[at];
    while (cell && !cell.table) {
      cell = cells[cell.up];
    }
    const known = cell && this.all.get(part)?.get(cell.at);
    const home = cell ? undefined : this.twin.homeOf(part);
    return cell && known ? { part, at: cell.at, cell, known } : home && this.tableOf(home);
  }
  /** These rows count from now on as well. */
  private add(table: Table, rows: readonly Lined[]): void {
    const { known } = table;
    const { most, counts } = known.measured;
    const own = filledBy(rows, this.rowsAt).counts;
    if ([...own].some(([list, count]) => count > (counts.get(list) ?? 0))) {
      // One of them has more columns than all others so far.
      this.fit();
      return;
    }
    this.ask(table, this.freshIn(table, rows, counts));
    this.pastOf(known, rows);
    const isWider = rows.some(([row, { at }]) =>
      known.rows
        .get(row)
        ?.get(at)
        ?.most.some((size, nth) => size > (most[nth] ?? -1)),
    );
    if (isWider || known.isNarrow) {
      this.settle(table, this.rowsIn(table, false), false);
    }
  }
  /** Asks the browser how wide these rows are, and keeps that. */
  private ask({ known }: Table, fresh: readonly Fresh[]): void {
    for (const [k, most] of widthsOf(this.twin, fresh, known.measured.counts).entries()) {
      const { row, says } = fresh[k] as Fresh;
      if (most) {
        keep(known, row, { says, most, least: undefined });
      }
    }
  }
  /** All that are there right now. One in a row goes with it. */
  private *tables(): Generator<Table> {
    for (const [part, tables] of this.all) {
      if (!this.twin.elementAt(part, 0)?.isConnected) {
        this.all.delete(part);
        continue;
      }
      for (const [at, known] of tables) {
        if (part.isThere[at]) {
          yield { part, at, known, cell: part.list.cells[at] as Cell };
        }
      }
    }
  }
  /** Its rows. One of a long list counts from when somebody sees it for the first time. */
  private rowsIn({ part, cell, known }: Table, isWhole: boolean): readonly Lined[] {
    return [...linedIn(part, cell, this.rowsAt)].filter(([row]) => {
      const list = isWhole ? undefined : this.listOf(row);
      return !list?.isLong || known.rows.has(row) || list.seen.includes(row);
    });
  }
  private listOf(row: Part): List | undefined {
    const home = this.twin.homeOf(row);
    return home && this.twin.listAt(home.part, home.at);
  }
  /** Those of these rows that nobody has measured yet, or that say something else by now. */
  private freshIn(
    { part, at, known }: Table,
    rows: readonly Lined[],
    counts = filledBy(rows, this.rowsAt).counts,
  ): readonly Fresh[] {
    if (!isSame(counts, known.measured.counts)) {
      // A list in a row has another number of columns. So all that stands behind it is in other ones.
      const { style } = this.twin.elementAt(part, at);
      for (const list of new Set([...known.measured.counts.keys(), ...counts.keys()])) {
        style.setProperty(countOf(list), `${counts.get(list) ?? ""}`);
      }
      Object.assign(known, newKnown(), { measured: { most: [], least: [], counts } });
    }
    return rows.flatMap((row) => {
      const says = this.saidIn(row);
      return known.rows.get(row[0])?.get(row[1].at)?.says === says
        ? []
        : [{ row, says, isThere: filledBy([row], this.rowsAt, counts).isThere }];
    });
  }
  /** What a row says, as something short that is another one when it says anything else. */
  private saidIn([part, row]: Lined): string | number {
    const cells = part.list.cells.slice(row.at, row.end);
    return row.at === 0 && !cells.some(({ rows }) => rows)
      ? part.changes
      : cells.map((cell) => this.saidBy(part, cell)).join("\n");
  }
  private saidBy(part: Part, { at, rows }: Cell): string {
    if (!part.isThere[at]) {
      return "";
    }
    const saidOf = (row: Part): string =>
      row.list.cells.map((cell) => this.saidBy(row, cell)).join("\t");
    const words = part.marks[at]?.html ?? part.words[at] ?? "";
    return rows ? this.twin.rowsAt(part, at).map(saidOf).join("\r") : `${words}.`;
  }
  /** Tells a table its columns, and says whether they're others than before. */
  private settle(table: Table, rows: readonly Lined[], isOnPaper: boolean): boolean {
    const { part, at, cell, known } = table;
    const { gap = 0 } = cell.table ?? {};
    const element = this.twin.elementAt(part, at);
    const { counts } = known.measured;
    const says = saysOf(part, cell, counts);
    const all = [
      ...rows.flatMap(([row, { at: nth }]) => known.rows.get(row)?.get(nth) ?? []),
      ...this.pastOf(known, rows),
    ];
    // The browser says it in whole pixels. With one less, it's never too much.
    const room = this.twin.scrollerAt(part, at).clientWidth - 1;
    const made = [room, this.bar, isOnPaper, ...says, ...all];
    if (made.length === known.made.length && made.every((one, k) => one === known.made[k])) {
      return false;
    }
    known.made = made;
    const most = widest(all.map((one) => one.most));
    const edges = besideIn(cell, { most }, this.bar ?? 0);
    const wants = { most, least: most.map(() => 0), counts };
    const wanted = wantedBy(wants, says, gap) + edges;
    const isNarrow = isOnPaper || wanted > room;
    known.isNarrow = isNarrow;
    known.measured = isNarrow ? { ...wants, least: this.leastOf(known, rows, all) } : wants;
    const least = isNarrow ? leastBy(known.measured, says, gap) + edges : 0;
    const written = [measuredTracks(known.measured, says, gap), `${least}px`, `${wanted}px`];
    const isOther = written.some((one, k) => one !== known.written[k]);
    if (isOther) {
      // Whoever has scrolled it to the side still sees the same columns, also when they scroll down and one of those gets wider.
      const goBack = this.twin.hold(part, at);
      for (const [k, name] of [TRACKS, LEAST, WANTS].entries()) {
        element.style.setProperty(name, written[k] ?? "");
      }
      goBack();
    }
    this.isOther ||= isOther;
    known.written = written;
    this.isTurned ||= known.isCut !== least > room + 1;
    known.isCut = least > room + 1;
    // From now on, each of its rows is a grid of its own.
    element.removeAttribute(SHARES);
    return isOther;
  }
  /** How narrow each column can get, by the rows that are there. All others say it once somebody sees them again. */
  private leastOf(known: Known, rows: readonly Lined[], all: readonly Row[]): Sizes {
    const { counts } = known.measured;
    const open = rows.flatMap((row) => {
      const own = known.rows.get(row[0])?.get(row[1].at);
      if (!own || own.least) {
        return [];
      }
      const low = isLow(row[1]);
      const canClamp = low ? clampedInLowRow(row, counts, this.rowsAt) : undefined;
      if (low && (!canClamp || !canClamp.some(Boolean))) {
        own.least = own.most;
        return [];
      }
      return [{ row, own, isThere: own.most.map((size) => size >= 0), canClamp }];
    });
    for (const [k, least] of sizesOf(this.twin, open, "min-content").entries()) {
      const { own, canClamp } = open[k] ?? {};
      if (own && least) {
        own.least = canClamp
          ? least.map((size, nth) => (canClamp[nth] ? size : (own.most[nth] ?? size)))
          : least;
      }
    }
    const { length } = widest(all.map(({ most }) => most));
    const least = widest(all.map((one) => one.least ?? []));
    return Array.from({ length }, (_, nth) => Math.max(0, least[nth] ?? 0));
  }
  /** Rows of long lists that somebody has seen, and that are still in their list, whether they're there right now or not. */
  private pastOf({ past, rows: known }: Known, rows: readonly Lined[]): readonly Row[] {
    for (const [row, { at }] of rows) {
      const list = at === 0 ? this.listOf(row) : undefined;
      const [id, own] = [list?.isLong ? list.idOf(row) : undefined, known.get(row)?.get(at)];
      if (list && id !== undefined && own) {
        const seen = past.get(list) ?? { rows: new Map<Id, Row>(), items: list.all };
        past.set(list, seen);
        seen.rows.set(id, own);
      }
    }
    for (const [list, seen] of past) {
      if (seen.items !== list.all) {
        seen.items = list.all;
        const ids = new Set(list.all.map(idOf));
        for (const id of [...seen.rows.keys()].filter((one) => !ids.has(one))) {
          seen.rows.delete(id);
        }
      }
    }
    return [...past.values()].flatMap(({ rows: seen }) => [...seen.values()]);
  }
}
/** A row that has to be measured, because nobody has done that yet, or it says something else by now. */
interface Fresh extends Asked {
  readonly says: string | number;
}
const newKnown = (): Known => ({
  ...{ rows: new WeakMap(), past: new Map(), made: [], written: [] },
  ...{ isNarrow: false, isCut: false },
  measured: { most: [], least: [], counts: new Map() },
});
function clampedInLowRow(
  [part, row]: Lined,
  counts: Measured["counts"],
  rowsAt: RowsAt,
): readonly boolean[] {
  const can: boolean[] = [];
  for (const kid of kidsOf(part.list, row).filter(({ at }) => part.isThere[at])) {
    const start = startOf(kid, counts);
    const isList = isRowList(kid);
    const own = isList ? rowsAt(part, kid).length : spanOf(kid, counts);
    if (isList) {
      for (const [k, item] of rowsAt(part, kid).entries()) {
        const cell = item.list.cells[0];
        const fits = cell !== undefined && fitsClampIn(row, cell, item.list.cells);
        can[start + k] = (can[start + k] ?? true) && fits;
      }
    } else {
      const fits = fitsClampIn(row, kid, part.list.cells);
      for (let nth = start; nth < start + own; nth++) {
        can[nth] = (can[nth] ?? true) && fits;
      }
    }
  }
  return can;
}
function keep({ rows }: Known, [part, { at }]: Lined, own: Row): void {
  rows.set(part, (rows.get(part) ?? new Map<number, Row>()).set(at, own));
}
const isSame = (one: ReadonlyMap<number, number>, other: ReadonlyMap<number, number>): boolean =>
  one.size === other.size && [...one].every(([list, count]) => other.get(list) === count);
