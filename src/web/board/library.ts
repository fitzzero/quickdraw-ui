// All looks of each part, beside it on the board. One works in the large one, and these are pictures of it: nobody draws them,
// and each window works them out for itself. A board loads this right after it has opened. Whoever shows the board in another
// way finds all of it here: `all` is what one sees, `rectToSee` is where the view goes for a part, and `mark` writes the
// words and draws the ring.
import { looksOn, statesFor } from "#board/library";
import { holds, type Point, type Rect, spanOf } from "#board/rect";
import { shelvesFor } from "#board/shelf";
import { lookAt, type Pane, rectOnPane } from "#board/view";
import { isForPages } from "#bones/tree";
import { canBring } from "#web/board/bring";
import { lyingOn, rectOn } from "#web/board/lying";
import { markLibrary } from "#web/board/mark-library";
import { Picture } from "#web/board/picture";
import type { Surface } from "#web/board/surface";

type Sheet = Picture["of"];

/** A part with its looks. With only one, there is nothing to see that the part doesn't show itself. */
interface Shelf {
  readonly sheet: Sheet;
  readonly all: readonly Picture[];
  /** What all of that takes, counted from the upper left corner of the part. */
  span: Rect;
}
/** For so many milliseconds in each picture of the board they may be laid out. The hand comes first. */
const BUDGET = 2;
/** The line above a page has its name. */
const NAME = 30;
/** One that is smaller than this in the window shows nothing any more. */
const TINY = 24;
/** From further away than this, nobody draws in a part. */
const NEAR = 0.6;

export class Library {
  /** Those that one can see. */
  all: readonly Picture[] = [];
  /** The one below the mouse. */
  hovered: Picture | undefined;
  private readonly surface: Surface;
  /** By the names of the parts. */
  private shelves: ReadonlyMap<string, Shelf> = new Map();
  /** What they follow from. */
  private was: readonly unknown[] = [];
  /** So many were laid out so far. */
  private count = 0;
  /** What `at()` just found and where in the window that was, until `hover()` sees it. */
  private from: { readonly picture: Picture; readonly at: Point } | undefined;
  /** Where in the window the resting mouse was when `hovered` came from a look beside its part. */
  private mouse: Point | undefined;
  /** Whether `hovered` came from the words beside a crowded part's name. */
  private wasWords = false;
  /** Whether `hovered` could be pulled into a page the last time hints refreshed. */
  private couldBring = false;

  constructor(surface: Surface) {
    this.surface = surface;
    surface.ears.refresh();
    surface.ears.wake();
  }

  // --- in line with the drawing

