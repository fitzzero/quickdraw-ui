// One watches an agent draw: its new boxes open one after another, and its star goes along. The drawing itself is
// right from the first moment. So nobody has to wait for that, and any press ends it.
import { type Cue, type Filmed, filmOf, marksOf, newOn, type Stop } from "#board/film";
import { end, type Point } from "#board/rect";
import { onPane } from "#board/view";
import type { Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import type { Part } from "#engine/given";
import { nearer } from "#web/board/other";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** All in milliseconds. So long it waits at most until the view has come. */
const LATEST = 1200;
/** So long the star stays at the last box. */
const STAYS = 350;
/** Once the agent has drawn something else, the rest comes within this time. */
const HURRY = 300;
/** From further away nobody can read a page. Then it comes as a whole. */
const FAR = 0.3;
/** In pixels of the window. The star has as good as arrived. */
const NEAR = 40;

/** What one sees of one agent. */
interface Film {
  readonly by: Who;
  /** What it has drawn and nobody has seen yet, until when that waits for the view, and where it begins. */
  waiting: readonly Change[];
  until: number;
  first: Stop | undefined;
  /** What is still to come, and when it all began. */
  cues: readonly Cue[];
  stops: readonly Stop[];
  began: number;
  /** Its pages as they are going to be. Once one of them is another one, all of it is there already. */
  goals: ReadonlyMap<string, Part>;
  /** Where the star is going, where it is, and until when it stays. */
  stop: Stop | undefined;
  star: Point | undefined;
  over: number;
}
const newFilm = (by: Who): Film => ({
  ...{ by, waiting: [], until: 0, first: undefined, cues: [], stops: [], began: 0 },
  ...{ goals: new Map(), stop: undefined, star: undefined, over: 0 },
});
export interface Around {
  /** Shows the star of an agent there, by the name of its page. Without a point, it goes. */
  readonly draw: (page: string, at: Point | undefined) => void;
  /** Whether the view is about to go where they have just drawn, or is on its way there. */
  readonly isComing: (who: Who) => boolean;
}
export class Films {
  private readonly surface: Surface;
  private readonly around: Around;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");
  /** By the names of the agents' pages. */
  private readonly all = new Map<string, Film>();

  constructor(surface: Surface, around: Around) {
    [this.surface, this.around] = [surface, around];
  }
  /** Somebody else has drawn, and nobody has seen it yet. */
  drew(stroke: Stroke): void {
    const { by, page } = stroke;
    if (!by.isAgent || this.still.matches || document.hidden) {
      return;
    }
    const [now, isComing] = [performance.now(), this.around.isComing(by)];
    const film = this.all.get(page) ?? newFilm(by);
    const waiting = [...film.waiting, ...stroke.changes];
    const first = this.hide(stroke.changes, waiting, isComing);
    if (!first) {
      return;
    }
    if (film.waiting.length === 0) {
      [film.until, film.first] = [now + (isComing ? LATEST : 0), first];
    }
    film.waiting = waiting;
    film.star ??= this.pointAt(first);
    hurry(film, now);
    this.all.set(page, film);
    this.surface.ears.wake();
  }
  /** What is new waits, as far as one is going to see it. Says where the star has to go first. */
  private hide(
    changes: readonly Change[],
    waiting: readonly Change[],
    isComing: boolean,
  ): Stop | undefined {
    const [own, all] = [marksOf(changes), marksOf(waiting)];
    const pages: Filmed[] = [];
    for (const sheet of this.surface.sheets.all) {
      const { name, laid, glide } = sheet;
      if ((isComing || this.isInSight(sheet)) && newOn(laid, own).length > 0) {
        // What came right before on the same page hasn't opened yet either.
        const boxes = newOn(laid, all).filter((at) => glide.isFresh(at));
        glide.hide(boxes);
        pages.push({ name, laid, boxes });
      }
    }
    return filmOf(pages).stops[0];
  }

  /** One moment later. Says whether anybody has to watch any longer. */
  step(share: number): boolean {
    const { all, around } = this;
    if (all.size === 0) {
      return false;
    }
    const now = performance.now();
    for (const [page, film] of all) {
      this.check(film, now);
      if (film.cues.length === 0 && film.waiting.length > 0) {
        // The star is there first, and one sees where it's going to be.
        film.stop = film.first;
        if (now >= film.until || !around.isComing(film.by)) {
          this.begin(film, now);
        }
      }
      this.play(film, now, share);
      const isOver = film.cues.length + film.waiting.length === 0 && now > film.over;
      if (isOver) {
        all.delete(page);
      }
      around.draw(page, isOver ? undefined : film.star);
    }
    if (all.size === 0) {
      // Whatever has happened meanwhile, nothing stays away for good.
      this.show(new Set());
    }
    return all.size > 0;
  }
  /** Nobody wants to wait for the rest. All of it is there at once. */
  finish(): void {
    const { surface, around, all } = this;
    if (all.size === 0) {
      return;
    }
    this.show(new Set([...all.values()].flatMap(({ goals }) => [...goals.keys()])));
    for (const page of all.keys()) {
      around.draw(page, undefined);
    }
    all.clear();
    surface.ears.wake();
  }
  /** These pages are there as a whole, and so is every other one that waits for something. */
  private show(names: ReadonlySet<string>): void {
    for (const { name, glide } of this.surface.sheets.all) {
      if (names.has(name) || glide.isWaiting) {
        glide.finish();
      }
    }
  }

  /** Once somebody has changed a page, all of it is there. And nobody sees one that isn't in the window. */
  private check(film: Film, now: number): void {
    const { surface } = this;
    const goals = new Map(
      [...film.goals].filter(([name, goal]) => {
        const sheet = surface.sheetNamed(name);
        if (sheet?.glide.goal.part !== goal) {
          return false;
        }
        const isSeen = this.isInSight(sheet);
        if (!isSeen) {
          sheet.glide.finish();
        }
        return isSeen;
      }),
    );
    if (goals.size < film.goals.size) {
      const isLeft = ({ page }: { readonly page: string }): boolean => goals.has(page);
      [film.goals, film.cues] = [goals, film.cues.filter(isLeft)];
      film.stops = film.stops.filter(isLeft);
      // The next page doesn't wait for one that is there already.
      film.began = Math.min(film.began, now - (film.stops[0]?.time ?? 0));
    }
  }
  private begin(film: Film, now: number): void {
    const { surface } = this;
    const { view, ahead = view } = surface;
    const isFar = ahead.zoom < FAR;
    const marks = marksOf(film.waiting);
    const goals = new Map<string, Part>();
    const pages: Filmed[] = [];
    for (const sheet of surface.sheets.all) {
      const { name, laid, glide } = sheet;
      const boxes = newOn(laid, marks).filter((at) => glide.isAwaited(at));
      if (boxes.length > 0 && this.isInSight(sheet)) {
        goals.set(name, glide.goal.part);
        pages.push({ name, laid, boxes, isFar });
      } else if (boxes.length > 0) {
        // Nobody sees this one, so it's simply there.
        glide.finish();
      }
    }
    const { cues, stops } = filmOf(pages);
    [film.goals, film.cues, film.stops, film.waiting] = [goals, cues, stops, []];
    // From another page, the star has to get there first.
    const [first] = stops;
    const [x, y] = (first && this.pointAt(first)) ?? [0, 0];
    const [left, top] = film.star ?? [x, y];
    const isNear = Math.hypot(x - left, y - top) * view.zoom < NEAR;
    film.began = now - (isNear ? 0 : (first?.time ?? 0));
  }
  /** Opens whatever has its turn by now. */
  private play(film: Film, now: number, share: number): void {
    const { surface } = this;
    const time = now - film.began;
    const isDue = (one: { readonly time: number }): boolean => one.time <= time;
    for (const { page, at } of film.cues.filter(isDue)) {
      surface.sheetNamed(page)?.glide.open(at);
      film.over = now + STAYS;
    }
    film.stop = film.stops.filter(isDue).at(-1) ?? film.stop;
    film.cues = film.cues.filter((one) => !isDue(one));
    film.stops = film.stops.filter((one) => !isDue(one));
    const goal = film.stop && this.pointAt(film.stop);
    film.star = goal && nearer(film.star, goal, share, surface.view.zoom);
  }
  /** Where that is on the board. */
  private pointAt({ page, point: [x, y] }: Stop): Point | undefined {
    const [left, top] = this.surface.sheetNamed(page)?.at ?? [];
    return left === undefined || top === undefined ? undefined : [left + x, top + y];
  }
  /** Whether anything of a page is in the window, or will be once the view is there. */
  private isInSight(sheet: Sheet): boolean {
    const { view, ahead = view, pane } = this.surface;
    const rect = rectOn(sheet);
    const [left, top] = onPane(ahead, pane, [rect.x, rect.y]);
    const [right, bottom] = onPane(ahead, pane, [end(rect, 0), end(rect, 1)]);
    return left < pane.wide && top < pane.high && right > 0 && bottom > 0;
  }
}
function hurry(film: Film, now: number): void {
  const time = now - film.began;
  const left = (film.cues.at(-1)?.time ?? time) - time;
  if (left > HURRY) {
    const sooner = <T extends { readonly time: number }>(one: T): T => ({
      ...one,
      time: time + ((one.time - time) * HURRY) / left,
    });
    [film.cues, film.stops] = [film.cues.map(sooner), film.stops.map(sooner)];
  }
}
