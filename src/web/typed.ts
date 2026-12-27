// Where the lines end in a field for many lines, for whoever draws it while nobody types there. A browser breaks them by
// itself, but one can't ask it for a letter in a field. So the same words stand in an element beside it for a moment, and
// that one can be asked.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Full } from "#skin/skin";
import { type Lines, readLines } from "#web/ruler";
import type { Twin } from "#web/twin";

/** Some lines of a field, from this one on. All that one sees are among them. */
export interface Typed extends Lines {
  readonly first: number;
  /** So far a browser moves the words in, on both sides. No style sheet can say anything about that. */
  readonly inset: number;
}
/** What was read, and for what. */
interface Known {
  readonly typed: Typed;
  readonly words: string;
  readonly wide: number;
  /** The line behind the last one, or behind the last that there is. */
  readonly last: number;
}

/** Reads a field as its browser shows it. It reads each one once, until it says something else or somebody scrolls far. */
export function newReader(twin: Twin, bar: () => number): (part: Part, cell: Cell) => Typed {
  const all = new WeakMap<Element, Known>();
  let inset: number | undefined;
  return (part, cell) => {
    const { padX, padY, words: letters } = cell.look;
    const field = twin.fields.elementAt(part, cell.at);
    const isHint = field.value === "";
    const words = isHint ? field.placeholder : field.value;
    const by = isHint ? 0 : (inset ??= insetOf(twin.root));
    // Only while there's more than fits, there is a bar, and then it takes room from every line.
    const beside = field.offsetWidth > field.clientWidth ? bar() : 0;
    const wide = (part.w[cell.at] ?? 0) - (padX + by) * 2 - beside;
    const lineAt = (top: number): number => Math.floor((top - padY) / letters.line);
    const [from, to] = [
      Math.max(0, lineAt(field.scrollTop)),
      lineAt(field.scrollTop + (part.h[cell.at] ?? 0)) + 1,
    ];
    const known = all.get(field);
    if (known?.words === words && known.wide === wide) {
      const { typed, last } = known;
      if (typed.first <= from && (to <= last || last === Number.POSITIVE_INFINITY)) {
        return typed;
      }
    }
    // As much again above and below. So whoever scrolls a bit has it already.
    const [first, last] = [Math.max(0, from * 2 - to), to * 2 - from];
    const lines = read(twin, words, wide, cell.look, [first, last]);
    const typed = { ...lines, first, inset: by };
    const isAll = lines.lines.length < last - first;
    all.set(field, { typed, words, wide, last: isAll ? Number.POSITIVE_INFINITY : last });
    return typed;
  };
}
function read(
  { root, zoom }: Twin,
  words: string,
  wide: number,
  { words: letters, middle }: Full,
  some: readonly [from: number, to: number],
): Lines {
  const { font, size, weight, line, track = 0, caps = false } = letters;
  const probe = document.createElement("div");
  // A field takes none of these from the page around it.
  probe.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${wide}px;font:${weight} ${size}px/${line}px ${font};letter-spacing:${track}px;word-spacing:0;text-indent:0;text-transform:${caps ? "uppercase" : "none"};text-align:${middle ? "center" : "start"};white-space:pre-wrap;overflow-wrap:anywhere`;
  probe.textContent = words;
  root.append(probe);
  const lines = readLines(probe, zoom, some);
  probe.remove();
  return lines;
}
/** An iPhone moves the words of such a field in by three pixels. So we look at which width two of them go into one line. */
function insetOf(root: HTMLElement): number {
  const [field, words] = [document.createElement("textarea"), document.createElement("span")];
  const letters = "font:16px/20px sans-serif;letter-spacing:0;word-spacing:0";
  words.style.cssText = `position:absolute;visibility:hidden;white-space:pre;${letters}`;
  field.style.cssText = `position:absolute;visibility:hidden;height:20px;${letters}`;
  [words.textContent, field.value] = ["m m", "m m"];
  root.append(words, field);
  const { offsetWidth } = words;
  let more = 0;
  do {
    more += 1;
    field.style.width = `${offsetWidth + more}px`;
  } while (more < 20 && field.scrollHeight > 30);
  words.remove();
  field.remove();
  return more >> 1;
}