  /** Once for each picture of the board, `passed` milliseconds after the last one. Says whether there is more to come. */
  step(passed: number): boolean {
    const isNew = this.find();
    const near = [...this.shelves.values()].filter((shelf) => this.isNear(shelf));
    const isLeft = this.lay(near, isNew, performance.now() + BUDGET);
    const isComing = this.bring(near, passed);
    this.rehover(isLeft);
    return isComing || isLeft;
  }
  /** The same for a board on paper: all of them are there at once. */
  goTo(paper: Surface): void {
    const own = new Library(paper);
    [paper.showsLooks, paper.library] = [this.surface.showsLooks, own];
    const [isNew, all] = [own.find(), [...own.shelves.values()]];
    own.lay(all, isNew, Number.POSITIVE_INFINITY);
    own.bring(all, Number.POSITIVE_INFINITY);
  }
  /** All looks of a part come into sight together. Those that aren't laid out yet could still move the others. */
  private bring(shelves: readonly Shelf[], passed: number): boolean {
    this.all = shelves.flatMap(({ all }) =>
      all.every(({ isLaid }) => isLaid) ? all.filter((one) => this.isSeen(one)) : [],
    );
    return this.all.map((one) => one.come(passed)).includes(true);
  }
  /** Lays out as many as there is time for. Says whether some of them have to wait. */
  private lay(shelves: readonly Shelf[], isNew: boolean, until: number): boolean {
    // Whichever has waited longest comes first. So all of them follow a hand that doesn't stop.
    const old = shelves
      .flatMap(({ all }) => all.filter(({ isOld }) => isOld))
      .sort((one, two) => one.turn - two.turn);
    let isOther = isNew;
    for (const picture of old) {
      if (performance.now() > until) {
        break;
      }
      isOther = picture.lay(++this.count) || isOther;
    }
    if (isOther) {
      this.put();
    }
    return old.some(({ isOld }) => isOld);
  }
  /** Whether one sees any of it, or could right after the next move. From the side, one sees far over the board. */
  private isNear({ sheet, span }: Shelf): boolean {
    const { view, pane, camera } = this.surface;
    const { x, y, wide, high } = rectOnPane(view, pane, span, sheet.at);
    const isBeside = x > pane.wide * 1.5 || x + wide < pane.wide * -0.5;
    return (
      camera !== undefined || !(isBeside || y > pane.high * 1.5 || y + high < pane.high * -0.5)
    );
  }
  private isSeen({ rect, picture }: Picture): boolean {
    const isTiny = rect && Math.max(rect.wide, rect.high) * this.surface.view.zoom < TINY;
    if (isTiny) {
      picture.much = 0;
    }
    return rect !== undefined && !isTiny;
  }
  /** Which there are. Says whether something on the board has changed that has to do with that, or with their places. */
  private find(): boolean {
    const { sheets, sentences, hasLooks } = this.surface;
    const now: unknown[] = [hasLooks, sentences.all];
    for (const { laid, place, glide } of sheets.all) {
      const { w, h } = glide.goal.part;
      now.push(laid.part, place[0], place[1], w[0], h[0]);
    }
    if (now.length === this.was.length && now.every((one, k) => one === this.was[k])) {
      return false;
    }
    this.was = now;
    const parts = hasLooks ? sheets.all.filter(({ box }) => isForPages(box)) : [];
    // A part that gets another name is still on its way from where it was.
    const before = new Map([...this.shelves.values()].map((one) => [one.sheet.glide, one]));
    this.shelves = new Map(
      parts.map((sheet) => [sheet.name, shelfOf(sheet, before.get(sheet.glide))]),
    );
    return true;
  }
  /** Each of them can be as high as what it says. So once they are laid out, they can get another place. */
  private put(): void {
    const all = [...this.shelves.values()].map((shelf) => {
      const looks = shelf.all.map(({ size }) => size);
      return { shelf, name: shelf.sheet.name, ...ownOf(shelf.sheet), looks };
    });
    const lying = lyingOn(this.surface).map((one) =>
      one.isWords ? one : { ...one, y: one.y - NAME, high: one.high + NAME },
    );
    const shelves = shelvesFor(all, lying);
    for (const { shelf, name, x, y, wide, high } of all) {
      const { rects = [], scale = 1 } = shelves.get(name) ?? {};
      const away = rects.map((rect) => ({ ...rect, x: rect.x - x, y: rect.y - y }));
      shelf.span = spanOf([{ x: 0, y: 0, wide, high }, ...away]);
      for (const [k, picture] of shelf.all.entries()) {
        picture.put(away[k], scale);
      }
    }
  }

  // --- what one sees, and what a press does

