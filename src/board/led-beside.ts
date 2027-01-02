// Several boxes are about to show one part. Whether every press beside them still leads to the same then, and every one that leads from one
// of them to another. Once a page shows the part, it means its own one, and everybody else goes to the first page that shows it.
import type { Pages } from "#board/led-alike";
import { around, entryAt, find, isIn, writtenAt } from "#bones/address";
import { type Lead, leadOn } from "#bones/leads";
import { isPair } from "#bones/names";
import { type Arrow, type Box, isForPages, isPart, type Tree } from "#bones/tree";

/** What a box shows, one through the other. A press on it follows the arrows of all of them. */
export function shownBy(tree: Tree, path: string): readonly string[] {
  const all: string[] = [];
  let { same } = find(tree, path).box;
  while (same !== undefined) {
    const part = find(tree, same);
    all.push(part.path);
    ({ same } = part.box);
  }
  return all;
}

/**
 * Says of a box whether a press there follows no arrows but its own. Else it shows something that has some as well, or a box with arrows
 * shows it. Then all of them count, and in their order.
 */
export function aloneIn(tree: Tree): (path: string) => boolean {
  const starts = new Set(tree.arrows.map(({ from }) => from));
  const lent = new Set([...starts].flatMap((one) => shownBy(tree, one)));
  return (path) => !lent.has(path) && !shownBy(tree, path).some((one) => starts.has(one));
}

/** What is known about the drawing by now. */
interface Known {
  readonly tree: Tree;
  readonly pages: Pages;
  readonly isAlone: (path: string) => boolean;
  /** The pages that show the part once all of them do. */
  readonly then: ReadonlySet<string>;
}
/** Those of these boxes with which a press would lead elsewhere. Without them, that can be true of others. So whoever asks asks again. */
export const lostBeside = (
  known: Known,
  part: string,
  all: readonly { readonly path: string }[],
): ReadonlySet<string> => new Copies(known, part, all).lost;

/** An arrow, and which of them it leads to. */
interface Way {
  readonly arrow: Arrow;
  readonly goal: string;
  /** It begins in there as well. */
  readonly isOwn: boolean;
  /** It leads to something in there, and that has another address once it's in the part. */
  readonly isInside: boolean;
}
/** The part, and all that are to show it. */
class Copies {
  readonly lost = new Set<string>();
  private readonly known: Known;
  private readonly part: string;
  /** On which pages one sees each of them. */
  private readonly on: ReadonlyMap<string, readonly string[]>;
  /** All pages in their order. */
  private readonly places: readonly string[];
  /** The first one that shows the part then. */
  private readonly first: string | undefined;
  /** Whether an arrow leads to something in one of them, or from there to the box itself. */
  private isMeant = false;

  constructor(known: Known, part: string, all: readonly { readonly path: string }[]) {
    const { tree, pages } = known;
    [this.known, this.part] = [known, part];
    this.on = new Map([part, ...all.map(({ path }) => path)].map((one) => [one, pages.with(one)]));
    this.places = tree.boxes.flatMap((one) => (isForPages(one) ? [] : [one.name]));
    this.first = this.places.find((one) => known.then.has(one));
    // An arrow from a whole page is no press.
    for (const arrow of tree.arrows.filter(({ from }) => !this.isScreen(from))) {
      const goal = this.of(arrow.to);
      if (goal === undefined) {
        this.lookLater(arrow);
        this.lookByName(arrow);
      } else {
        this.look(arrow, goal);
      }
    }
    this.tellApart();
  }

  // --- which of them it is

  /** The one that holds this box. */
  private at(path: string): string | undefined {
    let one = path;
    while (one !== "" && !this.on.has(one)) {
      one = around(one);
    }
    return one === "" ? undefined : one;
  }
  /** The one that holds this box, or something that it shows. */
  private of(path: string): string | undefined {
    const all = [path, ...shownBy(this.known.tree, path)];
    return all.map((one) => this.at(one)).find((one) => one !== undefined);
  }
  private isOn(page: string, copy: string | undefined): boolean {
    return copy !== undefined && this.on.get(copy)?.includes(page) === true;
  }
  /** All that one sees on any of these pages, but for the part itself. */
  private among(pages: readonly string[]): readonly string[] {
    const all = [...this.on.keys()].filter((one) => one !== this.part);
    return all.filter((one) => pages.some((page) => this.isOn(page, one)));
  }
  private isScreen(path: string): boolean {
    return entryAt(this.known.tree, path)?.box.kind === "screen";
  }
  private screensWith(path: string): readonly string[] {
    return this.known.pages.with(path).filter((page) => this.isScreen(page));
  }

  // --- what a press does then

