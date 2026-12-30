// Words of which some stand out, as HTML. The tags always stand in the same order, whichever way somebody wrote them.
import type { Stretch, To } from "#engine/marks";
import { clean, isSafe } from "#twin/html";

/**
 * Whether a link can lead there. Anybody can have written an address, also one such as `javascript:`, and a server can send something that
 * is none at all.
 */
export const leads = (to: unknown): to is To =>
  typeof to === "function" || (typeof to === "string" && to.trim() !== "" && isSafe(to));

const around = (tag: string, is: boolean | undefined, inside: string, more = ""): string =>
  is ? `<${tag}${more}>${inside}</${tag}>` : inside;
/** Somebody may have the page translated. Then a command still has to be one. */
const AS_IT_IS = ' translate="no"';
/** All stretches that stand side by side in one link, or in none. */
function linksIn(stretches: readonly Stretch[]): readonly (readonly [To | undefined, Stretch[]])[] {
  const links: (readonly [To | undefined, Stretch[]])[] = [];
  for (const one of stretches) {
    const last = links.at(-1);
    if (last && last[0] === one.to) {
      last[1].push(one);
    } else {
      links.push([one.to, [one]]);
    }
  }
  return links;
}
/** The functions that the links among them call, each by the number that its element says. */
export const pressesIn = (stretches: readonly Stretch[]): readonly (() => void)[] =>
  linksIn(stretches).flatMap(([to]) => (typeof to === "function" ? [to] : []));
export function htmlOf(stretches: readonly Stretch[]): string {
  let presses = 0;
  return linksIn(stretches)
    .map(([to, all]) => {
      const inside = all.map(({ says, isBold, isCode }) =>
        around("b", isBold, around("code", isCode, clean(says), AS_IT_IS)),
      );
      // What calls a function has no address. So it says that one can press it, and the keys get there.
      const about =
        typeof to === "string"
          ? ` href="${clean(to)}"`
          : to && ` role="button" tabindex="0" data-press="${presses++}"`;
      return around("a", to !== undefined, inside.join(""), about);
    })
    .join("");
}
