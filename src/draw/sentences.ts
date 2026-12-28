// What is wrong with what stands in some brackets. The compiler shows these sentences, and the
// running code throws them: a dev server strips the types without checking them.
export const HOLDS_NOTHING = "a box that holds others is a row({ ... }) or a column({ ... })";
export const SAY_WHICH = "a box that holds others says .row or .column before its boxes";
export const NOTHING_OWN = "a part used again can't hold anything of its own";
export const SAYS_NOTHING = "a plain box says nothing, so give it a kind: text(words)";
export const WORDS_FIRST = "words come once, right after the kind: button(words).wide(120)";
export const ONLY_SPOKEN =
  'only what a title, a text, a button, a link, a field or a toggle says can be an example: text("Ada").example';
export const ONLY_USED = "only a button, a link, a field or a toggle can be disabled";
export const ONLY_TURNED = "only a button, a link or a toggle can be on";
export const TWIN = "is in another state too, give one of them another name";
