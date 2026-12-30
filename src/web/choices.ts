// What somebody chooses out of a list. The browser's own element opens that in the way of its device, hears the keys, and shows at once
// what they have taken. From there, it's as with a field: code hears of it, and then one sees what code says. Only the word `choice`
// brings this along.
import { type Hands, type Part, rectOf, type Spot } from "#engine/given";
import { optionsIn } from "#engine/options";
import type { Cell } from "#engine/page";
import type { Shapes } from "#engine/shape";
import { type Color, SIGN } from "#skin/skin";
import { nowIn, wordsIn } from "#twin/choice";
import { hintIn } from "#twin/says";
import type { Pictures } from "#web/pictures";
import type { Twin } from "#web/twin";

/** What stands in a list, the hint first, and the number of the one that one sees. `from` is what code gave for that. */
interface Written {
  readonly words: readonly string[];
  readonly now: number;
  readonly from?: unknown;
}

export class Choices {
  private readonly twin: Twin;
  private readonly known = new WeakMap<HTMLSelectElement, Written>();
  constructor(twin: Twin) {
    this.twin = twin;
  }

  /** The element in which somebody chooses. The sign beside it is only for the eye. */
  elementAt({ part, at }: Spot): HTMLSelectElement {
    return this.twin.elementAt(part, at).firstElementChild as HTMLSelectElement;
  }
  /**
   * Brings it in line with what code gives. Says whether one sees something else now than the last time. A list that somebody has open
   * would close if all of it were written anew. So of what stands in there, only what says something else changes.
   */
  write(spot: Spot): boolean {
    const [{ part, at }, list] = [spot, this.elementAt(spot)];
    const cell = part.list.cells[at] as Cell;
    const { options: from }: { readonly options?: unknown } = part.given[at] ?? {};
    const before = this.known.get(list) ?? writtenIn(list);
    // Most apps give the same list again and again, and a page can have fifty rows with a hundred options in each.
    const isSame = from === before.from && hintIn(part, cell) === before.words[0];
    const words = isSame ? before.words : wordsIn(part, cell);
    if (words !== before.words) {
      for (const [k, says] of words.entries()) {
        const option = list.options[k] ?? list.appendChild(new Option("", `${k}`));
        if (says !== before.words[k]) {
          option.text = says;
        }
      }
      list.length = words.length;
    }
    const now = nowIn(part, cell);
    if (list.selectedIndex !== now) {
      list.selectedIndex = now;
    }
    this.known.set(list, { words, now, from });
    return now !== before.now || words[now] !== before.words[now];
  }
  /**
   * Draws the words of the chosen one, or the hint in a color of its own, in one line that ends before the sign. There's no cursor in it, so
   * the browser never has to show them itself.
   */
  draw(
    [part, cell]: readonly [part: Part, cell: Cell],
    { ink, hint }: Readonly<Record<"ink" | "hint", Color>>,
    pictures: Pictures,
    shapes: Shapes,
  ): void {
    const { options, selectedIndex: now } = this.elementAt({ part, at: cell.at });
    const { look, place } = cell;
    const { padX, tail, words: letters } = look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const top = y + (high - letters.line) / 2;
    const line = { words: options[now]?.text ?? "", letters, ink: now > 0 ? ink : hint };
    pictures.put(line, { x: x + padX, y: top, place, room: wide - padX * 2 - tail }, shapes);
    const middle = x + wide - padX - SIGN.wide / 2;
    const left = middle - pictures.wideOf(SIGN.says, letters) / 2;
    pictures.put({ words: SIGN.says, letters, ink }, { x: left, y: top, place }, shapes);
  }
  /**
   * What a list has to tell code, when somebody has chosen something there. What they have seen in it counts, so this is asked before
   * anything else can change it. And what isn't there any more by the time that code hears of it, nobody has chosen.
   */
  hear(list: EventTarget | null): ((given: Hands) => void) | undefined {
    const spot = list instanceof HTMLSelectElement && this.twin.boxAt(list.parentElement);
    if (!spot) {
      return undefined;
    }
    const chosen = optionsIn(spot.part.given[spot.at])[list.selectedIndex - 1];
    return (given) => {
      if (chosen && optionsIn(given).some(({ id }) => id === chosen.id)) {
        given.onChoose?.(chosen.id as never);
      }
    };
  }
  /** Those in which somebody has chosen something before anybody listened, on a page that a build has written. */
  early(): readonly HTMLSelectElement[] {
    return [...this.twin.root.querySelectorAll("select")].filter(
      ({ options, selectedIndex }) => options[selectedIndex]?.defaultSelected === false,
    );
  }
}
/** What stands in a list to which nobody has written yet. */
const writtenIn = ({ options, selectedIndex }: HTMLSelectElement): Written => ({
  words: [...options].map(({ text }) => text),
  now: selectedIndex,
});
