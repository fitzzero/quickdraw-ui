// Words of which some stand out, as HTML. The tags always stand in the same order, whichever way somebody wrote them.
import type { Stretch } from "#engine/marks";
import { clean } from "#twin/html";

const around = (tag: string, is: boolean | undefined, inside: string, more = ""): string =>
  is ? `<${tag}${more}>${inside}</${tag}>` : inside;
/** Somebody may have the page translated. Then a command still has to be one. */
const AS_IT_IS = ' translate="no"';
export const htmlOf = (stretches: readonly Stretch[]): string =>
  stretches
    .map(({ says, isBold, isCode }) =>
      around("b", isBold, around("code", isCode, clean(says), AS_IT_IS)),
    )
    .join("");
