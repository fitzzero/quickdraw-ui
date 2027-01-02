// The style sheets of a page. They stand in the same document as the page, or in the same shadow root,
// so there can be one page in each. A build may have put them there already.
import { isSearchChoice } from "#bones/tree";
import type { Filled } from "#draw/fill";
import type { MarksKit } from "#engine/marks";
import { type Cell, isChoice, type Page, prepare } from "#engine/page";
import { inDark, inLight, larger, type Skin, skinWantsOptions } from "#skin/skin";
import { MADE, madeBy } from "#twin/made";
import { nightOf, sheetHtml, sheetsOf } from "#twin/sheets";
import { LetterSize } from "#web/letter-size";

/** The page that is in an element already. Before 0.3, it didn't say who has made it. */
const THERE = `:scope > [${MADE}],:scope > .b0`;

export class Sheets {
  /** Whether it's dark around the page. The sheets hold both sides of a skin, and a browser takes the one or the other. */
  readonly night = matchMedia("(prefers-color-scheme: dark)");
  private readonly root: HTMLElement;
  private readonly home: Document | ShadowRoot;
  readonly letters: LetterSize;
  /** These sheets are for letters so many times as large as usual. Those from a build are always for the usual ones. */
  private by = 1;
  /** Writes more of them for the same page, unless they're there. */
  private add: ((sheets: typeof sheetsOf) => void) | undefined;
  /** What words that stand out bring along. Once a page has had some, all others here get the rules for them as well. */
  private kit: MarksKit | undefined;
  /** `onLetters` comes when somebody may want others. */
  constructor(root: HTMLElement, onLetters: () => void) {
    this.root = root;
    this.home = root.getRootNode() as Document | ShadowRoot;
    this.letters = new LetterSize(root, onLetters);
  }
  /** Whether they're for letters as large as somebody wants them right now. */
  get isInSize(): boolean {
    return this.by === this.letters.by;
  }
  /**
   * Whether this page only needs other colors and sizes for another skin. With letters of another size, others of its boxes
   * scroll, and what is in those stands one step further in. And a build has written it for the usual ones.
   */
  keeps(page: Page, skin: Skin): boolean {
    const { skin: now, cells } = page;
    if (!this.isInSize || (now.larger ?? 1) !== (skin.larger ?? 1) * this.by) {
      return false;
    }
    const next = this.night.matches ? inDark(skin) : inLight(skin);
    return choicesKeep(cells, next);
  }
  /** These are for nobody any more. So the page is written anew with the next state that it shows. */
  drop(): void {
    this.by = 0;
  }
  /**
   * The page in the side of the skin that the browser takes right now, and for the letters of these sheets. `by` is for
   * whoever is about to write others.
   */
  pageIn({ drawing, screen }: Filled, skin: Skin, by = this.by): Page {
    return prepare(drawing, screen, sized(this.night.matches ? inDark(skin) : inLight(skin), by));
  }
  /**
   * Hands on the page that somebody begins to play. One that is in the element already goes with its sheets when another
   * version of this package has made it, or for another drawing. Then all of it is written anew.
   */
  begin(page: Filled): Filled {
    const there = this.root.querySelector(THERE);
    if (there && there.getAttribute(MADE) !== madeBy(page)) {
      there.remove();
      this.close();
    }
    return page;
  }
  /** This page stays there without its code. Whoever plays it once more can go on with it. */
  end(page: Filled): void {
    this.color(true);
    this.root.querySelector(THERE)?.setAttribute(MADE, madeBy(page));
  }
  private find(what: string): NodeListOf<HTMLStyleElement | HTMLLinkElement> {
    return this.home.querySelectorAll<HTMLStyleElement | HTMLLinkElement>(
      `:is(style,link)[${what}]`,
    );
  }
  /** Writes the sheets for a page, unless they're there. They hold both sides of the skin. */
  open({ drawing, screen }: Filled, skin: Skin): void {
    const { home } = this;
    const [there] = this.find("data-qd");
    // Those that a page has left behind say for which letters they are, unless it's for the usual ones.
    const by = there ? Number(there.dataset["qd"]) || 1 : this.letters.by;
    this.by = by;
    this.add = (sheets) => {
      const [before, made] = [[...this.find("data-qd")], document.createElement("template")];
      const isThere = (rules: string): boolean =>
        before.some(({ textContent }) => textContent?.trim() === rules.trim());
      made.innerHTML = sheets(
        prepare(drawing, screen, sized(skin, by)),
        drawing,
        (rules, ...when) => (isThere(rules) ? "" : sheetHtml(rules, ...when)),
      ).join("");
      if (by !== 1) {
        made.content.firstElementChild?.setAttribute("data-qd", `${by}`);
      }
      (home instanceof Document ? home.head : home).append(made.content);
    };
    if (!there) {
      this.add(sheetsOf);
      this.addMarks();
    }
  }
  /** Some words stand out on this page. */
  mark(kit: MarksKit): void {
    if (this.kit !== kit) {
      this.kit = kit;
      this.addMarks();
    }
  }
  private addMarks(): void {
    const { kit } = this;
    if (kit && this.add) {
      const isOff = this.find("data-colors")[0]?.disabled === true;
      this.add((page, drawing, make) => kit.sheets(page, nightOf(page, drawing), make));
      this.turn(!isOff);
    }
  }
  /** The same page puts on another skin. */
  change(page: Filled, skin: Skin, isColored: boolean): void {
    this.close();
    this.open(page, skin);
    this.color(isColored);
  }
  /** While the engine draws, those for color are off. Without `still`, boxes would glide to their colors from nothing. */
  color(isOn: boolean): void {
    const { root } = this;
    root.classList.add("still");
    this.turn(isOn);
    if (isOn) {
      // Now the browser knows how everything looks, and nothing is left to glide.
      root.getBoundingClientRect();
    }
    root.classList.remove("still");
  }
  private turn(isOn: boolean): void {
    for (const sheet of this.find("data-colors")) {
      sheet.disabled = !isOn;
    }
  }
  /**
   * On paper, every box that scrolls opens to its full height, and a browser forgets how far it was. What comes back brings all
   * of them there again.
   */
  keepScrolled(): () => void {
    const views = [...this.root.querySelectorAll<HTMLElement>(".v,.w,textarea")].map(
      (view) => [view, view.scrollLeft, view.scrollTop] as const,
    );
    return () => {
      for (const [view, left, top] of views) {
        [view.scrollLeft, view.scrollTop] = [left, top];
      }
    };
  }
  close(): void {
    for (const sheet of this.find("data-qd")) {
      sheet.remove();
    }
  }
}
const sized = (skin: Skin, by: number): Skin => (by === 1 ? skin : larger(skin, by));
const choicesKeep = (cells: readonly Cell[], next: Skin): boolean =>
  cells.every((cell) => {
    if (cell.rows) {
      return choicesKeep(cell.rows.cells, next);
    }
    return (
      !isChoice(cell) ||
      isSearchChoice(cell.box) ||
      (cell.optionsAt !== undefined || cell.pageOptionsAt !== undefined) ===
        skinWantsOptions(next, cell.addresses ?? [cell.box.name])
    );
  });
