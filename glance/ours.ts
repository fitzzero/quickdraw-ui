// The winner. The first round hasn't been asked yet, so Marks stands in for it: that way
// everything that comes after the first round can be checked already.
export { facts, KNOWN, PAGE, read, readFact, write } from "./marks";

/** Whether the first round has decided what stands in this file. */
export const DECIDED = false;