  readonly mark = markLibrary;
  /** What stands beside the name of a part that has no room for its looks. The first one that fits is taken. */
  wordsFor({ name }: Pick<Sheet, "name">): readonly string[] {
    const all = this.crowded(name);
    const at = all.findIndex(({ isShown }) => isShown);
    const count = `${at + 1} of ${all.length}`;
    return all.length === 0
      ? []
      : at > 0
        ? [`${all[at]?.look.says}, ${count}`, count]
        : [`${all.length} states`];
  }
  /** The one after that. A press on those words shows it. */
  next({ name }: Pick<Sheet, "name">): Picture | undefined {
    const all = this.crowded(name);
    return all[(all.findIndex(({ isShown }) => isShown) + 1) % all.length];
  }
  private crowded(name: string): readonly Picture[] {
    const { all = [] } = this.shelves.get(name) ?? {};
    // The states of the part itself stand there already.
    const isMore = all.some(({ look: { states, open } }) =>
      [...states.keys(), ...open].some((path) => path !== name),
    );
    return isMore && all.every(({ isLaid, rect }) => isLaid && !rect) ? all : [];
  }
  /** A part with all of its looks, once they are there. */
  rectWith({ name, place: [x, y] }: Sheet): Rect | undefined {
    const { span, all } = this.shelves.get(name) ?? {};
    const isThere = all?.every(({ isLaid }) => isLaid);
    return span && isThere ? { ...span, x: span.x + x, y: span.y + y } : undefined;
  }
  /** What of that one sees who goes there: all of it, unless the part got too small for that to draw in it. */
  rectToSee(sheet: Sheet, pane: Pane): Rect {
    const shelf = this.shelves.get(sheet.name);
    if (shelf) {
      this.lay([shelf], false, Number.POSITIVE_INFINITY);
    }
    const own = ownOf(sheet);
    const all = this.rectWith(sheet) ?? own;
    const [alone, together] = [lookAt(pane, own).zoom, lookAt(pane, all).zoom];
    return together < Math.min(alone, NEAR) ? own : all;
  }
  private findAt(point: Point): Picture | undefined {
    return this.all.find(({ rect }) => rect && holds(rect, point));
  }
  /** The one at this point of the board. */
  at(point: Point): Picture | undefined {
    const found = this.findAt(point);
    this.from = found && { picture: found, at: this.surface.seen(point) };
    return found;
  }
  hover(picture: Picture | undefined): void {
    this.mouse = picture && this.from?.picture === picture ? this.from.at : undefined;
    this.from = undefined;
    this.wasWords = picture !== undefined && picture.rect === undefined;
    this.setHovered(picture);
  }
  private setHovered(picture: Picture | undefined): void {
    const { hovered, surface, couldBring } = this;
    const canPull = canBring(surface, picture);
    if (picture !== hovered) {
      this.hovered = picture;
      surface.ears.wake();
    }
    if (!picture !== !hovered || canPull !== couldBring) {
      this.couldBring = canPull;
      // The line below the tools says what one can do with it.
      surface.ears.refresh();
    }
  }
  /** Re-checks what lies under a resting mouse after a drawing or view change. */
  private rehover(isLeft: boolean): void {
    const { hovered, surface } = this;
    if (!hovered) {
      return;
    }
    if (isLeft && this.shelves.get(hovered.name)?.all.some(({ isLaid }) => !isLaid)) {
      return;
    }
    const isSelecting = !surface.act && !surface.isAdding && surface.tools.now.does === "select";
    const next = isSelecting
      ? this.wasWords
        ? this.next(hovered)
        : this.mouse && !surface.camera
          ? this.findAt(surface.pointAt(this.mouse))
          : this.all.find((one) => one === hovered)
      : undefined;
    if (!next) {
      [this.mouse, this.wasWords] = [undefined, false];
    }
    this.setHovered(next);
  }
  /**
   * Shows this one in the large one, where one can draw in it. That's one's own view, so nobody else sees it. What lies on
   * top there is only open while it's selected.
   */
  show({ name, look }: Picture): void {
    const { surface } = this;
    surface.looks = { ...surface.looks, states: statesFor(surface.states, name, look) };
    surface.pick(look.open.at(-1) ?? name);
  }
}
/** Where the part itself belongs, as large as it's going to be. */
const ownOf = ({ glide, place }: Sheet): Rect => rectOn({ laid: glide.goal, place });

function shelfOf(sheet: Sheet, before: Shelf | undefined): Shelf {
  const { name, box, parts, laid } = sheet;
  const isStill =
    before?.sheet.box === box && before.sheet.parts.every((one, k) => one === parts[k]);
  const looks = isStill ? before.all.map(({ look }) => look) : looksOn(laid.tree, name);
  const all = (looks.length > 1 ? looks : []).map((look) => {
    const was = before?.all.find((one) => one.look.says === look.says);
    // Until there is time for the new one, one sees the last one.
    return was ? Object.assign(was, { of: sheet, look }) : new Picture(sheet, look);
  });
  return { sheet, all, span: before?.span ?? { ...ownOf(sheet), x: 0, y: 0 } };
}
