// A hand carries several pages and sentences at once. They keep how they lie to each other, all of them together click into
// lines like one page, and they go to the nearest place where none of them lies on anything.
import { type Point, type Rect, spanOf } from "#board/rect";
import { idIn, isWords, type Lying, placed } from "#board/several";
import { freePlaceFor } from "#board/view";
import { type Act, draftOf, type Follow, type Over, type Tells } from "#web/board/act";
import { lyingNow, lyingOn, takenBut } from "#web/board/lying";
import type { Sentence } from "#web/board/sentences";
import { PageSnapping, type Reach } from "#web/board/snap-page";
import type { Surface } from "#web/board/surface";

/** Around a sentence there is a bit of room. */
const OUT = 6;

export class CarrySeveral implements Act {
  readonly cursor = "grabbing";
  readonly ghosts = [];
  words: readonly Sentence[] = [];
  private readonly surface: Surface;
  private readonly snapping: PageSnapping;
  private readonly from: Point;
  /** Where each of them was when the hand took them. */
  private was: ReadonlyMap<string, Point>;
  /** The first page of them that somebody else has taken away. */
  private lost: string | undefined;
  /** Where one sees them, and where they go when the hand lets go. */
  private seen: readonly Lying[] = [];
  private free: readonly Lying[] = [];

  /** They are what is selected. */
  constructor(surface: Surface, from: Point, reach?: Reach) {
    [this.surface, this.from] = [surface, from];
    this.snapping = new PageSnapping(surface, reach);
    this.was = new Map(lyingNow(surface).map(({ name, x, y }) => [name, [x, y]]));
    // Whatever they are in line with already is nothing new.
    this.put([0, 0]);
  }
  /**
   * Each of them from the corner of all of them on, and that corner. Somebody else may have drawn in one meanwhile. A sentence
   * goes along with the pages, and only those stand in line with anything.
   */
  private get own(): { readonly whole: Rect; readonly parts: readonly Lying[] } | undefined {
    const all = lyingOn(this.surface).flatMap((one): readonly Lying[] => {
      const [x, y] = this.was.get(one.name) ?? [];
      return x === undefined || y === undefined ? [] : [{ ...one, x, y }];
    });
    const pages = all.filter((one) => !one.isWords);
    const whole = spanOf(pages.length > 0 ? pages : all);
    const parts = all.map((one) => ({ ...one, x: one.x - whole.x, y: one.y - whole.y }));
    return all.length > 0 ? { whole, parts } : undefined;
  }
  /** The hand has gone so far. */
  private put([across, down]: Point): void {
    const { own, snapping, surface, was } = this;
    if (!own) {
      [this.seen, this.free] = [[], []];
      return;
    }
    const { whole, parts } = own;
    const raw = { ...whole, x: whole.x + across, y: whole.y + down };
    const at = ({ x, y }: Rect): readonly Lying[] =>
      parts.map((one) => ({ ...one, x: x + one.x, y: y + one.y }));
    const names = new Set(was.keys());
    if (parts.some((one) => !one.isWords)) {
      const { rect, isThere } = snapping.put(raw, "moved", names, parts);
      this.free = at(rect);
      this.seen = isThere ? this.free : at(raw);
    } else {
      // Sentences stand in line with nothing, and as near to each other as somebody likes.
      const [first] = parts;
      const [to] = freePlaceFor(at(raw), takenBut(surface, names), surface.view, surface.pane);
      const [x, y] = first && to ? [to.x - first.x, to.y - first.y] : [raw.x, raw.y];
      this.free = at({ ...raw, x: Math.round(x), y: Math.round(y) });
      this.seen = at(raw);
    }
  }
  get isBusy(): boolean {
    return this.snapping.isStale;
  }
  move([x, y]: Point): void {
    const { surface, snapping, from } = this;
    snapping.listen();
    this.put([x - from[0], y - from[1]]);
    this.words = this.seen.flatMap((one): readonly Sentence[] => {
      const words = one.isWords ? surface.sentences.named(idIn(one.name)) : undefined;
      return words ? [{ ...words, rect: { ...words.rect, x: one.x, y: one.y } }] : [];
    });
    for (const { name, x: left, y: top } of this.seen) {
      const sheet = surface.sheetNamed(name);
      if (sheet) {
        sheet.at = [left, top];
      }
    }
  }
  /** One that is gone doesn't come back, or it would be another page that has got its name. */
  follow(to: Follow): void {
    const { surface } = this;
    const still = new Map<string, Point>();
    for (const [was, at] of this.was) {
      const name = isWords(was) ? was : to(was);
      if (isWords(name) ? surface.copy.notes.has(idIn(name)) : surface.has(name)) {
        still.set(name, at);
      } else if (!isWords(name)) {
        this.lost ??= name;
      }
    }
    this.was = still;
  }
  end(): void {
    const { surface, free, was, lost } = this;
    if (lost !== undefined) {
      surface.lose(lost);
    }
    const beside = placed(
      surface.copy.notes,
      free.filter(({ name }) => was.has(name)),
    );
    if (beside) {
      surface.make([], beside);
    }
  }
  get hints(): PageSnapping["hints"] {
    return this.snapping.hints;
  }
  get tells(): Tells {
    const { seen, snapping } = this;
    const [page] = seen.filter((one) => !one.isWords);
    return {
      ...{ does: "carries", ...(page && { box: page.name }), lines: snapping.lines },
      ...(seen.length > 0 && { draft: draftOf(spanOf(seen)) }),
    };
  }
  show(over: Over): void {
    const { free, seen, snapping } = this;
    free.forEach((one, k) => {
      const { x = one.x, y = one.y } = seen[k] ?? {};
      if (!one.isWords) {
        over.box(one, { edge: over.tint.hand, line: 1, round: 8 * over.view.zoom });
      } else if (Math.hypot(one.x - x, one.y - y) > 1) {
        over.box(one, { edge: over.tint.hand, line: 1, out: OUT });
      }
    });
    snapping.show(over);
  }
}