  /** An arrow leads to one of them, to something in there, or to a box that shows that. */
  private look(arrow: Arrow, goal: string): void {
    const { from, to } = arrow;
    const isOwn = this.at(from) === goal;
    const isInside = to !== goal && isIn(to, goal);
    this.isMeant ||= isOwn || to !== goal;
    // Another address makes it another arrow, and that one comes after all others that count there.
    if (isOwn ? this.isHeld(goal, true) : isInside && !this.known.isAlone(from)) {
      this.leave([goal]);
    }
    for (const page of this.screensWith(from)) {
      this.press(page, { arrow, goal, isOwn, isInside });
    }
  }
  /** Somebody follows it on this page. */
  private press(page: string, { arrow, goal, isOwn, isInside }: Way): void {
    const { tree, then } = this.known;
    const lead = leadOn(tree, page, arrow);
    const there = this.of(lead.path);
    const isMine = lead.page === page && (isOwn ? there === goal : this.isOn(page, there));
    if (then.has(page) ? !isMine : isInside && lead.page !== this.first) {
      this.leave(this.whose(arrow, goal, page, lead));
    } else if (!isOwn && there !== undefined && lead.path !== there && this.isHeld(there)) {
      this.leave([there]);
    }
  }
  /** One of them has to stay as it is: where the arrow leads, where it begins, where somebody presses, or what would come first then. */
  private whose({ from }: Arrow, goal: string, page: string, lead: Lead): readonly string[] {
    const before = this.places.slice(0, this.places.indexOf(lead.page));
    const all = [[goal], [this.at(from) ?? this.part], this.among([page]), this.among(before)];
    return all.find((some) => some.some((one) => one !== this.part)) ?? [];
  }
  /** The part leads to something else on a page that shows it only then, or beside a phone page that shows it already. */
  private lookLater(arrow: Arrow): void {
    if (this.at(arrow.from) !== this.part) {
      return;
    }
    const { tree, then } = this.known;
    const [goal = ""] = arrow.to.split(".");
    const isGoal =
      arrow.to !== goal &&
      then.has(goal) &&
      this.places.includes(goal) &&
      !this.isOn(goal, this.part);
    for (const page of this.screensWith(this.part)) {
      const was = isIn(arrow.from, page)
        ? ({ name }: Box): boolean => this.isOn(name, this.part)
        : undefined;
      const now = leadOn(tree, page, arrow, was);
      const next = leadOn(tree, page, arrow, ({ name }) => then.has(name));
      if (now.page !== next.page || writtenAt(tree, now.path) !== writtenAt(tree, next.path)) {
        const desks = tree.boxes.flatMap(({ name }) =>
          isPair(name, page) && !this.isOn(name, this.part) ? [name] : [],
        );
        this.leave(this.among(isGoal && next.page === page ? [goal] : desks));
      }
    }
  }
  /** An arrow brought onto a page can land inside one of them by name alone, where the box is held in a top or a part. */
  private lookByName(arrow: Arrow): void {
    if (!arrow.to.includes(".")) {
      return;
    }
    const { tree, then } = this.known;
    const fromPart = this.at(arrow.from) !== undefined;
    const isNext = fromPart ? ({ name }: Box): boolean => then.has(name) : undefined;
    const screens = fromPart
      ? this.places.filter((page) => then.has(page) && this.isScreen(page))
      : this.screensWith(arrow.from).filter((page) => !isIn(arrow.from, page));
    for (const page of screens) {
      const lead = leadOn(tree, page, arrow, isNext);
      const there = this.of(lead.path);
      this.isMeant ||= there !== undefined;
      if (there !== undefined && lead.path !== there) {
        if (then.has(page) && lead.page !== page) {
          this.leave(this.whose(arrow, there, page, lead));
        } else if (this.isHeld(there)) {
          this.leave([there]);
        }
      }
    }
  }
  /**
   * Whether it stands in a part of a back end, or in something that lies on top. What is in there has both around it, and the part stands in
   * neither. For an arrow that stays in there, only a back end counts.
   */
  private isHeld(copy: string, isOwn = false): boolean {
    const { tree, pages } = this.known;
    const out = around(copy);
    const isOne = isPart(entryAt(tree, out)?.box.kind) || (!isOwn && pages.tops.has(out));
    return out !== "" && (isOne || this.isHeld(out, isOwn));
  }
  /** Where a page shows it twice, an address means both. So nobody could tell apart what lies on top in there, or stands at a box. */
  private tellApart(): void {
    const { pages } = this.known;
    const isTold = [...pages.tops].some((top) => {
      const copy = this.of(top);
      return copy !== undefined && (this.isMeant || (top !== copy && isIn(top, copy)));
    });
    if (isTold || pages.hasMenuAt((button) => this.at(button) !== undefined)) {
      for (const page of this.places) {
        this.leave(this.among([page]).slice(this.isOn(page, this.part) ? 0 : 1));
      }
    }
  }
  private leave(all: readonly string[]): void {
    all.forEach((one) => one !== this.part && this.lost.add(one));
  }
}
