// Code gives these where some words of a text stand out: `words("Run ", code("bun dev"), " first. ", bold("Today."))`. All that it
// takes to show them comes along from here.
import { isLinked, type Linked, type OwnLink } from "#engine/linked";
import { closed, isMarked, type OwnWords, type Stretch, type Words } from "#engine/marks";
import { htmlOf, leads } from "#marks/html";
import { KIT } from "#marks-kit";

/**
 * A dev server doesn't ask the compiler. So a number is what one would read. And nothing is no word at all, as is any other object, or a
 * function.
 */
const stretchesOf = (one: string | Words | Linked | null | undefined): readonly Stretch[] =>
  isMarked(one)
    ? one.stretches
    : isLinked(one)
      ? linkOf(one)
      : typeof one === "object" || typeof one === "function"
        ? []
        : [{ says: `${one ?? ""}` }];
/** All of its words are one link, also those that were another one. Of a link without any words, nobody would see where it is. */
function linkOf({ says, to }: OwnLink): readonly Stretch[] {
  const all = stretchesOf(says);
  const isSeen = all.some((one) => one.says.trim() !== "");
  return isSeen ? all.map((one) => ({ ...one, to: to ?? undefined })) : all;
}
const isAlike = (one: Stretch, other: Stretch): boolean =>
  one.isBold === other.isBold && one.isCode === other.isCode && one.to === other.to;
/** As a browser reads them: it knows only one end of a line, and no letter with the number 0. */
const plain = (says: string): string => says.replaceAll(/\r\n?/g, "\n").replaceAll("\0", "");
/** Where a line ends in some code, that's no part of it. Or one would see an empty patch there, as wide as the room at its sides. */
const inLines = ({ says, ...how }: Stretch): readonly Stretch[] =>
  how.isCode
    ? plain(says)
        .split(/(\n+)/)
        .map((one, k) => ({ says: one, ...how, isCode: k % 2 === 0 || undefined }))
    : [{ says: plain(says), ...how }];

/**
 * Those that look the same and stand side by side become one. So the same words are always the same, however somebody wrote them. And
 * all of them come through here, right before they become HTML. So this is where an address that isn't safe is left out, whoever gives
 * it.
 */
export function joined(all: readonly Stretch[], typed?: string): OwnWords {
  const stretches: Stretch[] = [];
  for (const { to, ...own } of all.flatMap(inLines)) {
    const one: Stretch = leads(to) ? { ...own, to } : own;
    const last = stretches.at(-1);
    if (last && isAlike(last, one)) {
      stretches[stretches.length - 1] = { ...last, says: last.says + one.says };
    } else if (one.says !== "") {
      stretches.push(one);
    }
  }
  const says = stretches.map((one) => one.says).join("");
  const hasLinks = stretches.some(({ to }) => to !== undefined);
  return closed({
    ...{ says, typed, stretches, hasLinks, html: htmlOf(stretches), kit: KIT },
    unlinked: () =>
      joined(
        stretches.map((one) => ({ ...one, to: undefined })),
        typed,
      ),
  });
}

/**
 * Words for a `text` or a `title` of which some stand out: `words("See ", link("the plan", "/plans/7"), ", or run ", code("bun dev"),
 * ". ", bold("Today."))`.
 */
export const words = (...all: readonly (string | Words | Linked)[]): Words =>
  joined(all.flatMap(stretchesOf));
/** Bold words: `bold("Today.")`. */
export const bold = (says: string | Words | Linked): Words =>
  joined(stretchesOf(says).map((one) => ({ ...one, isBold: true })));
/** A bit of code, in letters of the same width: `code("bun dev")`. */
export const code = (says: string): Words =>
  joined(stretchesOf(says).map((one) => ({ ...one, isCode: true })));
