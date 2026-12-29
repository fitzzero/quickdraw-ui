// The ids of strokes. Everybody at a board hears them, so one only counts together with the page that its stroke is from.
import type { Start, Stroke } from "#board/wire";

type Named = Pick<Stroke, "id" | "page">;
/** A stroke that a board remembers. One that an older version has stored doesn't say its page. */
export interface Done extends Pick<Stroke, "n" | "id"> {
  readonly page: string | undefined;
}

/** From a `Copy`, an id is `page:run:count`. Any other says nothing about its page. */
const pageIn = (id: string): string => id.split(":").slice(0, -2).join(":");

/** No other stroke has the same. An id is one line, so it can't look like this. */
export const keyOf = ({ id, page }: Named): string => `${page}\n${id}`;

/** What the last strokes were, as a board says it to whoever comes, and the other way round. */
export const doneSaid = (all: readonly Done[]): Pick<Start, "done" | "from"> => ({
  done: all.map(({ id }) => id),
  from: Object.fromEntries(
    all.flatMap(({ n, id, page = pageIn(id) }) => (page === pageIn(id) ? [] : [[n, page]])),
  ),
});
export function doneIn({ n, done = [], from }: Start): readonly Done[] {
  const first = n - done.length + 1;
  return done.map((id, k) => ({
    ...{ n: first + k, id },
    page: from && (from[first + k] ?? pageIn(id)),
  }));
}

/** How a page knows a stroke: by its id, unless somebody else's looks like one of its own. */
export const idFor = (own: string, stroke: Named): string =>
  stroke.page !== own && stroke.id.startsWith(`${own}:`) ? keyOf(stroke) : stroke.id;
/** The same for all that a board remembers. */
export const startFor = (own: string, start: Start): Start => ({
  ...start,
  ...(start.done && {
    done: doneIn(start).map(({ id, page = own }) => idFor(own, { id, page })),
  }),
});
