// The sentences that stand beside the pages.
import type { Rect } from "#board/rect";
import { wordsCalled } from "#board/several";
import type { Field } from "#web/board/field";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

/** The room between the words and what is around them, in pixels of the window. */
const OUT = 6;

export function markSentences(over: Over, surface: Surface, field: Pick<Field, "isAt">): void {
  const { sentences, noted, hovered, several, act, camera } = surface;
  for (const { id, lines, by, ...one } of sentences.from(over.view.zoom)) {
    // Whoever types one sees it in the field.
    if (field.isAt(id) || by === 0) {
      continue;
    }
    const rect = inHand(surface, id, one.rect);
    over.onBoard(lines, sentences.letters, [rect.x, rect.y], by);
    // Several look like that together with the pages among them, and a hand that does something shows that itself.
    const isOneOf = several.includes(wordsCalled(id)) && (!act || camera !== undefined);
    if (noted === id || isOneOf) {
      over.box(rect, { edge: over.tint.hand, line: 2, out: OUT });
    } else if (hovered === id && !several.includes(wordsCalled(id))) {
      over.ring(rect, OUT);
    }
  }
}
/** One that somebody carries goes along with the hand, and stays as large as it was. */
function inHand({ act, sentences }: Surface, id: string, rect: Rect): Rect {
  const [words, was] = [act?.words?.find((one) => one.id === id), sentences.named(id)?.rect];
  return words && was
    ? { ...rect, x: rect.x + words.rect.x - was.x, y: rect.y + words.rect.y - was.y }
    : rect;
}
