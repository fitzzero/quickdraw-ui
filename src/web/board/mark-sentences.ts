// The sentences that stand beside the pages.
import type { Letters } from "#skin/skin";
import type { Field } from "#web/board/field";
import type { Over } from "#web/board/over";
import type { Sentence } from "#web/board/sentences";
import type { Surface } from "#web/board/surface";

/** The room between the words and what is around them, in pixels of the window. */
const OUT = 6;

export function markSentences(over: Over, surface: Surface, field: Field): void {
  const { sentences, act, noted, hovered } = surface;
  for (const one of sentences.all) {
    const seen = act?.words?.id === one.id ? act.words : one;
    // Whoever types one sees it in the field.
    if (!field.isAt(one.id)) {
      write(over, seen, sentences.letters);
      if (noted === one.id) {
        over.box(seen.rect, { edge: over.tint.hand, line: 2, out: OUT });
      } else if (hovered === one.id) {
        over.ring(seen.rect, OUT);
      }
    }
  }
}
function write(over: Over, { lines, rect }: Sentence, letters: Letters): void {
  for (const [k, { words }] of lines.entries()) {
    over.onBoard(words, letters, [rect.x, rect.y + k * letters.line], over.tint.ink);
  }
}
