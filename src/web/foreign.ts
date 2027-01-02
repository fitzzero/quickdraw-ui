// Somebody else can write into a page as well: a translator, or something that reads aloud and marks each word. The engine
// draws what code has given, and one would never see any of that. So from then on, the browser draws the page, with
// whatever stands there. Nobody tells a page that it's translated. But all that we write is what the page says anyway, so
// everything else is from somebody else.
import type { Part } from "#engine/given";
import { type Cell, showsWords } from "#engine/page";
import { strange } from "#web/early";
import type { Spot, Twin } from "#web/twin";
import { isMixed, saysOnly, writeWords } from "#web/words";

/** The page that somebody looks at right now. */
interface Shown {
  readonly twin: Twin;
}

export class Foreign {
  /** That has happened. A translator goes on with whatever comes, so it stays like that. */
  isHere = false;
  private readonly shown: Shown;
  private readonly watcher: MutationObserver;
  /** `onCome` hears of it before anybody sees a picture without the new words. */
  constructor(root: HTMLElement, shown: Shown, onCome: () => void) {
    this.shown = shown;
    this.watcher = new MutationObserver((changes) => {
      if (!this.isHere && this.hasOther(changes)) {
        this.come();
        onCome();
      }
      if (this.isHere) {
        // Their words are wider than ours, or not as wide. In a table, all rows go along.
        shown.twin.fields.tables?.renew(changes.map(({ target }) => target));
      }
    });
    if (shown.twin.isTaken) {
      this.stand(shown.twin.part);
      // A build has written the page, and somebody can have translated it before our code has come.
      if (this.isMixed(shown.twin.part)) {
        this.come();
      }
    }
    this.watcher.observe(root, { subtree: true, childList: true, characterData: true });
  }
  /** By what only a browser knows, such as what day it is, other boxes can be there than those that a build has seen. */
  private stand(part: Part): void {
    const { twin } = this.shown;
    for (const cell of part.list.cells) {
      const [cover, isThere] = [twin.coverOf(part, cell), part.isThere[cell.at] === true];
      if (cover instanceof HTMLDialogElement) {
        cover.open = isThere;
      } else {
        cover.toggleAttribute("hidden", !isThere);
      }
      twin.rowsAt(part, cell.at).forEach((row) => this.stand(row));
    }
  }
  private come(): void {
    this.isHere = true;
    this.shown.twin.isForeign = true;
  }
  /**
   * Whether a box says something else than the page. Something in it has changed, or in an element that others have put there. A text can
   * have thousands of pieces, and all of them can be new. So each box is only looked at once.
   */
  private hasOther(changes: readonly MutationRecord[]): boolean {
    const { twin } = this.shown;
    const seen = new Set<Node>();
    return changes.some(({ target }) => {
      for (let node: Node | null = target; node && node !== twin.root; node = node.parentNode) {
        if (seen.has(node)) {
          return false;
        }
        seen.add(node);
        const spot = node instanceof Element ? twin.boxAt(node) : undefined;
        if (spot) {
          return !this.isOurs(spot);
        }
      }
      return false;
    });
  }
  private isOurs({ part, at }: Spot): boolean {
    const isSaid = showsWords(part.list.cells[at] as Cell);
    const element = this.shown.twin.elementAt(part, at);
    return !isSaid || saysOnly(element, part.words[at], part.marks[at]);
  }
  /**
   * Whether others have put elements into the words of a page. Other words or other marks alone can also be those of an older build, and
   * then ours are right. A translator that writes into ours does it again when they change.
   */
  private isMixed(part: Part): boolean {
    const { twin } = this.shown;
    return part.list.cells.some((cell) => {
      const { at, rows } = cell;
      if (rows) {
        return twin.rowsAt(part, at).some((row) => this.isMixed(row));
      }
      const [element, words, marks] = [twin.elementAt(part, at), part.words[at], part.marks[at]];
      const isOurs = this.isOurs({ part, at });
      if (!isOurs && isMixed(element, words)) {
        return true;
      }
      if (!isOurs) {
        strange.set(element, element.textContent);
      }
      if (!isOurs || (marks?.hasLinks && showsWords(cell))) {
        // By now, a link with the same words can lead elsewhere.
        writeWords(element, words, marks);
      }
      return false;
    });
  }
  close(): void {
    this.watcher.disconnect();
  }
}
