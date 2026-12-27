// A hand pulls a frame around several at once. On the board, that takes every page and every sentence that it touches. In a
// page, it takes every box that lies wholly in it.
import { pathOf } from "#board/lay";
import { between, end, isDeepIn, type Point, type Rect, start } from "#board/rect";
import { joined, together, wordsCalled } from "#board/several";
import { entryAt } from "#bones/address";
import type { Act, Follow, Over } from "#web/board/act";
import { faded } from "#web/board/ink";
import { ringEach } from "#web/board/mark-several";
import { rectOn, seenOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

interface How {
  /** The page in which it takes boxes. Without one, it's a frame on the board. */
  readonly page?: string | undefined;
  /** What it takes comes to all that is selected already. */
  readonly isMore: boolean;
  /** Called once it's done and has taken nothing. */
  readonly onNothing?: () => void;
}
const BOTH = [0, 1] as const;
const isTouched = (frame: Rect, one: Rect): boolean =>
  BOTH.every((way) => end(one, way) >= start(frame, way) && start(one, way) <= end(frame, way));
/** No hand gets an edge right to the pixel. */
const NEARLY: Point = [-1, -1];

export class Frame implements Act {
  readonly cursor = "default";
  readonly ghosts = [];
  private readonly surface: Surface;
  private readonly from: Point;
  private to: Point;
  private readonly how: How;
  private page: string | undefined;
  /** What was selected before, as far as it stays that. */
  private before: readonly string[];

  constructor(surface: Surface, from: Point, how: How) {
    [this.surface, this.from, this.to, this.how] = [surface, from, from, how];
    [this.page, this.before] = [how.page, how.isMore ? surface.names : []];
  }
  move(to: Point): void {
    this.to = to;
  }
  follow(to: Follow): void {
    this.page = this.page && to(this.page);
    // What is selected follows by itself.
    this.before = this.how.isMore ? this.surface.names : [];
  }
  /** What it takes right now. Somebody else can draw meanwhile, so that's found anew each time. */
  private get found(): readonly string[] {
    const { surface, page } = this;
    const frame = between(this.from, this.to);
    if (page !== undefined) {
      const sheet = surface.sheetNamed(page);
      return sheet ? together(boxesIn(surface, sheet, frame)) : [];
    }
    const { sheets, sentences, view } = surface;
    const pages = sheets.all.filter(({ at: [x, y], ...sheet }) => {
      return isTouched(frame, { ...rectOn(sheet), x, y });
    });
    const words = sentences
      .from(view.zoom)
      .filter(({ rect, by }) => by > 0 && isTouched(frame, rect));
    return [...pages.map(({ name }) => name), ...words.map(({ id }) => wordsCalled(id))];
  }
  end(): void {
    const { surface, found, before, how } = this;
    surface.take(joined(before, found));
    if (found.length === 0) {
      how.onNothing?.();
    }
  }
  show(over: Over): void {
    const { surface, page, before, found } = this;
    ringEach(over, surface, joined(before, found));
    const { hand } = over.tint;
    const frame = between(this.from, this.to);
    const sheet = surface.sheetNamed(page);
    // In a page, it's only about what is in there.
    const rect = sheet
      ? within(frame, { ...rectOn(sheet), x: sheet.at[0], y: sheet.at[1] })
      : frame;
    over.box(rect, { edge: hand, fill: faded(hand, 0.08), line: 1, round: 0 });
  }
}
/** As much of it as lies in the other one. */
function within(one: Rect, other: Rect): Rect {
  const from = (way: 0 | 1): number => Math.max(start(one, way), start(other, way));
  const to = (way: 0 | 1): number => Math.min(end(one, way), end(other, way));
  return between([from(0), from(1)], [to(0), to(1)]);
}
/** Whatever a page only shows of another one isn't in this drawing, and one can't take that here. */
function boxesIn({ copy }: Surface, sheet: Sheet, frame: Rect): readonly string[] {
  const { page } = sheet.glide.goal;
  return seenOn(sheet)
    .filter(({ cell, rect }) => cell.up >= 0 && isDeepIn(rect, frame, NEARLY))
    .map(({ cell }) => pathOf(page, cell.at))
    .filter((path) => entryAt(copy.shown, path) !== undefined);
}
