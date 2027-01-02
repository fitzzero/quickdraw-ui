// What stands on the page of the lab. Whatever somebody can choose there is a link, so a browser goes back and forward, and can
// open one of them beside this one.
import { fill, type Filled } from "#draw/index";
import { addressOf } from "#lab/address";
import type { Look } from "#lab/looks";
import { Lab } from "#web/lab/drawing";
import { itsPages, listOf } from "#web/lab/list";
import { type Acts, type Now, type Open, saysStates } from "#web/lab/now";
import { waysOf } from "#web/lab/ways";

/** From one look alone back to all of them. With only one, there are no others. */
const wayBack = (looks: readonly Look[]): string =>
  looks.length > 1 ? `All ${saysStates(looks)}` : "Back";
const headOf = ({ asked, piece, look, looksOf }: Now) => ({
  Title: piece?.name ?? "Nothing here is called that",
  "This look": look ? look.says || "as usual" : "",
  All: {
    says: wayBack(piece ? looksOf(piece) : []),
    to: addressOf({ ...asked, look: undefined }),
  },
});
/** On how many pages one sees a part. A page doesn't say that. */
function shownOn({ piece }: Now): string | undefined {
  const { length } = piece?.pages ?? [];
  return length === 0 ? undefined : length === 1 ? "On one page" : `On ${length} pages`;
}
const turner =
  ({ open }: Now, { turn }: Acts) =>
  (to: Open) =>
  (): void =>
    turn(open === to ? undefined : to);

export function onDesk(now: Now, acts: Acts): Filled {
  const { is, ...list } = listOf(now, acts);
  const pages = shownOn(now);
  const turn = turner(now, acts);
  return fill(Lab, "Lab", {
    ...{ ...list, ...headOf(now) },
    Nav: is,
    Main: now.asks === "" ? null : "asks",
    "Asks for": now.asks || undefined,
    Head: [
      ...(now.look ? ["alone" as const] : []),
      ...(pages === undefined ? [] : ["a part" as const]),
    ],
    "Shown on": pages === undefined ? undefined : { says: pages, onPress: turn("pages") },
    Way: waysOf(now),
    "Its pages":
      now.open === "pages" ? { "Its page": itsPages(now), onClose: turn("pages") } : null,
  });
}
export function onPhone(now: Now, acts: Acts): Filled {
  const pages = shownOn(now);
  const turn = turner(now, acts);
  const states = [
    ...(now.look ? ["alone" as const] : []),
    ...(now.asks === "" ? [] : ["asks" as const]),
  ];
  return fill(Lab, "Lab phone", {
    ...headOf(now),
    is: states,
    "Asks for": now.asks || undefined,
    Open: { says: "All parts and pages", onPress: turn("pieces") },
    More: { says: "How one looks at it", onPress: turn("choices") },
    Nav: now.open === "pieces" ? { ...listOf(now, acts), onClose: turn("pieces") } : null,
    Choices:
      now.open === "choices"
        ? {
            ...{ Way: waysOf(now), "Its page": itsPages(now), onClose: turn("choices") },
            ...{ is: pages === undefined ? null : "a part", "Shown on": pages },
          }
        : null,
  });
}
