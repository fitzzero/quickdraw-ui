// A link among other words: what `link` gives with two values, for `words` and `bold`. It's plain data and has a file of its own. So
// whoever imports `link` for a drawing loads nothing of what words need that stand out, and a page without such words not even this.
import type { To, Words } from "#engine/marks";

/** As in src/engine/marks.ts: no JSON can hold a symbol, so nothing that a server sends passes for a link. */
const LINKED: unique symbol = Symbol.for("@fitzzero/quickdraw-ui/link");
/** Nobody but `words` and `bold` takes it, and `Why` says so in the message of the compiler. */
export interface Linked<Why extends string = string> {
  readonly [LINKED]: Why;
}
/** The same as those two know it. What stands in there can come from a server, so they ask what it is. */
export interface OwnLink {
  readonly says: string | Words;
  readonly to: To | null | undefined;
}
export const linked = <Why extends string>(own: OwnLink): Linked<Why> =>
  Object.freeze(Object.defineProperty(own, LINKED, { value: true })) as unknown as Linked<Why>;
export const isLinked = (value: unknown): value is OwnLink =>
  typeof value === "object" && value !== null && LINKED in value;
