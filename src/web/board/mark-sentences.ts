// The sentences that stand beside the pages.
import { onPane } from "#board/view";
import type { Letters } from "#skin/skin";
import type { Field } from "#web/board/field";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";
import type { Sentence } from "#web/board/sentences";
import type { Surface } from "#web/board/surface";

/** Smaller than this, letters are a bar, and then nothing. */
const [READABLE, VISIBLE] = [5, 1.7];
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
  const { view, pane, tint } = over;
  const own = { ...letters, size: letters.size * view.zoom, line: letters.line * view.zoom };
  for (const [k, { words, wide }] of lines.entries()) {
    const y = rect.y + k * letters.line;
    if (own.size >= READABLE) {
      over.words(words, own, onPane(view, pane, [rect.x, y]), tint.ink);
    } else if (own.size >= VISIBLE) {
      const high = letters.size * 0.4;
      const bar = { x: rect.x, y: y + (letters.line - high) / 2, wide, high };
      over.box(bar, { fill: faded(tint.ink, 0.4), round: 2 });
    }
  }
}
