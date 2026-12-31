// What is wrong with what stands in some brackets. The compiler shows these sentences. The running code says some of them, too,
// because a dev server strips the types without checking them. For the others it has those of `resolve`.
export const HOLDS_NOTHING = "a box that holds others is a row({ ... }) or a column({ ... })";
export const SAY_WHICH = "a box that holds others says .row or .column before its boxes";
export const SHOWS_NOTHING =
  "a slider shows no words and holds nothing. A text says what it's for: text(words).for(name)";
export const NOTHING_OWN = "a part used again can't hold anything of its own";
export const SAYS_NOTHING = "a plain box says nothing, so give it a kind: text(words)";
export const WORDS_FIRST = "words come once, right after the kind: button(words).wide(120)";
export const TWIN = "is in another state too, give one of them another name";
export const NO_BOX =
  "it's no box, as text(words) or link(words) is. And where a link leads, only code says";
export const AMONG =
  "with an address, a link goes among other words: words(before, link(words, address)). Alone, it's a link in the drawing, and that has only words: link(words)";
