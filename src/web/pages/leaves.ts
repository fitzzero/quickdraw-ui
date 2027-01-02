// Somebody can be on their way to another page already, while this one still loads something. Firefox stops that at once, and says of each file
// that it isn't there. Whoever loads this page again for that keeps them from going. So nobody does it before this has had its time.

/** So long another page can take, in milliseconds. After that, they have thought better of it, or it was a file that they have saved. */
const LONG = 30_000;
let since = Number.NEGATIVE_INFINITY;
/** A browser says so right before it asks for the other page: `beforeunload`. */
export const leaves = (): void => {
  since = Date.now();
};
/** They have said to their browser that they stay. */
export const stays = (): void => {
  since = Number.NEGATIVE_INFINITY;
};
export const isLeaving = (): boolean => Date.now() - since < LONG;
