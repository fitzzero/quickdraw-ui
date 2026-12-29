// What somebody says in a thread, or changes there, as it comes from outside. `check.ts` has the same for the board.
import { checkAddress, checkFreeText, checkId, checkList, isPlainObject } from "#board/check-parts";

/** So many boxes a word can point at. */
const MAX_PINS = 50;

/** Says what is wrong with a word, or nothing. */
export function wrongWord(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "a word must be an object";
  }
  const { id, thread, says, on = [] } = value;
  return (
    checkId("id", id) ??
    checkId("thread", thread) ??
    checkFreeText("says", says) ??
    checkList(on, MAX_PINS, `on must be a list of at most ${MAX_PINS} addresses`, (one) =>
      checkAddress("on", one),
    )
  );
}

/** The same for what changes in a thread: its name, and whether it's done. */
export function wrongThread(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "what changes in a thread must be an object";
  }
  const { title = "", isDone = false } = value;
  const name = typeof title === "string" ? title.trim() : title;
  // Without one, it keeps the name that it has.
  const why = name === "" ? undefined : checkId("title", name);
  return why ?? (typeof isDone === "boolean" ? undefined : "isDone must be true or false");
}
