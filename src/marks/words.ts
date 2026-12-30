// Code gives these where some words of a text stand out: `words("Run ", code("bun dev"), " first. ", bold("Today."))`. All that it
// takes to show them comes along from here.
import { closed, isMarked, type Stretch, type Words } from "#engine/marks";
import { htmlOf } from "#marks/html";
import { KIT } from "#marks-kit";

/** A dev server doesn't ask the compiler. So a number is what one would read. And nothing is no word at all, as is any other object. */
const stretchesOf = (one: string | Words | null | undefined): readonly Stretch[] =>
  isMarked(one) ? one.stretches : typeof one === "object" ? [] : [{ says: `${one ?? ""}` }];
const isAlike = (one: Stretch, other: Stretch): boolean =>
  one.isBold === other.isBold && one.isCode === other.isCode;
/** As a browser reads them: it knows only one end of a line, and no letter with the number 0. */
const plain = (says: string): string => says.replaceAll(/\r\n?/g, "\n").replaceAll("\0", "");
/** Where a line ends in some code, that's no part of it. Or one would see an empty patch there, as wide as the room at its sides. */
const inLines = ({ says, ...how }: Stretch): readonly Stretch[] =>
  how.isCode
    ? plain(says)
        .split(/(\n+)/)
        .map((one, k) => ({ says: one, ...how, isCode: k % 2 === 0 || undefined }))
    : [{ says: plain(says), ...how }];

/** Those that look the same and stand side by side become one. So the same words are always the same, however somebody wrote them. */
function joined(all: readonly Stretch[]): Words {
  const stretches: Stretch[] = [];
  for (const one of all.flatMap(inLines)) {
    const last = stretches.at(-1);
    if (last && isAlike(last, one)) {
      stretches[stretches.length - 1] = { ...last, says: last.says + one.says };
    } else if (one.says !== "") {
      stretches.push(one);
    }
  }
  const says = stretches.map((one) => one.says).join("");
  return closed({ says, stretches, html: htmlOf(stretches), kit: KIT });
}

/** Words for a `text` or a `title` of which some stand out: `words("Run ", code("bun dev"), " first. ", bold("Today."))`. */
export const words = (...all: readonly (string | Words)[]): Words =>
  joined(all.flatMap(stretchesOf));
/** Bold words: `bold("Today.")`. */
export const bold = (says: string | Words): Words =>
  joined(stretchesOf(says).map((one) => ({ ...one, isBold: true })));
/** A bit of code, in letters of the same width: `code("bun dev")`. */
export const code = (says: string): Words =>
  joined(stretchesOf(says).map((one) => ({ ...one, isCode: true })));
