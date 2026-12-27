// The arrows over the pages, with what they do. Words are always as large, however far away one is.
import { PAD } from "#board/words-on-arrows";
import type { Letters } from "#skin/skin";
import { arrowNearOf, drawArrow } from "#web/board/arrow-lines";
import { wordsSeen } from "#web/board/arrow-words";
import { type Lead, leadsSeen, sharesOn } from "#web/board/arrows";
import type { Field } from "#web/board/field";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";
import { titleLetters } from "#web/board/titles";

export function markArrows(
  over: Over,
  surface: Surface,
  field: Pick<Field, "isAt">,
  words: Letters,
  /** From the side, the letters go over all that is higher than the lines. */
  onTop = over,
): void {
  const { hand, arrows, ground } = over.tint;
  const letters = titleLetters(words);
  const shareOf = sharesOn(surface);
  const isMeant = ({ name }: Lead): boolean => name === surface.led || name === surface.hovered;
  // What the hand means lies on top, and all of it is strong. So one can follow it wherever others cross it.
  const seen = leadsSeen(surface, shareOf);
  const leads = [...seen].sort((one, two) => +isMeant(one) - +isMeant(two));
  const near = arrowNearOf(over.view.zoom);
  for (const lead of leads) {
    const pale = isMeant(lead) ? 1 : 0.45 + 0.55 * near;
    const color = faded(isMeant(lead) ? hand : arrows, shareOf(lead) * pale);
    drawArrow(over, lead.path, isMeant(lead) ? { color, line: 3 } : { color, quiet: lead.quiet });
  }
  // No line goes through words. Those of an arrow can only lie on others while the hand means it.
  const places = wordsSeen(surface, seen);
  for (const lead of leads) {
    const [rect, share] = [places.get(lead.name), shareOf(lead)];
    if (rect && !field.isAt(lead.name)) {
      const [edge, ink] = isMeant(lead) ? [hand, hand] : [0, arrows];
      over.patch(rect, { fill: faded(ground, share), edge, round: 5 });
      onTop.words(lead.does, letters, [rect.x + PAD, rect.y - 1], faded(ink, share));
    }
  }
}
